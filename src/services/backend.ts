import {
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';
import {
  armLobbyDisconnectInRtdb,
  armPlayingDisconnectInRtdb,
  cancelRematchInRtdb,
  cleanupAbandonedRoomIfEmptyInRtdb,
  clearClientSessionStorage,
  checkNicknameAvailable as checkNicknameAvailableRtdb,
  completeNicknameSetup as completeNicknameSetupRtdb,
  createAccountWithEmail as createAccountWithEmailRtdb,
  createRoomInRtdb,
  dismissActiveRoomRejoinInRtdb,
  expirePlayPassInRtdb,
  getRecoverableMatchForUserInRtdb,
  joinRoomInRtdb,
  leaveMatchSoftlyInRtdb,
  normalizeRoomFromRtdb,
  purchasePlayPassInRtdb,
  readUserGateData,
  rejoinActiveMatchInRtdb,
  requestRematchInRtdb,
  respondToRematchInRtdb,
  saveUserProfileToRtdb,
  sendInviteInRtdb,
  sendPasswordReset as sendPasswordResetRtdb,
  setActiveRoomCodeInRtdb,
  setWishlistNotify as setWishlistNotifyRtdb,
  signInWithEmail as signInWithEmailRtdb,
  signInWithGoogleAccount as signInWithGoogleRtdb,
  signOutUserSession,
  subscribeHardAuthGate,
  syncRtdbGemTransaction,
  toRtdbRoomPayload,
  verifyActiveRoomInRtdb,
  type AuthGateSnapshot,
} from './rtdbService';
import {
  getServerNow,
  isPlayerLiveOnline,
  isPresenceVisibilityForeground,
  presenceService,
  sanitizeForRtdb,
} from './presenceService';
import { asArray } from '../utils/rtdbSafe';
import { sortRoomPlayersDeterministically } from '../utils/playerIdentity';
import { GAMES_CATALOG } from '../games/registry';
import {
  get,
  limitToLast,
  onDisconnect,
  onValue,
  orderByChild,
  query,
  ref,
  remove,
  runTransaction,
  set,
  update,
} from 'firebase/database';
import {
  ALL_HERO_IDS,
  ALL_PET_IDS,
  ALL_THEME_IDS,
  PLAY_PASS_PLANS,
  applyPlayPassExpiration,
  createPaidPlayPass,
  hasGoldPassCrest,
  isPlayPassActive,
  isWelcomeTrialActive,
  normalizePermanentHeroes,
  normalizePermanentPets,
  normalizePermanentThemes,
} from './playPassService';
import { auth, rtdb } from '../firebase/firebaseConfig';
import {
  ActiveMatchRecovery,
  AuthGateStatus,
  AvatarId,
  BingoMatchState,
  GameId,
  GameRoom,
  GlowSpiritPacket,
  GlowTrailsMatchState,
  HeroId,
  MarblePlayerPacket,
  MarbleRushMatchState,
  MonsoonLaneMatchState,
  MonsoonPlayerPacket,
  OnlinePlayer,
  PetId,
  PlayerProgress,
  RoomFormat,
  RoomInvite,
  RoomParticipant,
  RoomRematchState,
  RoomTeamId,
  StackStormMatchState,
  StackStormMode,
  ThemeId,
} from '../types/game';
import {
  createDailyQuests,
  getTodayKey,
} from '../engine/rewardsEngine';
import {
  debitGems,
  getGemBalance,
  initLedgerFromProgress,
  setLedgerBalance,
  subscribeGemTransactions,
} from './gemLedger';
import {
  generateBingoBoard,
  generateProceduralLevel,
  getGlowTrailsLevel,
  getMarbleRushLevel,
  getMonsoonLaneLevel,
  getStackStormLevel,
  hashSeed,
} from '../engine/levelEngine';

const CACHE_PROGRESS_KEY = 'ninjaplay_player_progress_v1';
const CACHE_ROOMS_KEY = 'ninjaplay_rooms_v1';

export const isFirebaseConfigured = true;

export interface AuthAccountStatus {
  uid: string | null;
  isAnonymous: boolean;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

export function createDefaultProgress(uid?: string): PlayerProgress {
  const randomTag = Math.floor(100 + Math.random() * 900);
  const playerId = uid || `np_${Date.now().toString(36)}_${randomTag}`;
  return {
    playerId,
    playerName: uid ? `Ninja_${uid.slice(0, 4).toUpperCase()}` : `Ninja_${randomTag}`,
    avatarId: 'rabbit',
    unlockedAvatars: ['rabbit', 'cat'],
    equippedHero: 'kaze',
    unlockedHeroes: ['kaze'],
    equippedPet: 'rabbit',
    unlockedPets: ['rabbit'],
    unlockedThemes: ['sunlit-courtyard'],
    activeTheme: 'sunlit-courtyard',
    gems: 120,
    level: 1,
    wins: 0,
    totalMatches: 0,
    streakDay: 0,
    lastStreakClaimDate: null,
    lastDailyBoxAt: 0,
    lastFreeSpinAt: 0,
    luckySpinCount: 0,
    soundMuted: false,
    shards: {},
    gameLevels: {
      monsoonlane: 1,
      bingo25: 1,
      marblerush: 1,
      stackstorm: 1,
      glowtrails: 1,
    },
    levelStars: {},
    claimedMilestones: [],
    quests: createDailyQuests(),
    questsDate: getTodayKey(),
    stackStormWins: 0,
    stackStormBestHeightM: 0,
    glowTrailsWins: 0,
    glowTrailsBestPct: 0,
    monsoonLaneWins: 0,
    monsoonLaneBestKites: 0,
    marbleRushWins: 0,
    marbleRushBestTimeSec: 0,
    permanentHeroes: ['kaze'],
    permanentPets: ['rabbit'],
    permanentThemes: ['sunlit-courtyard'],
  };
}

function normalizeProgress(raw: Partial<PlayerProgress> | null | undefined, uid?: string): PlayerProgress {
  const defaults = createDefaultProgress(uid);
  const src = raw ?? {};
  const syncedGems =
    typeof src.gems === 'number' && Number.isFinite(src.gems)
      ? Math.max(0, Math.floor(src.gems))
      : initLedgerFromProgress(defaults.gems);

  const hasExplicitPerm = Array.isArray(src.permanentHeroes);
  const hasPassObj = Boolean(src.playPass && src.playPass.type !== 'none');

  const permanentHeroes = hasExplicitPerm
    ? normalizePermanentHeroes(src.permanentHeroes)
    : hasPassObj
    ? normalizePermanentHeroes(['kaze'])
    : normalizePermanentHeroes(src.unlockedHeroes);
  const permanentPets = Array.isArray(src.permanentPets)
    ? normalizePermanentPets(src.permanentPets)
    : hasPassObj
    ? normalizePermanentPets(['rabbit'])
    : normalizePermanentPets(src.unlockedPets);
  const permanentThemes = Array.isArray(src.permanentThemes)
    ? normalizePermanentThemes(src.permanentThemes)
    : hasPassObj
    ? normalizePermanentThemes(['sunlit-courtyard'])
    : normalizePermanentThemes(src.unlockedThemes);

  const unlockedHeroes: HeroId[] = Array.from(
    new Set<HeroId>([
      'kaze',
      ...permanentHeroes,
      ...(Array.isArray(src.unlockedHeroes) ? src.unlockedHeroes : defaults.unlockedHeroes),
    ])
  );
  const unlockedPets: PetId[] = Array.from(
    new Set<PetId>([
      'rabbit',
      ...permanentPets,
      ...(Array.isArray(src.unlockedPets) ? src.unlockedPets : defaults.unlockedPets),
    ])
  );
  const unlockedThemes: ThemeId[] = Array.from(
    new Set<ThemeId>([
      'sunlit-courtyard',
      ...permanentThemes,
      ...(Array.isArray(src.unlockedThemes) ? src.unlockedThemes : defaults.unlockedThemes),
    ])
  );

  const equippedHero =
    src.equippedHero && unlockedHeroes.includes(src.equippedHero) ? src.equippedHero : 'kaze';
  const equippedPet =
    src.equippedPet && unlockedPets.includes(src.equippedPet) ? src.equippedPet : 'rabbit';
  const activeTheme =
    src.activeTheme && unlockedThemes.includes(src.activeTheme) ? src.activeTheme : 'sunlit-courtyard';

  const baseNormalized: PlayerProgress = {
    ...defaults,
    ...src,
    playerId: uid || src.playerId || defaults.playerId,
    playerName:
      (typeof (src as { nickname?: unknown }).nickname === 'string' &&
      String((src as { nickname?: unknown }).nickname).trim()
        ? String((src as { nickname?: unknown }).nickname).trim()
        : src.playerName) || defaults.playerName,
    gems: syncedGems,
    shards: src.shards ?? {},
    gameLevels: { ...defaults.gameLevels, ...(src.gameLevels ?? {}) },
    levelStars: src.levelStars ?? {},
    claimedMilestones: Array.isArray(src.claimedMilestones) ? src.claimedMilestones : [],
    quests: Array.isArray(src.quests) && src.quests.length > 0 ? src.quests : defaults.quests,
    unlockedAvatars:
      Array.isArray(src.unlockedAvatars) && src.unlockedAvatars.length > 0
        ? src.unlockedAvatars
        : defaults.unlockedAvatars,
    permanentHeroes,
    permanentPets,
    permanentThemes,
    unlockedHeroes,
    equippedHero,
    unlockedPets,
    equippedPet,
    unlockedThemes,
    activeTheme,
    email: src.email ?? auth.currentUser?.email ?? null,
    wishlist: src.wishlist ?? {},
  };

  return applyPlayPassExpiration(baseNormalized).nextProgress;
}

function buildLeaderboardSummary(p: PlayerProgress) {
  const passActive = hasGoldPassCrest(p.playPass);
  return {
    id: p.playerId,
    name: p.playerName,
    avatarId: p.avatarId,
    level: p.level,
    wins: p.wins,
    totalWins: p.wins,
    gems: p.gems,
    hasActivePass: passActive,
    playPassType: passActive ? p.playPass?.type ?? 'none' : 'none',
    stackStormWins: p.stackStormWins ?? 0,
    stackStormBestHeightM: p.stackStormBestHeightM ?? 0,
    glowTrailsWins: p.glowTrailsWins ?? 0,
    glowTrailsBestPct: p.glowTrailsBestPct ?? 0,
    monsoonLaneWins: p.monsoonLaneWins ?? 0,
    monsoonLaneBestKites: p.monsoonLaneBestKites ?? 0,
    marbleRushWins: p.marbleRushWins ?? 0,
    marbleRushBestTimeSec: p.marbleRushBestTimeSec ?? 0,
    updatedAt: Date.now(),
  };
}

class NinjaBackendService {
  private progressListeners = new Set<(p: PlayerProgress) => void>();
  private authListeners = new Set<(status: AuthAccountStatus) => void>();
  private authGateListeners = new Set<
    (snap: {
      status: AuthGateStatus;
      uid: string | null;
      email: string | null;
      displayName: string | null;
      progress: PlayerProgress | null;
    }) => void
  >();
  private lastGateSnap: {
    status: AuthGateStatus;
    uid: string | null;
    email: string | null;
    displayName: string | null;
    progress: PlayerProgress | null;
  } = {
    status: 'checking',
    uid: null,
    email: null,
    displayName: null,
    progress: null,
  };
  private presenceListeners = new Set<(list: OnlinePlayer[]) => void>();
  private roomListeners = new Map<string, Set<(room: GameRoom | null) => void>>();
  private playPassExpiredListeners = new Set<(info: { wasWelcomeTrial: boolean }) => void>();
  private currentPresenceStatus: OnlinePlayer['status'] = 'Home Hub';

  private rtdbLeaderboardMap = new Map<string, OnlinePlayer>();
  private rtdbPresenceMap = new Map<string, OnlinePlayer>();

  private saveDebounceTimer: number | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      subscribeGemTransactions((tx) => {
        const uid = auth.currentUser?.uid;
        if (!uid || auth.currentUser?.isAnonymous) return;
        if (tx.reason.startsWith('play_pass:')) return;
        void syncRtdbGemTransaction({ uid, delta: tx.delta, txId: tx.txId });
      });
    }
  }

  private readCacheProgress(): PlayerProgress {
    const current = auth.currentUser;
    if (!current || current.isAnonymous) {
      return createDefaultProgress();
    }
    try {
      const storage = typeof globalThis !== 'undefined' ? globalThis.localStorage : undefined;
      const raw = storage?.getItem(CACHE_PROGRESS_KEY);
      if (!raw) {
        const fresh = createDefaultProgress(current.uid);
        fresh.gems = initLedgerFromProgress(fresh.gems);
        storage?.setItem(CACHE_PROGRESS_KEY, JSON.stringify(fresh));
        return fresh;
      }
      const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
      if (parsed.playerId && parsed.playerId !== current.uid) {
        return createDefaultProgress(current.uid);
      }
      return normalizeProgress(parsed, current.uid);
    } catch {
      const fallback = createDefaultProgress(current.uid);
      fallback.gems = initLedgerFromProgress(fallback.gems);
      return fallback;
    }
  }

  private writeCacheProgress(progress: PlayerProgress): void {
    try {
      const storage = typeof globalThis !== 'undefined' ? globalThis.localStorage : undefined;
      if (!storage) return;
      const synced = { ...progress, gems: getGemBalance() };
      storage.setItem(CACHE_PROGRESS_KEY, JSON.stringify(synced));
    } catch {
      // ignore storage limits
    }
  }

  public getAuthStatus(): AuthAccountStatus {
    const u = auth.currentUser;
    return {
      uid: u?.uid ?? null,
      isAnonymous: u?.isAnonymous ?? true,
      email: u?.email ?? null,
      displayName: u?.displayName ?? null,
      photoURL: u?.photoURL ?? null,
    };
  }

  public subscribeAuthStatus(cb: (status: AuthAccountStatus) => void): () => void {
    this.authListeners.add(cb);
    cb(this.getAuthStatus());
    const unsub = onAuthStateChanged(auth, () => {
      cb(this.getAuthStatus());
    });
    return () => {
      this.authListeners.delete(cb);
      unsub();
    };
  }

  private processGateSnapshot(snap: AuthGateSnapshot) {
    if (snap.status === 'signed_out' || !snap.user) {
      this.lastGateSnap = {
        status: 'signed_out',
        uid: null,
        email: null,
        displayName: null,
        progress: null,
      };
      this.authGateListeners.forEach((cb) => cb(this.lastGateSnap));
      this.authListeners.forEach((cb) => cb(this.getAuthStatus()));
      return;
    }

    if (snap.status === 'needs_profile') {
      this.lastGateSnap = {
        status: 'needs_profile',
        uid: snap.user.uid,
        email: snap.user.email ?? null,
        displayName: snap.user.displayName ?? null,
        progress: null,
      };
      this.authGateListeners.forEach((cb) => cb(this.lastGateSnap));
      this.authListeners.forEach((cb) => cb(this.getAuthStatus()));
      return;
    }

    const rawWithAuth = {
      ...(snap.rawProfile as Partial<PlayerProgress> | null),
      email: snap.user.email ?? null,
      wishlist: snap.wishlist,
    };
    const rawPass = rawWithAuth.playPass;
    const rawTrialExpiredBeforeNormalize = Boolean(
      rawPass &&
        rawPass.type === 'welcome_trial' &&
        !rawPass.trialExpiredHandled &&
        Number.isFinite(rawPass.expiresAt) &&
        Date.now() >= rawPass.expiresAt
    );

    let progress = normalizeProgress(rawWithAuth, snap.user.uid);
    const today = getTodayKey();
    if (progress.questsDate !== today) {
      progress = {
        ...progress,
        questsDate: today,
        quests: createDailyQuests(),
      };
    }

    setLedgerBalance(progress.gems);
    this.writeCacheProgress(progress);
    this.publishPresence(progress, 'Home Hub', true);
    if (rawTrialExpiredBeforeNormalize) {
      void expirePlayPassInRtdb(snap.user.uid);
      this.playPassExpiredListeners.forEach((cb) => cb({ wasWelcomeTrial: true }));
    }
    this.progressListeners.forEach((cb) => cb(progress));
    this.lastGateSnap = {
      status: 'ready',
      uid: snap.user.uid,
      email: snap.user.email ?? null,
      displayName: snap.user.displayName ?? null,
      progress,
    };
    this.authGateListeners.forEach((cb) => cb(this.lastGateSnap));
    this.authListeners.forEach((cb) => cb(this.getAuthStatus()));
  }

  public subscribeAuthGate(
    cb: (snap: {
      status: AuthGateStatus;
      uid: string | null;
      email: string | null;
      displayName: string | null;
      progress: PlayerProgress | null;
    }) => void
  ): () => void {
    this.authGateListeners.add(cb);
    cb(this.lastGateSnap);
    const unsub = subscribeHardAuthGate((snap) => {
      this.processGateSnapshot(snap);
    });
    return () => {
      this.authGateListeners.delete(cb);
      unsub();
    };
  }

  public async recheckAuthGate(): Promise<void> {
    const u = auth.currentUser;
    if (!u || u.isAnonymous) {
      this.processGateSnapshot({
        status: 'signed_out',
        user: null,
        rawProfile: null,
        wishlist: {},
      });
      return;
    }
    const snap = await readUserGateData(u);
    this.processGateSnapshot(snap);
  }

  public async signInWithEmail(email: string, password: string) {
    return signInWithEmailRtdb(email, password);
  }

  public async createAccountWithEmail(email: string, password: string) {
    return createAccountWithEmailRtdb(email, password);
  }

  public async sendPasswordReset(email: string) {
    return sendPasswordResetRtdb(email);
  }

  public async signInWithGoogle() {
    return signInWithGoogleRtdb();
  }

  public async checkNicknameAvailable(nickname: string, currentUid?: string) {
    return checkNicknameAvailableRtdb(nickname, currentUid ?? auth.currentUser?.uid);
  }

  public async completeNicknameSetup(nickname: string, avatarId: AvatarId) {
    const user = auth.currentUser;
    if (!user || user.isAnonymous) {
      return { ok: false, error: 'Please sign in first.' };
    }
    const starter = createDefaultProgress(user.uid);
    const res = await completeNicknameSetupRtdb({
      user,
      nickname,
      avatarId,
      starterProgress: starter,
    });
    if (res.ok && res.progress) {
      await this.recheckAuthGate();
    }
    return res;
  }

  public async setWishlistNotify(gameId: string, notify: boolean): Promise<void> {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    await setWishlistNotifyRtdb(uid, gameId, notify);
  }

  public async signOutUser(): Promise<void> {
    const oldUid = auth.currentUser?.uid;
    if (oldUid) {
      this.rtdbPresenceMap.delete(oldUid);
      this.emitCombinedPlayers();
    }
    if (this.saveDebounceTimer !== null) {
      window.clearTimeout(this.saveDebounceTimer);
      this.saveDebounceTimer = null;
    }
    await signOutUserSession();
    this.processGateSnapshot({
      status: 'signed_out',
      user: null,
      rawProfile: null,
      wishlist: {},
    });
  }

  public async initSession(): Promise<PlayerProgress> {
    if (typeof window === 'undefined') {
      return createDefaultProgress();
    }
    const u = auth.currentUser;
    if (!u || u.isAnonymous) {
      if (u?.isAnonymous) {
        await signOut(auth).catch(() => {});
      }
      clearClientSessionStorage();
      return createDefaultProgress();
    }
    const gate = await readUserGateData(u);
    this.processGateSnapshot(gate);
    return this.lastGateSnap.progress ?? createDefaultProgress(u.uid);
  }

  public async linkOrSignInWithGoogle(): Promise<{
    ok: boolean;
    message: string;
    progress?: PlayerProgress;
  }> {
    const res = await signInWithGoogleRtdb();
    if (!res.ok) {
      return { ok: false, message: res.error ?? 'Google sign-in failed' };
    }
    await this.recheckAuthGate();
    return {
      ok: true,
      message: `Signed in as ${auth.currentUser?.displayName || auth.currentUser?.email || 'Account'}`,
      progress: this.lastGateSnap.progress ?? undefined,
    };
  }

  public async signOutToNewGuest(): Promise<PlayerProgress> {
    await this.signOutUser();
    return createDefaultProgress();
  }

  public loadLocalProgress(): PlayerProgress {
    return this.readCacheProgress();
  }

  public subscribePlayPassExpired(
    cb: (info: { wasWelcomeTrial: boolean }) => void
  ): () => void {
    this.playPassExpiredListeners.add(cb);
    return () => {
      this.playPassExpiredListeners.delete(cb);
    };
  }

  public async handleExpiredPlayPass(
    uid: string,
    wasWelcomeTrial: boolean
  ): Promise<void> {
    if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;
    const res = await expirePlayPassInRtdb(uid);
    if (res.expired && wasWelcomeTrial && typeof res.gems === 'number') {
      setLedgerBalance(res.gems);
    }
  }

  public async purchasePlayPass(planId: 'day' | 'week'): Promise<{
    ok: boolean;
    error?: string;
    progress?: PlayerProgress;
  }> {
    const user = auth.currentUser;
    if (!user || user.isAnonymous) {
      return { ok: false, error: 'Please sign in first.' };
    }
    const latest = this.readCacheProgress();
    if (isWelcomeTrialActive(latest.playPass)) {
      return {
        ok: false,
        error: 'Wait for your 10-Min Free Pass to finish before activating a paid Play Pass.',
      };
    }
    const plan = PLAY_PASS_PLANS[planId];
    const txId = `playpass_${planId}_${user.uid}_${Date.now()}`;
    const deb = debitGems(plan.price, `play_pass:${planId}`, txId);
    if (!deb.ok) {
      return {
        ok: false,
        error: `Need ${plan.price.toLocaleString()} Gems for ${plan.title}.`,
      };
    }

    const res = await purchasePlayPassInRtdb({
      uid: user.uid,
      planId,
      txId,
    });
    if (!res.ok || !res.playPass) {
      setLedgerBalance(latest.gems);
      return {
        ok: false,
        error: res.error ?? 'Unable to activate Play Pass right now.',
      };
    }

    const updatedBalance = typeof res.gems === 'number' ? res.gems : deb.balance;
    setLedgerBalance(updatedBalance);
    const nextProgress: PlayerProgress = {
      ...latest,
      gems: updatedBalance,
      playPass: res.playPass ?? createPaidPlayPass(planId, latest.playPass),
      permanentHeroes: normalizePermanentHeroes(latest.permanentHeroes),
      permanentPets: normalizePermanentPets(latest.permanentPets),
      permanentThemes: normalizePermanentThemes(latest.permanentThemes),
      unlockedHeroes: [...ALL_HERO_IDS],
      unlockedPets: [...ALL_PET_IDS],
      unlockedThemes: [...ALL_THEME_IDS],
    };
    this.writeCacheProgress(nextProgress);
    this.publishPresence(nextProgress, this.currentPresenceStatus, true);
    this.progressListeners.forEach((cb) => cb(nextProgress));
    return { ok: true, progress: nextProgress };
  }

  public async saveProgress(progress: PlayerProgress): Promise<void> {
    const u = auth.currentUser;
    if (!u || u.isAnonymous) return;
    const uid = u.uid;
    const syncedProgress: PlayerProgress = {
      ...progress,
      playerId: uid,
      gems: getGemBalance(),
      email: u.email ?? progress.email ?? null,
    };
    this.writeCacheProgress(syncedProgress);
    this.progressListeners.forEach((cb) => cb(syncedProgress));
    this.publishPresence(syncedProgress, this.currentPresenceStatus, false);

    if (typeof window === 'undefined') return;

    // Coalesce Firebase RTDB user profile/leaderboard writes to protect Spark quota
    if (this.saveDebounceTimer !== null) {
      window.clearTimeout(this.saveDebounceTimer);
    }
    this.saveDebounceTimer = window.setTimeout(() => {
      this.saveDebounceTimer = null;
      const latest = this.readCacheProgress();
      const targetUid = auth.currentUser?.uid;
      if (!targetUid || auth.currentUser?.isAnonymous) return;
      saveUserProfileToRtdb(targetUid, latest, auth.currentUser?.email).catch((err) => {
        console.error(`[RTDB Write Failed] users/${targetUid}/profile:`, err);
      });
      set(ref(rtdb, `leaderboard/${targetUid}`), buildLeaderboardSummary(latest)).catch((err) => {
        console.error(`[RTDB Write Failed] leaderboard/${targetUid}:`, err);
      });
    }, 650);
  }

  public subscribeProgress(cb: (p: PlayerProgress) => void): () => void {
    this.progressListeners.add(cb);
    return () => {
      this.progressListeners.delete(cb);
    };
  }

  public publishPresence(
    progress: PlayerProgress,
    status: OnlinePlayer['status'],
    _force = false
  ): void {
    this.currentPresenceStatus = status;
    presenceService.bindLifecycle(progress, status);
    this.emitCombinedPlayers();
  }

  private buildCombinedPlayers(): OnlinePlayer[] {
    const self = this.readCacheProgress();
    const selfUid = auth.currentUser?.uid || self.playerId;
    const merged = new Map<string, OnlinePlayer>();
    const serverNow = getServerNow();

    for (const lb of this.rtdbLeaderboardMap.values()) {
      merged.set(lb.id, {
        ...lb,
        online: false,
        lastActiveAt: 0,
        isSelf: lb.id === selfUid,
      });
    }
    for (const pr of this.rtdbPresenceMap.values()) {
      if (!isPlayerLiveOnline(pr, serverNow)) continue;
      const existing = merged.get(pr.id);
      merged.set(pr.id, {
        ...(existing ?? pr),
        ...pr,
        online: true,
        lastActiveAt: pr.lastActiveAt ?? pr.lastSeen,
        isSelf: pr.id === selfUid,
      });
    }

    const foregroundSelf = Boolean(
      auth.currentUser && !auth.currentUser.isAnonymous && isPresenceVisibilityForeground()
    );

    merged.set(selfUid, {
      id: selfUid,
      name: self.playerName,
      avatarId: self.avatarId,
      equippedHero: self.equippedHero,
      level: self.level,
      wins: self.wins,
      gems: getGemBalance(),
      hasActivePass: hasGoldPassCrest(self.playPass),
      playPassType: isPlayPassActive(self.playPass) ? self.playPass?.type ?? 'none' : 'none',
      status: this.currentPresenceStatus,
      favoriteGame:
        this.currentPresenceStatus === 'Stack Storm'
          ? 'stackstorm'
          : this.currentPresenceStatus === 'Glow Trails'
          ? 'glowtrails'
          : this.currentPresenceStatus === 'Monsoon Lane'
          ? 'monsoonlane'
          : this.currentPresenceStatus === 'Marble Rush'
          ? 'marblerush'
          : 'bingo25',
      stackStormWins: self.stackStormWins ?? 0,
      stackStormBestHeightM: self.stackStormBestHeightM ?? 0,
      glowTrailsWins: self.glowTrailsWins ?? 0,
      glowTrailsBestPct: self.glowTrailsBestPct ?? 0,
      monsoonLaneWins: self.monsoonLaneWins ?? 0,
      monsoonLaneBestKites: self.monsoonLaneBestKites ?? 0,
      marbleRushWins: self.marbleRushWins ?? 0,
      marbleRushBestTimeSec: self.marbleRushBestTimeSec ?? 0,
      online: foregroundSelf,
      lastActiveAt: foregroundSelf ? serverNow : 0,
      isSelf: true,
      lastSeen: foregroundSelf ? serverNow : 0,
    });

    return Array.from(merged.values());
  }

  private emitCombinedPlayers(): void {
    const list = this.buildCombinedPlayers();
    this.presenceListeners.forEach((cb) => cb(list));
  }

  public subscribeOnlineAndLeaderboard(cb: (players: OnlinePlayer[]) => void): () => void {
    this.presenceListeners.add(cb);
    cb(this.buildCombinedPlayers());

    if (typeof window === 'undefined') {
      return () => {
        this.presenceListeners.delete(cb);
      };
    }

    const unsubPresence = presenceService.subscribePresenceFeed((feedMap) => {
      this.rtdbPresenceMap = feedMap;
      this.emitCombinedPlayers();
    });

    const lbQuery = query(ref(rtdb, 'leaderboard'), orderByChild('wins'), limitToLast(25));
    const unsubLb = onValue(
      lbQuery,
      (snap) => {
        this.rtdbLeaderboardMap.clear();
        const val = snap.val() as Record<string, Partial<OnlinePlayer>> | null;
        if (val) {
          const selfId = auth.currentUser?.uid || this.readCacheProgress().playerId;
          Object.values(val).forEach((d) => {
            if (!d?.id || !d?.name) return;
            this.rtdbLeaderboardMap.set(d.id, {
              id: d.id,
              name: d.name,
              avatarId: (d.avatarId as AvatarId) ?? 'rabbit',
              level: d.level ?? 1,
              wins: d.wins ?? (d as { totalWins?: number }).totalWins ?? 0,
              gems: d.gems ?? 0,
              hasActivePass: Boolean(d.hasActivePass),
              playPassType: d.playPassType ?? 'none',
              status: 'Home Hub',
              favoriteGame: d.favoriteGame ?? 'bingo25',
              stackStormWins: d.stackStormWins ?? 0,
              stackStormBestHeightM: d.stackStormBestHeightM ?? 0,
              glowTrailsWins: d.glowTrailsWins ?? 0,
              glowTrailsBestPct: d.glowTrailsBestPct ?? 0,
              monsoonLaneWins: d.monsoonLaneWins ?? 0,
              monsoonLaneBestKites: d.monsoonLaneBestKites ?? 0,
              marbleRushWins: d.marbleRushWins ?? 0,
              marbleRushBestTimeSec: d.marbleRushBestTimeSec ?? 0,
              online: false,
              lastActiveAt: 0,
              isSelf: d.id === selfId,
              lastSeen: d.lastSeen ?? Date.now(),
            });
          });
        }
        this.emitCombinedPlayers();
      },
      () => {}
    );

    return () => {
      this.presenceListeners.delete(cb);
      unsubPresence();
      unsubLb();
    };
  }

  private readCacheRooms(): Record<string, GameRoom> {
    try {
      const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(CACHE_ROOMS_KEY) : null;
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  private writeCacheRoom(room: GameRoom): void {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const rooms = this.readCacheRooms();
        rooms[room.code] = room;
        sessionStorage.setItem(CACHE_ROOMS_KEY, JSON.stringify(rooms));
      }
    } catch {
      // ignore
    }
    this.notifyRoomListeners(room);
  }

  private notifyRoomListeners(room: GameRoom): void {
    const cbs = this.roomListeners.get(room.code);
    if (cbs) cbs.forEach((cb) => cb(room));
  }

  public async createRoom(
    progress: PlayerProgress,
    gameId: GameId = 'bingo25',
    level = 1,
    gameMode?: StackStormMode,
    roomFormat: RoomFormat = 'ffa'
  ): Promise<GameRoom> {
    const room = await createRoomInRtdb({
      progress,
      gameId,
      level,
      gameMode,
      roomFormat,
    });
    this.writeCacheRoom(room);
    return room;
  }

  public async joinRoom(codeRaw: string, progress: PlayerProgress): Promise<GameRoom | null> {
    const joined = await joinRoomInRtdb({ codeRaw, progress });
    if (joined) {
      this.writeCacheRoom(joined);
    }
    return joined;
  }

  public async leaveRoom(code: string, playerId: string): Promise<void> {
    if (!code || !playerId) return;
    const upper = code.trim().toUpperCase();
    try {
      await setActiveRoomCodeInRtdb(playerId, null);
      await onDisconnect(ref(rtdb, `rooms/${upper}/players/${playerId}`)).cancel().catch(() => {});
      await runTransaction(ref(rtdb, `rooms/${upper}`), (cur) => {
        if (!cur || typeof cur !== 'object') return null;
        const normalized = normalizeRoomFromRtdb(cur);
        if (!normalized) return null;
        const leavingPlayer = normalized.players.find((p) => p.id === playerId);
        const remaining = normalized.players.filter((p) => p.id !== playerId);
        if (remaining.length === 0) {
          return null;
        }
        const hostStillHere = remaining.some((p) => p.id === normalized.hostId);
        const nextHostId = hostStillHere ? normalized.hostId : remaining[0].id;
        let nextRematch = normalized.rematch ?? null;
        if (nextRematch && nextRematch.status === 'pending') {
          nextRematch = {
            ...nextRematch,
            status: 'rejected',
            reason: 'left',
            rejectedByName: leavingPlayer?.nickname ?? leavingPlayer?.name ?? 'Player',
            responses: {
              ...nextRematch.responses,
              [playerId]: 'rejected',
            },
          };
        }
        const nextRoom: GameRoom = {
          ...normalized,
          hostId: nextHostId,
          hostUid: nextHostId,
          players: remaining.map((p) => ({
            ...p,
            isHost: p.id === nextHostId,
          })),
          rematch: nextRematch,
          updatedAt: Date.now(),
        };
        return toRtdbRoomPayload(nextRoom);
      });
    } catch {
      // ignore network error on leave cleanup
    }
    try {
      if (typeof sessionStorage !== 'undefined') {
        const rooms = this.readCacheRooms();
        delete rooms[upper];
        sessionStorage.setItem(CACHE_ROOMS_KEY, JSON.stringify(rooms));
      }
    } catch {
      // ignore
    }
  }

  public async armLobbyDisconnect(code: string, playerId: string): Promise<void> {
    return armLobbyDisconnectInRtdb(code, playerId);
  }

  public async armPlayingDisconnect(code: string, playerId: string): Promise<void> {
    return armPlayingDisconnectInRtdb(code, playerId);
  }

  public async leaveMatchSoftly(
    code: string,
    playerId: string
  ): Promise<'bot_takeover' | 'abandoned'> {
    return leaveMatchSoftlyInRtdb(code, playerId);
  }

  /**
   * Smart room exit: if match is currently `'playing'` in RTDB, converts the player
   * cleanly into Bot Takeover and keeps activeRoomCode for Rejoin; otherwise
   * removes player slot, rejects any pending rematch with `'left'`, and clears activeRoomCode.
   */
  public async exitRoomSmart(code: string, playerId: string): Promise<void> {
    if (!code || !playerId) return;
    const upper = code.trim().toUpperCase();
    let liveStatus: GameRoom['status'] | undefined = this.readCacheRooms()[upper]?.status;
    try {
      const snap = await get(ref(rtdb, `rooms/${upper}/status`));
      if (snap.exists()) {
        liveStatus = snap.val() as GameRoom['status'];
      }
    } catch {
      // fallback to cache status
    }
    if (liveStatus === 'playing') {
      await leaveMatchSoftlyInRtdb(upper, playerId);
      return;
    }
    await this.leaveRoom(upper, playerId);
  }

  public async cleanupAbandonedRoomIfEmpty(code: string): Promise<void> {
    return cleanupAbandonedRoomIfEmptyInRtdb(code);
  }

  public async getRecoverableMatchForUser(uid: string): Promise<ActiveMatchRecovery | null> {
    return getRecoverableMatchForUserInRtdb(uid);
  }

  public async rejoinActiveMatch(
    roomCode: string,
    progress: PlayerProgress
  ): Promise<GameRoom | null> {
    return rejoinActiveMatchInRtdb(roomCode, progress);
  }

  public async dismissActiveRoomRejoin(uid: string, roomCode?: string): Promise<void> {
    return dismissActiveRoomRejoinInRtdb(uid, roomCode);
  }

  public async requestRematch(
    roomCode: string,
    requester: { uid: string; name: string }
  ): Promise<RoomRematchState | null> {
    return requestRematchInRtdb(roomCode, requester);
  }

  public async respondToRematch(
    roomCode: string,
    uid: string,
    nickname: string,
    decision: 'accepted' | 'rejected',
    reason: 'declined' | 'left' | 'timeout' = 'declined'
  ): Promise<RoomRematchState | null> {
    return respondToRematchInRtdb(roomCode, uid, nickname, decision, reason);
  }

  public async cancelRematch(
    roomCode: string,
    uid: string,
    nickname: string,
    asLeft = false
  ): Promise<void> {
    return cancelRematchInRtdb(roomCode, uid, nickname, asLeft);
  }

  public async returnRoomToLobby(code: string, playerId: string): Promise<GameRoom | null> {
    const upper = code.trim().toUpperCase();
    if (!upper) return null;
    try {
      const txRes = await runTransaction(ref(rtdb, `rooms/${upper}`), (cur) => {
        if (!cur || typeof cur !== 'object') return cur;
        const normalized = normalizeRoomFromRtdb(cur);
        if (!normalized) return cur;
        const nextPlayers = normalized.players
          .filter((p) => p.connected !== false && !p.isBotControlled)
          .map((p) => ({
            ...p,
            connected: true,
            isBotControlled: false,
            ready: p.id === normalized.hostId,
          }));
        const ensuredPlayers = nextPlayers.some((p) => p.id === playerId)
          ? nextPlayers
          : [
              ...nextPlayers,
              ...normalized.players
                .filter((p) => p.id === playerId)
                .map((p) => ({ ...p, connected: true, isBotControlled: false, ready: false })),
            ];
        const nextHostId = ensuredPlayers.some((p) => p.id === normalized.hostId)
          ? normalized.hostId
          : ensuredPlayers[0]?.id ?? normalized.hostId;
        const nextRoom: GameRoom = {
          code: normalized.code,
          hostId: nextHostId,
          hostUid: nextHostId,
          gameId: normalized.gameId,
          ...(normalized.gameMode ? { gameMode: normalized.gameMode } : {}),
          roomFormat: normalized.roomFormat,
          mode: normalized.mode,
          level: normalized.level,
          status: 'waiting',
          players: ensuredPlayers.map((p) => ({ ...p, isHost: p.id === nextHostId })),
          rematch: null,
          matchRound: Math.max(1, normalized.matchRound ?? 1),
          createdAt: normalized.createdAt,
          updatedAt: Date.now(),
        };
        return toRtdbRoomPayload(nextRoom);
      });
      await armLobbyDisconnectInRtdb(upper, playerId);
      const resRoom = txRes.committed ? normalizeRoomFromRtdb(txRes.snapshot.val()) : null;
      if (resRoom) this.writeCacheRoom(resRoom);
      return resRoom;
    } catch {
      return null;
    }
  }

  public async setRoomFormat(code: string, roomFormat: RoomFormat): Promise<GameRoom | null> {
    const upper = code.toUpperCase();
    let room: GameRoom | null = this.readCacheRooms()[upper] ?? null;
    try {
      const snap = await get(ref(rtdb, `rooms/${upper}`));
      if (snap.exists()) room = normalizeRoomFromRtdb(snap.val());
    } catch {
      // ignore
    }
    if (!room) return null;

    const nextPlayers = room.players.map((p, idx) => ({
      ...p,
      team: roomFormat === 'team_2v2' ? p.team ?? (idx % 2 === 0 ? 'gold' : 'emerald') : undefined,
    }));
    const updated: GameRoom = {
      ...room,
      roomFormat,
      mode: roomFormat === 'team_2v2' ? 'team' : 'ffa',
      players: nextPlayers,
      updatedAt: Date.now(),
    };
    await this.updateRoom(updated);
    return updated;
  }

  public async togglePlayerTeam(
    code: string,
    playerId: string,
    explicitTeam?: RoomTeamId
  ): Promise<GameRoom | null> {
    const upper = code.toUpperCase();
    let room: GameRoom | null = this.readCacheRooms()[upper] ?? null;
    try {
      const snap = await get(ref(rtdb, `rooms/${upper}`));
      if (snap.exists()) room = normalizeRoomFromRtdb(snap.val());
    } catch {
      // ignore
    }
    if (!room) return null;

    const updated: GameRoom = {
      ...room,
      players: room.players.map((p) =>
        p.id === playerId
          ? {
              ...p,
              team: explicitTeam ?? (p.team === 'emerald' ? 'gold' : 'emerald'),
            }
          : p
      ),
      updatedAt: Date.now(),
    };
    await this.updateRoom(updated);
    return updated;
  }

  public async updateRoom(room: GameRoom, throwOnError = false): Promise<void> {
    const stamped = { ...room, updatedAt: Date.now() };
    this.writeCacheRoom(stamped);
    const uid = auth.currentUser?.uid;
    if (uid && (stamped.status === 'finished' || stamped.status === 'abandoned')) {
      void setActiveRoomCodeInRtdb(uid, null);
    }
    try {
      await update(ref(rtdb, `rooms/${room.code}`), toRtdbRoomPayload(stamped));
    } catch (err) {
      console.error(`[RTDB RoomUpdate] rooms/${room.code}:`, err);
      if (throwOnError) {
        throw err instanceof Error ? err : new Error('Failed to sync room state.');
      }
    }
  }

  public async togglePlayerReady(code: string, playerId: string): Promise<GameRoom | null> {
    const upper = code.toUpperCase();
    let room: GameRoom | null = this.readCacheRooms()[upper] ?? null;
    try {
      const snap = await get(ref(rtdb, `rooms/${upper}`));
      if (snap.exists()) room = normalizeRoomFromRtdb(snap.val());
    } catch {
      // ignore
    }
    if (!room) return null;

    const updated: GameRoom = {
      ...room,
      players: room.players.map((p) => (p.id === playerId ? { ...p, ready: !p.ready } : p)),
      updatedAt: Date.now(),
    };
    await this.updateRoom(updated);
    return updated;
  }

  public async updateGlowPacket(
    code: string,
    playerId: string,
    packet: GlowSpiritPacket
  ): Promise<void> {
    const upper = code.toUpperCase();
    await set(
      ref(rtdb, `rooms/${upper}/glowTrailsMatch/packets/${playerId}`),
      sanitizeForRtdb(packet)
    ).catch(() => {});
  }

  public async updateMonsoonPacket(
    code: string,
    playerId: string,
    packet: MonsoonPlayerPacket
  ): Promise<void> {
    const upper = code.toUpperCase();
    await set(
      ref(rtdb, `rooms/${upper}/monsoonLaneMatch/packets/${playerId}`),
      sanitizeForRtdb(packet)
    ).catch(() => {});
  }

  public async updateMarblePacket(
    code: string,
    playerId: string,
    packet: MarblePlayerPacket
  ): Promise<void> {
    const upper = code.toUpperCase();
    await set(
      ref(rtdb, `rooms/${upper}/marbleRushMatch/packets/${playerId}`),
      sanitizeForRtdb(packet)
    ).catch(() => {});
  }

  public async updateStackHeightScore(
    code: string,
    playerId: string,
    heightM: number
  ): Promise<void> {
    const upper = code.toUpperCase();
    const safeHeight = Number.isFinite(heightM) ? Math.max(0, Number(heightM.toFixed(2))) : 0;
    await set(
      ref(rtdb, `rooms/${upper}/stackStormMatch/scores/${playerId}`),
      sanitizeForRtdb(safeHeight)
    ).catch(() => {});
  }

  private buildFreshRoomWithMatch(
    room: GameRoom,
    rawPlayers: RoomParticipant[],
    nextRound: number
  ): GameRoom {
    const upper = room.code.toUpperCase();
    const roomPlayers = sortRoomPlayersDeterministically(rawPlayers).map((p, idx) => ({
      ...p,
      isHost: idx === 0,
      ready: true,
      connected: true,
      isBotControlled: false,
    }));
    const hostId = roomPlayers[0]?.id ?? room.hostId;
    const now = Date.now() + nextRound * 37;
    const turnOrder = roomPlayers.map((p) => p.id);
    const initialScores: Record<string, number> = {};
    for (const pid of turnOrder) initialScores[pid] = 0;

    if (room.gameId === 'glowtrails') {
      const cfg = getGlowTrailsLevel(room.level);
      const participants = roomPlayers.map((p, idx) => ({
        id: p.id,
        name: p.name,
        avatarId: p.avatarId,
        isHuman: true,
        isBot: false,
        colorIdx: idx % 5,
      }));
      const glowTrailsMatch: GlowTrailsMatchState = {
        matchId: `gt_${upper}_r${nextRound}_${now}`,
        level: room.level,
        seed: cfg.seed + nextRound * 13,
        twist: cfg.twist,
        targetPercent: cfg.targetPercent,
        durationSec: cfg.durationSec,
        startedAt: now,
        packets: {},
        participants,
        scores: initialScores,
        winnerId: null,
        status: 'active',
      };
      return {
        ...room,
        hostId,
        hostUid: hostId,
        players: roomPlayers,
        status: 'playing',
        rematch: null,
        matchRound: nextRound,
        glowTrailsMatch,
        updatedAt: now,
      };
    }

    if (room.gameId === 'monsoonlane') {
      const cfg = getMonsoonLaneLevel(room.level);
      const monsoonLaneMatch: MonsoonLaneMatchState = {
        matchId: `ml_${upper}_r${nextRound}_${now}`,
        level: room.level,
        seed: cfg.seed + nextRound * 13,
        twist: cfg.twist,
        timeLimitSec: cfg.timeLimitSec,
        startedAt: now,
        packets: {},
        scores: initialScores,
        finishOrder: [],
        winnerId: null,
        status: 'active',
      };
      return {
        ...room,
        hostId,
        hostUid: hostId,
        players: roomPlayers,
        status: 'playing',
        rematch: null,
        matchRound: nextRound,
        monsoonLaneMatch,
        updatedAt: now,
      };
    }

    if (room.gameId === 'marblerush') {
      const cfg = getMarbleRushLevel(room.level);
      const participants = roomPlayers.map((p, idx) => ({
        id: p.id,
        name: p.name,
        avatarId: p.avatarId,
        isHuman: true,
        isBot: false,
        colorIdx: idx % 4,
      }));
      const marbleRushMatch: MarbleRushMatchState = {
        matchId: `mr_${upper}_r${nextRound}_${now}`,
        level: room.level,
        seed: cfg.seed + nextRound * 13,
        twist: cfg.twist,
        laps: cfg.laps,
        startedAt: now,
        packets: {},
        participants,
        scores: initialScores,
        finishOrder: [],
        winnerId: null,
        status: 'active',
      };
      return {
        ...room,
        hostId,
        hostUid: hostId,
        players: roomPlayers,
        status: 'playing',
        rematch: null,
        matchRound: nextRound,
        marbleRushMatch,
        updatedAt: now,
      };
    }

    if (room.gameId === 'stackstorm') {
      const cfg = getStackStormLevel(room.level);
      const stackParticipants = roomPlayers.map((p) => ({
        id: p.id,
        name: p.name,
        avatarId: p.avatarId,
        isHuman: true,
        isBot: false,
        bestHeightM: 0,
        dropsCount: 0,
      }));
      const stackStormMatch: StackStormMatchState = {
        matchId: `ss_${upper}_r${nextRound}_${now}`,
        mode: room.gameMode ?? 'coop',
        level: room.level,
        seed: cfg.seed + nextRound * 13,
        startedAt: now,
        targetHeightM: cfg.targetHeightM,
        twist: cfg.twist,
        currentPieceIndex: 0,
        turnIndex: 0,
        currentTurnIndex: 0,
        currentTurnUid: turnOrder[0] ?? '',
        turnOrder,
        turnStartedAt: now,
        turnDeadline: now + 15_000,
        drops: [],
        participants: stackParticipants,
        scores: initialScores,
        status: 'active',
        winnerId: null,
        bestHeightM: 0,
      };
      return {
        ...room,
        hostId,
        hostUid: hostId,
        players: roomPlayers,
        status: 'playing',
        rematch: null,
        matchRound: nextRound,
        stackStormMatch,
        updatedAt: now,
      };
    }

    const cfg = generateProceduralLevel('bingo25', room.level);
    const participants = roomPlayers.map((p, idx) => {
      const board = generateBingoBoard(
        hashSeed('bingo25', room.level, idx + 11 + nextRound * 7) + (now % 1000)
      );
      return {
        id: p.id,
        name: p.name,
        avatarId: p.avatarId,
        isHuman: true,
        isBot: false,
        board,
        linesCount: 0,
        completedLineIndices: [],
      };
    });
    const playerScoreMap: Record<string, { score?: number; linesCount?: number; ready?: boolean }> =
      {};
    for (const pid of turnOrder) {
      playerScoreMap[pid] = { score: 0, linesCount: 0, ready: true };
    }
    const turnSec = Math.max(4, cfg.turnSeconds || 5);

    const matchState: BingoMatchState = {
      matchId: `m_${upper}_r${nextRound}_${now}`,
      level: room.level,
      seed: cfg.seed + nextRound * 13,
      startedAt: now,
      twist: cfg.twist,
      turnSeconds: turnSec,
      targetLinesNeeded: cfg.targetLinesNeeded,
      frozenUnlocked: false,
      calledNumbers: [],
      turnIndex: 0,
      currentTurnIndex: 0,
      currentTurnUid: turnOrder[0] ?? '',
      turnOrder,
      turnStartedAt: now,
      turnDeadline: now + turnSec * 1000,
      doubleCallRemaining: cfg.twist === 'Double Call' ? 2 : 1,
      bonusGemNumbers: asArray(cfg.bonusGemNumbers),
      lockedCenterNumber:
        (cfg.twist === 'Locked Center' || cfg.twist === 'Frozen Center') && participants[0]
          ? participants[0].board[12] ?? null
          : null,
      participants,
      players: playerScoreMap,
      winners: [],
      winnerId: null,
    };

    return {
      ...room,
      hostId,
      hostUid: hostId,
      players: roomPlayers,
      status: 'playing',
      rematch: null,
      matchRound: nextRound,
      matchState,
      updatedAt: now,
    };
  }

  public async startRoomMatch(code: string): Promise<GameRoom | null> {
    const upper = code.toUpperCase();
    let room: GameRoom | null = this.readCacheRooms()[upper] ?? null;
    try {
      const snap = await get(ref(rtdb, `rooms/${upper}`));
      if (snap.exists()) room = normalizeRoomFromRtdb(snap.val());
    } catch {
      // ignore
    }
    const roomPlayers = sortRoomPlayersDeterministically(asArray(room?.players));
    if (!room || roomPlayers.length < 2) return null;

    const updated = this.buildFreshRoomWithMatch(room, roomPlayers, Math.max(1, room.matchRound ?? 1));
    await this.updateRoom(updated, true);
    return updated;
  }

  public async launchAcceptedRematch(
    code: string,
    expectedRequestId: string
  ): Promise<GameRoom | null> {
    const upper = code.trim().toUpperCase();
    if (!upper || !expectedRequestId) return null;
    try {
      const txRes = await runTransaction(ref(rtdb, `rooms/${upper}`), (cur) => {
        if (!cur || typeof cur !== 'object') return cur;
        const normalized = normalizeRoomFromRtdb(cur);
        if (!normalized || !normalized.rematch) return cur;
        if (
          normalized.rematch.requestId !== expectedRequestId ||
          normalized.rematch.status !== 'pending'
        ) {
          return cur;
        }
        const connectedPlayers = normalized.players.filter(
          (p) => p.connected !== false && !p.isBotControlled && !p.isBot
        );
        if (connectedPlayers.length < 2) {
          return toRtdbRoomPayload({
            ...normalized,
            rematch: {
              ...normalized.rematch,
              status: 'rejected',
              reason: 'left',
              rejectedByName: 'Opponent',
            },
            updatedAt: Date.now(),
          });
        }
        const allAccepted = connectedPlayers.every(
          (p) => normalized.rematch?.responses?.[p.id] === 'accepted'
        );
        if (!allAccepted) return cur;

        const nextRound = Math.max(1, normalized.matchRound ?? 1) + 1;
        const freshRoom = this.buildFreshRoomWithMatch(normalized, connectedPlayers, nextRound);
        return toRtdbRoomPayload(freshRoom);
      });
      if (!txRes.committed) return null;
      const launched = normalizeRoomFromRtdb(txRes.snapshot.val());
      if (launched) this.writeCacheRoom(launched);
      return launched;
    } catch {
      return null;
    }
  }

  public subscribeRoom(code: string, cb: (room: GameRoom | null) => void): () => void {
    const upper = code.toUpperCase();
    if (!this.roomListeners.has(upper)) {
      this.roomListeners.set(upper, new Set());
    }
    this.roomListeners.get(upper)!.add(cb);

    const cached = this.readCacheRooms()[upper] ?? null;
    if (cached) cb(cached);

    const unsubRtdb = onValue(
      ref(rtdb, `rooms/${upper}`),
      (snap) => {
        if (snap.exists()) {
          const room = normalizeRoomFromRtdb(snap.val());
          if (room) {
            this.writeCacheRoom(room);
            const curUid = auth.currentUser?.uid;
            if (curUid && (room.status === 'finished' || room.status === 'abandoned')) {
              void setActiveRoomCodeInRtdb(curUid, null);
              void armLobbyDisconnectInRtdb(room.code, curUid);
            }
            cb(room);
          }
        } else {
          const curUid = auth.currentUser?.uid;
          if (curUid) {
            void setActiveRoomCodeInRtdb(curUid, null);
          }
          cb(null);
        }
      },
      () => {}
    );

    return () => {
      this.roomListeners.get(upper)?.delete(cb);
      unsubRtdb();
    };
  }

  public async verifyActiveRoom(roomCode: string): Promise<GameRoom | null> {
    return verifyActiveRoomInRtdb(roomCode);
  }

  public async sendInvite(
    from: PlayerProgress,
    roomCode: string,
    gameId: GameId,
    toPlayerId?: string,
    mode: 'ffa' | 'team' = 'ffa'
  ): Promise<RoomInvite> {
    const gameMeta = GAMES_CATALOG.find((g) => g.id === gameId);
    const gameTitle = gameMeta?.name ?? gameId.toUpperCase();
    if (!toPlayerId) {
      throw new Error('Select a friend to invite.');
    }
    return sendInviteInRtdb({
      from,
      roomCode,
      gameId,
      gameTitle,
      mode,
      toUid: toPlayerId,
    });
  }

  public async dismissInvite(playerId: string, inviteId: string): Promise<void> {
    if (!playerId || !inviteId) return;
    await remove(ref(rtdb, `invites/${playerId}/${inviteId}`)).catch(() => {});
  }

  public subscribeInvites(cb: (invite: RoomInvite) => void): () => void {
    if (typeof window === 'undefined') return () => {};
    let activeUnsub: (() => void) | null = null;
    const processedInvalid = new Set<string>();

    const attachForUid = (uid: string | null) => {
      activeUnsub?.();
      activeUnsub = null;
      if (!uid) return;
      const invRef = query(ref(rtdb, `invites/${uid}`), limitToLast(5));
      activeUnsub = onValue(
        invRef,
        (snap) => {
          const val = snap.val() as Record<string, RoomInvite> | null;
          if (!val) return;
          const serverNow = getServerNow();
          const sorted = Object.entries(val)
            .map(([key, item]) => ({ ...item, id: item.id || key }))
            .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));

          const candidate = sorted[0];
          if (!candidate || processedInvalid.has(candidate.id)) return;

          const createdAt = Number(candidate.createdAt ?? 0);
          const expiresAt = Number(candidate.expiresAt ?? 0);
          const expiredByAge = createdAt > 0 && serverNow - createdAt > 180_000;
          const expiredByExp = expiresAt > 0 && serverNow > expiresAt;
          if (expiredByAge || expiredByExp) {
            processedInvalid.add(candidate.id);
            void remove(ref(rtdb, `invites/${uid}/${candidate.id}`)).catch(() => {});
            return;
          }

          void verifyActiveRoomInRtdb(candidate.roomCode).then((activeRoom) => {
            if (!activeRoom) {
              processedInvalid.add(candidate.id);
              void remove(ref(rtdb, `invites/${uid}/${candidate.id}`)).catch(() => {});
              return;
            }
            cb(candidate);
          });
        },
        () => {}
      );
    };

    attachForUid(auth.currentUser?.uid ?? null);
    const unsubAuth = onAuthStateChanged(auth, (u) => attachForUid(u?.uid ?? null));
    return () => {
      activeUnsub?.();
      unsubAuth();
    };
  }
}

export const backend = new NinjaBackendService();
