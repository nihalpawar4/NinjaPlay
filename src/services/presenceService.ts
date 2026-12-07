import {
  onDisconnect,
  onValue,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import { auth, rtdb } from '../firebase/firebaseConfig';
import { AvatarId, HeroId, OnlinePlayer, PetId, PlayerProgress } from '../types/game';
import { asRecord } from '../utils/rtdbSafe';
import { hasGoldPassCrest, isPlayPassActive } from './playPassService';

export const PRESENCE_HEARTBEAT_MS = 25_000;
export const PRESENCE_FRESH_WINDOW_MS = 90_000;

/**
 * Recursively strips `undefined` fields (and converts NaN/Infinity numbers safely)
 * so Firebase RTDB `set()` / `update()` never throws on `undefined` properties,
 * while preserving RTDB sentinel objects like `serverTimestamp()`.
 */
export function sanitizeForRtdb<T>(value: T): T {
  if (value === null || value === undefined) {
    return null as unknown as T;
  }
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => (item === undefined ? null : sanitizeForRtdb(item))) as unknown as T;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if ('.sv' in record) {
      return value;
    }
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(record)) {
      if (val === undefined) continue;
      clean[key] = sanitizeForRtdb(val);
    }
    return clean as T;
  }
  return value;
}

let serverTimeOffsetMs = 0;
let offsetUnsub: (() => void) | null = null;

export function startServerTimeOffsetMonitor(): () => void {
  if (typeof window === 'undefined') return () => {};
  if (!offsetUnsub) {
    offsetUnsub = onValue(
      ref(rtdb, '.info/serverTimeOffset'),
      (snap) => {
        const val = snap.val();
        if (typeof val === 'number' && Number.isFinite(val)) {
          serverTimeOffsetMs = val;
        }
      },
      () => {}
    );
  }
  return () => {
    offsetUnsub?.();
    offsetUnsub = null;
  };
}

export function getServerNow(): number {
  return Date.now() + serverTimeOffsetMs;
}

export function isPresenceVisibilityForeground(): boolean {
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  return true;
}

export function isPlayerLiveOnline(
  player: Partial<OnlinePlayer>,
  serverNow = getServerNow()
): boolean {
  if (typeof player.online === 'boolean' || typeof player.lastActiveAt === 'number') {
    if (player.online !== true) return false;
    const stamp =
      typeof player.lastActiveAt === 'number'
        ? player.lastActiveAt
        : typeof player.lastSeen === 'number'
        ? player.lastSeen
        : 0;
    if (!Number.isFinite(stamp) || stamp <= 0) return false;
    const ageMs = serverNow - stamp;
    return ageMs >= -120_000 && ageMs <= PRESENCE_FRESH_WINDOW_MS;
  }
  return Boolean(player.id && player.name);
}

class NinjaPresenceService {
  private activeUid: string | null = null;
  private latestProgress: PlayerProgress | null = null;
  private currentActivity: OnlinePlayer['status'] = 'Home Hub';
  private heartbeatTimer: number | null = null;
  private unsubConnected: (() => void) | null = null;
  private unsubFeed: (() => void) | null = null;
  private lifecycleBound = false;
  private presenceListeners = new Set<(map: Map<string, OnlinePlayer>) => void>();
  private presenceMap = new Map<string, OnlinePlayer>();

  public getCurrentActivity(): OnlinePlayer['status'] {
    return this.currentActivity;
  }

  public getPresenceSnapshot(): Map<string, OnlinePlayer> {
    return new Map(this.presenceMap);
  }

  private buildPayload(progress: PlayerProgress, status: OnlinePlayer['status']) {
    const uid = auth.currentUser?.uid || progress.playerId;
    const passActive = isPlayPassActive(progress.playPass);
    return sanitizeForRtdb({
      id: uid,
      uid,
      name: progress.playerName,
      nickname: progress.playerName,
      avatarId: progress.avatarId,
      heroId: progress.equippedHero,
      petId: progress.equippedPet,
      equippedHero: progress.equippedHero,
      equippedPet: progress.equippedPet,
      level: progress.level,
      wins: progress.wins,
      gems: progress.gems,
      hasActivePass: hasGoldPassCrest(progress.playPass),
      playPassType: passActive ? progress.playPass?.type ?? 'none' : 'none',
      status,
      favoriteGame:
        status === 'Stack Storm'
          ? 'stackstorm'
          : status === 'Glow Trails'
          ? 'glowtrails'
          : status === 'Monsoon Lane'
          ? 'monsoonlane'
          : status === 'Marble Rush'
          ? 'marblerush'
          : 'bingo25',
      stackStormWins: progress.stackStormWins ?? 0,
      stackStormBestHeightM: progress.stackStormBestHeightM ?? 0,
      glowTrailsWins: progress.glowTrailsWins ?? 0,
      glowTrailsBestPct: progress.glowTrailsBestPct ?? 0,
      monsoonLaneWins: progress.monsoonLaneWins ?? 0,
      monsoonLaneBestKites: progress.monsoonLaneBestKites ?? 0,
      marbleRushWins: progress.marbleRushWins ?? 0,
      marbleRushBestTimeSec: progress.marbleRushBestTimeSec ?? 0,
      online: true,
      lastActiveAt: serverTimestamp(),
      lastSeen: getServerNow(),
      isSelf: false,
    });
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private startHeartbeat(): void {
    if (typeof window === 'undefined') return;
    if (this.heartbeatTimer !== null) return;
    this.heartbeatTimer = window.setInterval(() => {
      if (!isPresenceVisibilityForeground()) {
        void this.goOfflineNow();
        return;
      }
      const user = auth.currentUser;
      const uid = user?.uid;
      if (!uid || user.isAnonymous || !this.latestProgress) return;
      const pRef = ref(rtdb, `presence/${uid}`);
      update(
        pRef,
        sanitizeForRtdb({
          online: true,
          status: this.currentActivity,
          lastActiveAt: serverTimestamp(),
          lastSeen: getServerNow(),
          gems: this.latestProgress.gems,
          wins: this.latestProgress.wins,
          hasActivePass: hasGoldPassCrest(this.latestProgress.playPass),
        })
      ).catch(() => {});
    }, PRESENCE_HEARTBEAT_MS);
  }

  public async goOnline(
    progressOverride?: PlayerProgress,
    statusOverride?: OnlinePlayer['status']
  ): Promise<void> {
    if (progressOverride) this.latestProgress = progressOverride;
    if (statusOverride) this.currentActivity = statusOverride;

    if (typeof window === 'undefined') return;
    const user = auth.currentUser;
    const uid = user?.uid;
    if (!uid || user.isAnonymous || !this.latestProgress) return;

    this.activeUid = uid;
    if (!isPresenceVisibilityForeground()) {
      await this.goOfflineNow();
      return;
    }

    const pRef = ref(rtdb, `presence/${uid}`);
    const payload = this.buildPayload(this.latestProgress, this.currentActivity);

    // Update optimistic local presence map
    this.presenceMap.set(uid, {
      ...(payload as unknown as OnlinePlayer),
      lastActiveAt: getServerNow(),
      lastSeen: getServerNow(),
      isSelf: true,
    });
    this.emitPresence();

    try {
      await onDisconnect(pRef).remove();
      await set(pRef, payload);
      this.startHeartbeat();
    } catch {
      // Ignore transient offline error; .info/connected re-arms on reconnect
    }
  }

  public async goOfflineNow(): Promise<void> {
    this.stopHeartbeat();
    const uid = auth.currentUser?.uid || this.activeUid;
    if (!uid) return;

    this.presenceMap.delete(uid);
    this.emitPresence();

    try {
      await remove(ref(rtdb, `presence/${uid}`));
    } catch {
      // ignore offline teardown errors
    }
  }

  private handleVisibilityChange = () => {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') {
      void this.goOfflineNow();
    } else if (document.visibilityState === 'visible') {
      void this.goOnline();
    }
  };

  private handleUnload = () => {
    void this.goOfflineNow();
  };

  public bindLifecycle(progress: PlayerProgress, status: OnlinePlayer['status']): void {
    this.latestProgress = progress;
    this.currentActivity = status;

    if (typeof window === 'undefined') return;
    startServerTimeOffsetMonitor();

    const user = auth.currentUser;
    const uid = user?.uid ?? null;
    if (!uid || user?.isAnonymous) return;
    this.activeUid = uid;

    if (!this.lifecycleBound) {
      this.lifecycleBound = true;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      window.addEventListener('pagehide', this.handleUnload);
      window.addEventListener('beforeunload', this.handleUnload);

      this.unsubConnected = onValue(
        ref(rtdb, '.info/connected'),
        (snap) => {
          if (snap.val() === true && isPresenceVisibilityForeground() && this.activeUid) {
            void this.goOnline();
          }
        },
        () => {}
      );
    }

    if (isPresenceVisibilityForeground()) {
      void this.goOnline(progress, status);
    } else {
      void this.goOfflineNow();
    }
  }

  public async stopLifecycle(): Promise<void> {
    await this.goOfflineNow();
    if (typeof window !== 'undefined' && this.lifecycleBound) {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      window.removeEventListener('pagehide', this.handleUnload);
      window.removeEventListener('beforeunload', this.handleUnload);
      this.lifecycleBound = false;
    }
    this.unsubConnected?.();
    this.unsubConnected = null;
    this.activeUid = null;
  }

  private emitPresence(): void {
    const copy = new Map(this.presenceMap);
    this.presenceListeners.forEach((cb) => cb(copy));
  }

  public subscribePresenceFeed(cb: (map: Map<string, OnlinePlayer>) => void): () => void {
    this.presenceListeners.add(cb);
    cb(this.getPresenceSnapshot());

    if (typeof window === 'undefined') {
      return () => {
        this.presenceListeners.delete(cb);
      };
    }

    startServerTimeOffsetMonitor();

    if (!this.unsubFeed) {
      const feedRef = ref(rtdb, 'presence');
      this.unsubFeed = onValue(
        feedRef,
        (snap) => {
          this.presenceMap.clear();
          const val = asRecord<Record<string, unknown>>(snap.val());
          const selfUid = auth.currentUser?.uid || '';
          const serverNow = getServerNow();
          Object.entries(val).forEach(([keyUid, raw]) => {
            if (!raw || typeof raw !== 'object') return;
            const uid = String(raw.uid ?? raw.id ?? keyUid);
            const name = String(raw.nickname ?? raw.name ?? '').trim();
            if (!uid || !name) return;

            const lastActiveAt = Number(raw.lastActiveAt ?? raw.lastSeen ?? 0);
            const online = raw.online === true;
            const heroId = (raw.heroId ?? raw.equippedHero) as HeroId | undefined;
            const petId = (raw.petId ?? raw.equippedPet ?? raw.avatarId) as PetId | undefined;
            const candidate: OnlinePlayer = {
              id: uid,
              uid,
              name,
              nickname: name,
              avatarId: (raw.avatarId as AvatarId) ?? 'rabbit',
              heroId,
              petId,
              equippedHero: heroId,
              equippedPet: petId,
              level: Number(raw.level ?? 1),
              wins: Number(raw.wins ?? 0),
              gamesPlayed: Number(raw.gamesPlayed ?? 0),
              gems: Number(raw.gems ?? 0),
              hasActivePass: Boolean(raw.hasActivePass),
              playPassType: (raw.playPassType as OnlinePlayer['playPassType']) ?? 'none',
              status: (raw.status as OnlinePlayer['status']) ?? 'Home Hub',
              favoriteGame: (raw.favoriteGame as OnlinePlayer['favoriteGame']) ?? 'bingo25',
              stackStormWins: Number(raw.stackStormWins ?? 0),
              stackStormBestHeightM: Number(raw.stackStormBestHeightM ?? 0),
              glowTrailsWins: Number(raw.glowTrailsWins ?? 0),
              glowTrailsBestPct: Number(raw.glowTrailsBestPct ?? 0),
              monsoonLaneWins: Number(raw.monsoonLaneWins ?? 0),
              monsoonLaneBestKites: Number(raw.monsoonLaneBestKites ?? 0),
              marbleRushWins: Number(raw.marbleRushWins ?? 0),
              marbleRushBestTimeSec:
                typeof raw.marbleRushBestTimeSec === 'number' ? raw.marbleRushBestTimeSec : undefined,
              online,
              lastActiveAt,
              lastSeen: lastActiveAt,
              isSelf: uid === selfUid,
            };

            if (isPlayerLiveOnline(candidate, serverNow)) {
              this.presenceMap.set(uid, candidate);
            }
          });
          this.emitPresence();
        },
        (err) => {
          console.error('[PresenceFeed]', err);
        }
      );
    }

    return () => {
      this.presenceListeners.delete(cb);
      if (this.presenceListeners.size === 0 && this.unsubFeed) {
        this.unsubFeed();
        this.unsubFeed = null;
      }
    };
  }
}

export const presenceService = new NinjaPresenceService();
