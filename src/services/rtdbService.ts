import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  get,
  onDisconnect,
  onValue,
  push,
  ref,
  remove,
  runTransaction,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import { auth, googleProvider, rtdb } from '../firebase/firebaseConfig';
import {
  normalizeBingoMatchState,
  normalizeGlowTrailsMatch,
  normalizeMarbleRushMatch,
  normalizeMonsoonLaneMatch,
  normalizeRematchState,
  normalizeStackStormMatch,
} from '../utils/rtdbSafe';
import { GAMES_CATALOG } from '../games/registry';
import {
  ActiveMatchRecovery,
  AuthGateStatus,
  AvatarId,
  GameId,
  GameRoom,
  HeroId,
  PetId,
  PlayPassData,
  PlayerProgress,
  RoomFormat,
  RoomInvite,
  RoomParticipant,
  RoomRematchState,
  RoomTeamId,
  StackStormMode,
} from '../types/game';
import { setLedgerBalance } from './gemLedger';
import { getServerNow, presenceService, sanitizeForRtdb } from './presenceService';

export { sanitizeForRtdb };
import {
  hasGoldPassCrest,
  isPlayPassActive,
  ALL_HERO_IDS,
  ALL_PET_IDS,
  ALL_THEME_IDS,
  PLAY_PASS_PLANS,
  POST_TRIAL_STARTER_GEMS,
  WELCOME_TRIAL_DURATION_MS,
  WELCOME_TRIAL_GEMS,
  createPaidPlayPass,
  isWelcomeTrialActive,
  normalizePermanentHeroes,
  normalizePermanentPets,
  normalizePermanentThemes,
} from './playPassService';

export interface AuthGateSnapshot {
  status: AuthGateStatus;
  user: User | null;
  rawProfile: Record<string, unknown> | null;
  wishlist: Record<string, boolean>;
}

const KNOWN_CACHE_KEYS = [
  'ninjaplay_gem_balance_v2',
  'ninjaplay_gem_txs_v2',
  'ninjaplay_player_progress_v1',
  'ninjaplay_local_uid',
  'ninjaplay_player_name',
];

export function clearClientSessionStorage(): void {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      KNOWN_CACHE_KEYS.forEach((k) => {
        try {
          globalThis.localStorage.removeItem(k);
        } catch {
          // ignore
        }
      });
    }
  } catch {
    // ignore
  }
  setLedgerBalance(120);
}

export function slugNickname(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');
}

export function validateNicknameFormat(raw: string): { valid: boolean; reason?: string } {
  const trimmed = raw.trim();
  if (trimmed.length < 3) {
    return { valid: false, reason: 'Minimum 3 characters required' };
  }
  if (trimmed.length > 14) {
    return { valid: false, reason: 'Maximum 14 characters allowed' };
  }
  if (!/^[a-zA-Z0-9_ ]+$/.test(trimmed)) {
    return { valid: false, reason: 'Use only letters, numbers, spaces or _' };
  }
  if (slugNickname(trimmed).length < 3) {
    return { valid: false, reason: 'Include at least 3 letters or numbers' };
  }
  return { valid: true };
}

export function getFirebaseAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in window was closed before completion.';
    case 'auth/popup-blocked':
      return 'Browser blocked the sign-in window. Please allow popups and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Connection interrupted. Check your internet and try again.';
    default:
      return err instanceof Error && err.message
        ? err.message.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?$/i, '')
        : 'Unable to complete authentication request.';
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await setPersistence(auth, browserLocalPersistence).catch(() => {});
    await signInWithEmailAndPassword(auth, email.trim(), password);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getFirebaseAuthErrorMessage(err) };
  }
}

export async function createAccountWithEmail(
  email: string,
  password: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await setPersistence(auth, browserLocalPersistence).catch(() => {});
    await createUserWithEmailAndPassword(auth, email.trim(), password);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getFirebaseAuthErrorMessage(err) };
  }
}

export async function sendPasswordReset(
  email: string
): Promise<{ ok: boolean; message: string }> {
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    return { ok: false, message: 'Enter your email address first.' };
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return {
      ok: true,
      message: `Password reset link sent to ${cleanEmail}. Check your inbox.`,
    };
  } catch (err) {
    return { ok: false, message: getFirebaseAuthErrorMessage(err) };
  }
}

export async function signInWithGoogleAccount(): Promise<{ ok: boolean; error?: string }> {
  try {
    await setPersistence(auth, browserLocalPersistence).catch(() => {});
    await signInWithPopup(auth, googleProvider);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getFirebaseAuthErrorMessage(err) };
  }
}

export async function checkNicknameAvailable(
  nickname: string,
  currentUid?: string
): Promise<{ valid: boolean; available: boolean; slug: string; message: string }> {
  const validation = validateNicknameFormat(nickname);
  const slug = slugNickname(nickname);
  if (!validation.valid) {
    return {
      valid: false,
      available: false,
      slug,
      message: validation.reason ?? 'Invalid nickname',
    };
  }
  try {
    const snap = await get(ref(rtdb, `nicknames/${slug}`));
    if (!snap.exists()) {
      return { valid: true, available: true, slug, message: 'Nickname is available!' };
    }
    const val = snap.val() as unknown;
    const ownerUid =
      typeof val === 'string'
        ? val
        : val && typeof val === 'object' && 'uid' in val
          ? String((val as { uid: unknown }).uid)
          : '';
    if (currentUid && ownerUid === currentUid) {
      return { valid: true, available: true, slug, message: 'Nickname reserved for you!' };
    }
    return {
      valid: true,
      available: false,
      slug,
      message: 'That Ninja Name is already taken. Try another!',
    };
  } catch {
    return {
      valid: true,
      available: false,
      slug,
      message: 'Unable to verify nickname right now.',
    };
  }
}

export async function completeNicknameSetup(params: {
  user?: User | null;
  nickname: string;
  avatarId: AvatarId;
  starterProgress: PlayerProgress;
}): Promise<{ ok: boolean; progress?: PlayerProgress; error?: string }> {
  const { nickname, avatarId, starterProgress } = params;
  const activeUser = auth.currentUser ?? params.user;
  if (!activeUser) {
    console.error('[RTDB Write Aborted] No authenticated user session found');
    return { ok: false, error: 'Your session expired. Please sign in again.' };
  }

  try {
    await activeUser.getIdToken();
  } catch (err) {
    console.error('[Auth Token Error] Failed to verify Firebase ID token before write:', err);
    return { ok: false, error: 'Unable to verify your login session. Please retry.' };
  }

  const cleanName = nickname.trim();
  const availability = await checkNicknameAvailable(cleanName, activeUser.uid);
  if (!availability.valid || !availability.available) {
    return { ok: false, error: availability.message };
  }

  const slug = availability.slug;
  const nickPath = `nicknames/${slug}`;
  const nickRef = ref(rtdb, nickPath);

  // 1. Targeted nickname reservation write: store activeUser.uid string
  try {
    const existingSnap = await get(nickRef);
    if (existingSnap.exists()) {
      const existingVal = existingSnap.val() as unknown;
      const existingUid =
        typeof existingVal === 'string'
          ? existingVal
          : existingVal && typeof existingVal === 'object' && 'uid' in existingVal
            ? String((existingVal as { uid: unknown }).uid)
            : '';
      if (existingUid && existingUid !== activeUser.uid) {
        return { ok: false, error: 'That Ninja Name was just claimed. Pick another!' };
      }
    }
    await set(nickRef, activeUser.uid);
  } catch (err) {
    console.error(`[RTDB Write Failed] ${nickPath}:`, err);
    return {
      ok: false,
      error: 'Unable to reserve that Ninja Name right now. Please try again.',
    };
  }

  const providerId = activeUser.providerData?.[0]?.providerId ?? '';
  const authProvider = providerId.includes('google') ? 'google' : 'email';

  const now = Date.now();
  const welcomeExpiresAt = now + WELCOME_TRIAL_DURATION_MS;
  const welcomePlayPass: PlayPassData = {
    type: 'welcome_trial',
    startedAt: now,
    expiresAt: welcomeExpiresAt,
    trialUsed: true,
    trialExpiredHandled: false,
  };

  const nextProgress: PlayerProgress = {
    ...starterProgress,
    playerId: activeUser.uid,
    playerName: cleanName,
    avatarId,
    unlockedAvatars: [avatarId],
    equippedHero: 'kaze',
    unlockedHeroes: [...ALL_HERO_IDS],
    equippedPet: 'rabbit',
    unlockedPets: [...ALL_PET_IDS],
    unlockedThemes: [...ALL_THEME_IDS],
    activeTheme: 'sunlit-courtyard',
    permanentHeroes: ['kaze'],
    permanentPets: ['rabbit'],
    permanentThemes: ['sunlit-courtyard'],
    playPass: welcomePlayPass,
    gems: WELCOME_TRIAL_GEMS,
    email: activeUser.email ?? null,
    authProvider,
    wishlist: {},
  };

  await updateProfile(activeUser, { displayName: cleanName }).catch(() => {});

  const profilePayload = {
    ...nextProgress,
    nickname: cleanName,
    nicknameSlug: slug,
    updatedAt: now,
  };

  const initialUserDoc = {
    profile: profilePayload,
    wishlist: {},
    playPass: {
      type: 'welcome_trial',
      startedAt: serverTimestamp(),
      grantedAt: now,
      expiresAt: welcomeExpiresAt,
      trialUsed: true,
      trialExpiredHandled: false,
    },
  };

  const userPath = `users/${activeUser.uid}`;
  // 2. Targeted user profile document write
  try {
    await set(ref(rtdb, userPath), sanitizeForRtdb(initialUserDoc));
  } catch (err) {
    console.error(`[RTDB Write Failed] ${userPath}:`, err);
    return {
      ok: false,
      error: 'Could not save your courtyard profile. Please check your connection and try again.',
    };
  }

  const initialLeaderboardDoc = {
    uid: activeUser.uid,
    id: activeUser.uid,
    nickname: cleanName,
    name: cleanName,
    heroId: starterProgress.equippedHero,
    equippedHero: starterProgress.equippedHero,
    petId: starterProgress.equippedPet ?? avatarId,
    avatarId,
    level: nextProgress.level,
    wins: nextProgress.wins,
    totalWins: nextProgress.wins,
    gamesPlayed: nextProgress.totalMatches ?? 0,
    gems: nextProgress.gems,
    hasPlayPass: true,
    hasActivePass: true,
    playPassType: 'welcome_trial',
    favoriteGame: 'bingo25',
    stackStormWins: 0,
    stackStormBestHeightM: 0,
    glowTrailsWins: 0,
    glowTrailsBestPct: 0,
    monsoonLaneWins: 0,
    monsoonLaneBestKites: 0,
    marbleRushWins: 0,
    marbleRushBestTimeSec: 0,
    updatedAt: serverTimestamp(),
    lastSeen: serverTimestamp(),
  };

  const leaderboardPath = `leaderboard/${activeUser.uid}`;
  // 3. Targeted leaderboard entry write
  try {
    await set(ref(rtdb, leaderboardPath), sanitizeForRtdb(initialLeaderboardDoc));
  } catch (err) {
    console.error(`[RTDB Write Failed] ${leaderboardPath}:`, err);
    return {
      ok: false,
      error: 'Profile created, but leaderboard sync failed. Please retry shortly.',
    };
  }

  setLedgerBalance(nextProgress.gems);
  return { ok: true, progress: nextProgress };
}

export async function readUserGateData(user: User): Promise<AuthGateSnapshot> {
  if (!user || user.isAnonymous) {
    return { status: 'signed_out', user: null, rawProfile: null, wishlist: {} };
  }
  try {
    const [profileSnap, wishlistSnap, playPassSnap] = await Promise.all([
      get(ref(rtdb, `users/${user.uid}/profile`)),
      get(ref(rtdb, `users/${user.uid}/wishlist`)),
      get(ref(rtdb, `users/${user.uid}/playPass`)),
    ]);
    const rawProfile = profileSnap.exists()
      ? ({ ...(profileSnap.val() as Record<string, unknown>) } as Record<string, unknown>)
      : null;
    if (rawProfile && playPassSnap.exists()) {
      const pp = playPassSnap.val() as Record<string, unknown>;
      const fallbackStart = Number(pp.grantedAt ?? pp.startedAt ?? Date.now());
      rawProfile.playPass = {
        type: (pp.type as PlayPassData['type']) ?? 'none',
        startedAt: typeof pp.startedAt === 'number' ? pp.startedAt : fallbackStart,
        expiresAt: Number(pp.expiresAt ?? 0),
        trialUsed: Boolean(pp.trialUsed),
        trialExpiredHandled: Boolean(pp.trialExpiredHandled),
      };
    }
    const rawNickname =
      typeof rawProfile?.nickname === 'string'
        ? rawProfile.nickname.trim()
        : typeof rawProfile?.playerName === 'string' && rawProfile?.nicknameSlug
          ? rawProfile.playerName.trim()
          : '';
    const wishlistRaw = wishlistSnap.exists()
      ? (wishlistSnap.val() as Record<string, unknown>)
      : {};
    const wishlist: Record<string, boolean> = {};
    Object.entries(wishlistRaw || {}).forEach(([k, v]) => {
      if (v === true) wishlist[k] = true;
    });

    if (!rawNickname) {
      return { status: 'needs_profile', user, rawProfile, wishlist };
    }
    return { status: 'ready', user, rawProfile, wishlist };
  } catch {
    return { status: 'needs_profile', user, rawProfile: null, wishlist: {} };
  }
}

export function subscribeHardAuthGate(
  onUpdate: (snap: AuthGateSnapshot) => void
): () => void {
  return onAuthStateChanged(auth, async (user) => {
    if (!user || user.isAnonymous) {
      if (user?.isAnonymous) {
        await signOut(auth).catch(() => {});
      }
      clearClientSessionStorage();
      onUpdate({ status: 'signed_out', user: null, rawProfile: null, wishlist: {} });
      return;
    }
    const gate = await readUserGateData(user);
    onUpdate(gate);
  });
}

export async function saveUserProfileToRtdb(
  uid: string,
  progress: PlayerProgress,
  email?: string | null
): Promise<void> {
  const activeUser = auth.currentUser;
  if (!uid || !activeUser || activeUser.uid !== uid) return;
  await activeUser.getIdToken();
  const payload = {
    ...progress,
    nickname: progress.playerName,
    email: email ?? progress.email ?? activeUser.email ?? null,
    updatedAt: Date.now(),
  };
  await set(ref(rtdb, `users/${uid}/profile`), sanitizeForRtdb(payload));
}

export async function syncLeaderboardEntry(
  uid: string,
  profileOrProgress: Partial<PlayerProgress> & {
    nickname?: string;
    name?: string;
    wins?: number;
    totalWins?: number;
    gamesPlayed?: number;
    heroId?: HeroId;
    petId?: PetId;
  }
): Promise<void> {
  const activeUser = auth.currentUser;
  if (!uid || !activeUser || activeUser.isAnonymous || activeUser.uid !== uid) return;

  const cleanName =
    String(profileOrProgress.playerName || profileOrProgress.nickname || profileOrProgress.name || 'Ninja').trim() ||
    'Ninja';
  const wins = Math.max(0, Number(profileOrProgress.wins ?? profileOrProgress.totalWins ?? 0) || 0);
  const gamesPlayed = Math.max(
    0,
    Number(profileOrProgress.gamesPlayed ?? profileOrProgress.totalMatches ?? wins) || 0
  );
  const gems = Math.max(0, Number(profileOrProgress.gems ?? 0) || 0);
  const level = Math.max(1, Number(profileOrProgress.level ?? 1) || 1);
  const heroId: HeroId = profileOrProgress.equippedHero ?? profileOrProgress.heroId ?? 'kaze';
  const avatarId: AvatarId = profileOrProgress.avatarId ?? 'rabbit';
  const petId: PetId = profileOrProgress.equippedPet ?? profileOrProgress.petId ?? 'rabbit';
  const passData = profileOrProgress.playPass;
  const passActive = isPlayPassActive(passData);
  const hasPass = hasGoldPassCrest(passData);

  const payload = sanitizeForRtdb({
    uid,
    id: uid,
    nickname: cleanName,
    name: cleanName,
    heroId,
    equippedHero: heroId,
    petId,
    avatarId,
    level,
    wins,
    totalWins: wins,
    gamesPlayed,
    gems,
    hasPlayPass: hasPass,
    hasActivePass: hasPass,
    playPassType: passActive ? passData?.type ?? 'none' : 'none',
    favoriteGame: 'bingo25',
    stackStormWins: Math.max(0, Number(profileOrProgress.stackStormWins ?? 0) || 0),
    stackStormBestHeightM: Math.max(0, Number(profileOrProgress.stackStormBestHeightM ?? 0) || 0),
    glowTrailsWins: Math.max(0, Number(profileOrProgress.glowTrailsWins ?? 0) || 0),
    glowTrailsBestPct: Math.max(0, Number(profileOrProgress.glowTrailsBestPct ?? 0) || 0),
    monsoonLaneWins: Math.max(0, Number(profileOrProgress.monsoonLaneWins ?? 0) || 0),
    monsoonLaneBestKites: Math.max(0, Number(profileOrProgress.monsoonLaneBestKites ?? 0) || 0),
    marbleRushWins: Math.max(0, Number(profileOrProgress.marbleRushWins ?? 0) || 0),
    marbleRushBestTimeSec: Math.max(0, Number(profileOrProgress.marbleRushBestTimeSec ?? 0) || 0),
    updatedAt: serverTimestamp(),
    lastSeen: serverTimestamp(),
  });

  try {
    await update(ref(rtdb, `leaderboard/${uid}`), payload);
  } catch (err) {
    console.error(`[RTDB LeaderboardSync] leaderboard/${uid}:`, err);
  }
}

export function subscribeUserProfileFromRtdb(
  uid: string,
  onProfile: (raw: Record<string, unknown>) => void
): () => void {
  const profileRef = ref(rtdb, `users/${uid}/profile`);
  return onValue(profileRef, (snap) => {
    const val = snap.val();
    if (val && typeof val === 'object') {
      onProfile(val as Record<string, unknown>);
    }
  });
}

export async function setWishlistNotify(
  uid: string,
  gameId: string,
  notify: boolean
): Promise<void> {
  const activeUser = auth.currentUser;
  if (!uid || !gameId || !activeUser || activeUser.uid !== uid) return;
  await activeUser.getIdToken();
  const path = `users/${uid}/wishlist/${gameId}`;
  const targetRef = ref(rtdb, path);
  try {
    if (notify) {
      await set(targetRef, true);
    } else {
      await remove(targetRef);
    }
  } catch (err) {
    console.error(`[RTDB Write Failed] ${path}:`, err);
    throw err;
  }
}

export async function signOutUserSession(): Promise<void> {
  await presenceService.stopLifecycle().catch(() => {});
  await signOut(auth).catch(() => {});
  clearClientSessionStorage();
}

function pruneLedgerTxMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const entries = Object.entries(raw as Record<string, unknown>)
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number')
    .sort((a, b) => a[1] - b[1])
    .slice(-40);
  return Object.fromEntries(entries);
}

/**
 * Atomically mirrors a single unique Gem credit/debit to RTDB via runTransaction,
 * guarding against duplicate txIds and negative Gem balances.
 */
export async function syncRtdbGemTransaction(params: {
  uid: string;
  delta: number;
  txId?: string;
}): Promise<{ ok: boolean; gems?: number }> {
  const { uid, delta, txId } = params;
  const activeUser = auth.currentUser;
  if (!uid || !activeUser || activeUser.uid !== uid || delta === 0) {
    return { ok: false };
  }
  try {
    await activeUser.getIdToken();
    const txRes = await runTransaction(ref(rtdb, `users/${uid}`), (cur) => {
      if (!cur || typeof cur !== 'object' || !cur.profile) return cur;
      const ledgerTxs = pruneLedgerTxMap(cur.ledgerTxs);
      const safeTxKey = txId ? txId.replace(/[.#$[\]/]/g, '_') : '';
      if (safeTxKey && ledgerTxs[safeTxKey]) {
        return cur;
      }
      const curGems = Math.max(0, Math.floor(Number(cur.profile.gems ?? 0)));
      if (delta < 0 && curGems + delta < 0) {
        return undefined;
      }
      const nextGems = Math.max(0, curGems + Math.round(delta));
      cur.profile.gems = nextGems;
      cur.profile.updatedAt = Date.now();
      if (safeTxKey) {
        ledgerTxs[safeTxKey] = Date.now();
        cur.ledgerTxs = ledgerTxs;
      }
      return cur;
    });
    const finalGems = txRes.snapshot.val()?.profile?.gems;
    if (txRes.committed && typeof finalGems === 'number') {
      await update(ref(rtdb, `leaderboard/${uid}`), {
        gems: finalGems,
        updatedAt: Date.now(),
      }).catch(() => {});
      return { ok: true, gems: finalGems };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

/**
 * Atomically expires an active Welcome Trial (resetting Gems to 100 and reverting
 * unowned items to permanent inventory once) or a Paid Play Pass (preserving earned Gems).
 */
export async function expirePlayPassInRtdb(uid: string): Promise<{
  expired: boolean;
  wasWelcomeTrial: boolean;
  gems?: number;
}> {
  const activeUser = auth.currentUser;
  if (!uid || !activeUser || activeUser.uid !== uid) {
    return { expired: false, wasWelcomeTrial: false };
  }
  let wasWelcome = false;
  try {
    await activeUser.getIdToken();
    const txRes = await runTransaction(ref(rtdb, `users/${uid}`), (cur) => {
      if (!cur || typeof cur !== 'object' || !cur.profile) return cur;
      const curPass = (cur.playPass ?? cur.profile.playPass) as Record<string, unknown> | undefined;
      if (!curPass || curPass.type === 'none') return;
      const exp = Number(curPass.expiresAt ?? 0);
      if (Number.isFinite(exp) && Date.now() < exp) return;

      wasWelcome = curPass.type === 'welcome_trial';
      const permH = normalizePermanentHeroes(cur.profile.permanentHeroes);
      const permP = normalizePermanentPets(cur.profile.permanentPets);
      const permT = normalizePermanentThemes(cur.profile.permanentThemes);

      const safeHero = permH.includes(cur.profile.equippedHero) ? cur.profile.equippedHero : 'kaze';
      const safePet = permP.includes(cur.profile.equippedPet) ? cur.profile.equippedPet : 'rabbit';
      const safeTheme = permT.includes(cur.profile.activeTheme)
        ? cur.profile.activeTheme
        : 'sunlit-courtyard';

      const expiredDoc: PlayPassData = {
        type: 'none',
        startedAt: Number(curPass.startedAt ?? curPass.grantedAt ?? Date.now()),
        expiresAt: 0,
        trialUsed: true,
        trialExpiredHandled: true,
      };

      cur.playPass = expiredDoc;
      cur.profile.playPass = expiredDoc;
      cur.profile.permanentHeroes = permH;
      cur.profile.permanentPets = permP;
      cur.profile.permanentThemes = permT;
      cur.profile.unlockedHeroes = permH;
      cur.profile.unlockedPets = permP;
      cur.profile.unlockedThemes = permT;
      cur.profile.equippedHero = safeHero;
      cur.profile.equippedPet = safePet;
      cur.profile.activeTheme = safeTheme;
      if (wasWelcome && !curPass.trialExpiredHandled) {
        cur.profile.gems = POST_TRIAL_STARTER_GEMS;
      }
      cur.profile.updatedAt = Date.now();
      return cur;
    });

    if (!txRes.committed) {
      return { expired: false, wasWelcomeTrial: wasWelcome };
    }
    const finalGems = Number(txRes.snapshot.val()?.profile?.gems ?? POST_TRIAL_STARTER_GEMS);
    await update(ref(rtdb, `leaderboard/${uid}`), {
      gems: finalGems,
      hasActivePass: false,
      playPassType: 'none',
      updatedAt: Date.now(),
    }).catch(() => {});
    return { expired: true, wasWelcomeTrial: wasWelcome, gems: finalGems };
  } catch {
    return { expired: false, wasWelcomeTrial: false };
  }
}

/**
 * Atomically deducts Gems via RTDB runTransaction to activate a 1-Day or 1-Week Play Pass.
 * Blocks purchases while the free 10-minute Welcome Trial is active.
 */
export async function purchasePlayPassInRtdb(params: {
  uid: string;
  planId: 'day' | 'week';
  txId: string;
}): Promise<{ ok: boolean; error?: string; playPass?: PlayPassData; gems?: number }> {
  const { uid, planId, txId } = params;
  const activeUser = auth.currentUser;
  if (!uid || !activeUser || activeUser.uid !== uid) {
    return { ok: false, error: 'Please sign in first.' };
  }
  const plan = PLAY_PASS_PLANS[planId];
  const now = Date.now();
  let abortReason = '';

  try {
    await activeUser.getIdToken();
    const txRes = await runTransaction(ref(rtdb, `users/${uid}`), (cur) => {
      if (!cur || typeof cur !== 'object' || !cur.profile) return cur;
      const curPass = (cur.playPass ?? cur.profile.playPass) as PlayPassData | undefined;
      if (isWelcomeTrialActive(curPass, now)) {
        abortReason = 'trial_active';
        return undefined;
      }
      const ledgerTxs = pruneLedgerTxMap(cur.ledgerTxs);
      const safeTxKey = txId.replace(/[.#$[\]/]/g, '_');
      if (ledgerTxs[safeTxKey]) {
        return cur;
      }
      const curGems = Math.max(0, Math.floor(Number(cur.profile.gems ?? 0)));
      if (curGems < plan.price) {
        abortReason = 'insufficient_gems';
        return undefined;
      }
      const nextPass = createPaidPlayPass(planId, curPass, now);
      cur.profile.gems = curGems - plan.price;
      cur.profile.playPass = nextPass;
      cur.profile.unlockedHeroes = [...ALL_HERO_IDS];
      cur.profile.unlockedPets = [...ALL_PET_IDS];
      cur.profile.unlockedThemes = [...ALL_THEME_IDS];
      cur.profile.updatedAt = now;
      cur.playPass = {
        ...nextPass,
        grantedAt: serverTimestamp(),
      };
      ledgerTxs[safeTxKey] = now;
      cur.ledgerTxs = ledgerTxs;
      return cur;
    });

    if (!txRes.committed) {
      if (abortReason === 'trial_active') {
        return {
          ok: false,
          error: 'Wait for your 10-Min Free Pass to finish before activating a paid Play Pass.',
        };
      }
      if (abortReason === 'insufficient_gems') {
        return { ok: false, error: `Need ${plan.price.toLocaleString()} Gems for ${plan.title}.` };
      }
      return { ok: false, error: 'Unable to activate Play Pass right now. Please retry.' };
    }

    const updatedVal = txRes.snapshot.val();
    const nextGems = Number(updatedVal?.profile?.gems ?? 0);
    const savedPass = updatedVal?.profile?.playPass as PlayPassData;
    await update(ref(rtdb, `leaderboard/${uid}`), {
      gems: nextGems,
      hasActivePass: true,
      playPassType: planId,
      updatedAt: Date.now(),
    }).catch(() => {});

    return { ok: true, playPass: savedPass, gems: nextGems };
  } catch {
    return { ok: false, error: 'Connection interrupted while activating Play Pass.' };
  }
}

export function formatRtdbOperationError(err: unknown, fallback: string): string {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message: unknown }).message)
      : '';
  if (/permission_denied|permission denied/i.test(msg)) {
    return 'Firebase permission denied. Please verify your login session and try again.';
  }
  if (/sign in required|expired/i.test(msg)) {
    return 'Please sign in first to continue.';
  }
  if (/network|offline|disconnected|timeout/i.test(msg)) {
    return 'Network unavailable. Check your internet connection and retry.';
  }
  return msg ? msg : fallback;
}

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCleanRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

export function normalizeRoomFromRtdb(raw: unknown): GameRoom | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const code = String(r.code ?? '').trim().toUpperCase();
  if (!code) return null;

  const rawPlayers = r.players;
  const list: RoomParticipant[] = [];
  if (Array.isArray(rawPlayers)) {
    rawPlayers.forEach((p) => {
      if (!p || typeof p !== 'object') return;
      const item = p as Record<string, unknown>;
      const id = String(item.uid ?? item.id ?? '');
      if (!id) return;
      const teamRaw = item.team;
      const team: RoomTeamId | undefined =
        teamRaw === 'gold' || teamRaw === 'emerald' ? teamRaw : undefined;
      list.push({
        id,
        uid: id,
        name: String(item.nickname ?? item.name ?? 'Ninja'),
        nickname: String(item.nickname ?? item.name ?? 'Ninja'),
        avatarId: (item.avatarId as AvatarId) ?? 'rabbit',
        heroId: item.heroId as HeroId | undefined,
        petId: item.petId as PetId | undefined,
        level: Number(item.level ?? 1),
        ready: Boolean(item.ready),
        isHost: Boolean(item.isHost) || id === String(r.hostUid ?? r.hostId ?? ''),
        isBot: Boolean(item.isBot),
        team,
        joinedAt: typeof item.joinedAt === 'number' ? item.joinedAt : undefined,
        connected: item.connected !== false,
        isBotControlled: Boolean(item.isBotControlled),
        leftAt: typeof item.leftAt === 'number' ? item.leftAt : undefined,
        rejoinedAt: typeof item.rejoinedAt === 'number' ? item.rejoinedAt : undefined,
      });
    });
  } else if (rawPlayers && typeof rawPlayers === 'object') {
    Object.entries(rawPlayers as Record<string, unknown>).forEach(([uidKey, val]) => {
      if (!val || typeof val !== 'object') return;
      const item = val as Record<string, unknown>;
      const id = String(item.uid ?? item.id ?? uidKey);
      if (!id) return;
      const teamRaw = item.team;
      const team: RoomTeamId | undefined =
        teamRaw === 'gold' || teamRaw === 'emerald' ? teamRaw : undefined;
      list.push({
        id,
        uid: id,
        name: String(item.nickname ?? item.name ?? 'Ninja'),
        nickname: String(item.nickname ?? item.name ?? 'Ninja'),
        avatarId: (item.avatarId as AvatarId) ?? 'rabbit',
        heroId: item.heroId as HeroId | undefined,
        petId: item.petId as PetId | undefined,
        level: Number(item.level ?? 1),
        ready: Boolean(item.ready),
        isHost: Boolean(item.isHost) || id === String(r.hostUid ?? r.hostId ?? ''),
        isBot: Boolean(item.isBot),
        team,
        joinedAt: typeof item.joinedAt === 'number' ? item.joinedAt : undefined,
        connected: item.connected !== false,
        isBotControlled: Boolean(item.isBotControlled),
        leftAt: typeof item.leftAt === 'number' ? item.leftAt : undefined,
        rejoinedAt: typeof item.rejoinedAt === 'number' ? item.rejoinedAt : undefined,
      });
    });
    list.sort((a, b) => {
      if (a.isHost && !b.isHost) return -1;
      if (!a.isHost && b.isHost) return 1;
      return (a.joinedAt ?? 0) - (b.joinedAt ?? 0);
    });
  }

  const hostId = String(r.hostUid ?? r.hostId ?? list[0]?.id ?? '');
  const modeRaw = r.mode === 'team' ? 'team' : 'ffa';
  const roomFormat: RoomFormat =
    r.roomFormat === 'team_2v2' || modeRaw === 'team' ? 'team_2v2' : 'ffa';

  const normalizedMatch = normalizeBingoMatchState(r.matchState);
  const normalizedStack = normalizeStackStormMatch(r.stackStormMatch);
  const normalizedGlow = normalizeGlowTrailsMatch(r.glowTrailsMatch);
  const normalizedMonsoon = normalizeMonsoonLaneMatch(r.monsoonLaneMatch);
  const normalizedMarble = normalizeMarbleRushMatch(r.marbleRushMatch);
  const normalizedRematch = normalizeRematchState(r.rematch);

  const normalized: GameRoom = {
    code,
    hostId,
    hostUid: hostId,
    gameId: (r.gameId as GameId) ?? 'bingo25',
    ...(typeof r.gameMode === 'string' ? { gameMode: r.gameMode as StackStormMode } : {}),
    roomFormat,
    mode: roomFormat === 'team_2v2' ? 'team' : 'ffa',
    level: Number(r.level ?? 1),
    status: (r.status as GameRoom['status']) ?? 'waiting',
    ...(typeof r.countdownStartedAt === 'number' ? { countdownStartedAt: r.countdownStartedAt } : {}),
    ...(typeof r.launchAt === 'number' ? { launchAt: r.launchAt } : {}),
    players: list,
    rematch: normalizedRematch,
    matchRound: Math.max(1, Number(r.matchRound ?? 1) || 1),
    ...(normalizedMatch ? { matchState: normalizedMatch } : {}),
    ...(normalizedStack ? { stackStormMatch: normalizedStack } : {}),
    ...(normalizedGlow ? { glowTrailsMatch: normalizedGlow } : {}),
    ...(normalizedMonsoon ? { monsoonLaneMatch: normalizedMonsoon } : {}),
    ...(normalizedMarble ? { marbleRushMatch: normalizedMarble } : {}),
    ...(typeof r.createdAt === 'number' ? { createdAt: r.createdAt } : {}),
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : Date.now(),
  };
  return normalized;
}

export function toRtdbRoomPayload(room: GameRoom): Record<string, unknown> {
  const isTeam = room.roomFormat === 'team_2v2' || room.mode === 'team';
  const mode: 'ffa' | 'team' = isTeam ? 'team' : 'ffa';
  const playersMap: Record<string, unknown> = {};

  room.players.forEach((p) => {
    const uid = p.uid || p.id;
    if (!uid) return;
    playersMap[uid] = {
      uid,
      id: uid,
      nickname: p.nickname ?? p.name,
      name: p.name,
      avatarId: p.avatarId,
      ...(p.heroId ? { heroId: p.heroId } : {}),
      ...(p.petId ? { petId: p.petId } : {}),
      level: Number(p.level ?? 1),
      ready: Boolean(p.ready),
      isHost: uid === room.hostId,
      team: isTeam ? p.team ?? 'gold' : 'none',
      joinedAt: p.joinedAt ?? serverTimestamp(),
      connected: p.connected !== false,
      isBotControlled: Boolean(p.isBotControlled),
      ...(typeof p.leftAt === 'number' ? { leftAt: p.leftAt } : {}),
      ...(typeof p.rejoinedAt === 'number' ? { rejoinedAt: p.rejoinedAt } : {}),
    };
  });

  return sanitizeForRtdb({
    code: room.code,
    gameId: room.gameId,
    mode,
    roomFormat: isTeam ? 'team_2v2' : 'ffa',
    ...(room.gameId === 'stackstorm' && room.gameMode ? { gameMode: room.gameMode } : {}),
    hostUid: room.hostId,
    hostId: room.hostId,
    status: room.status,
    countdownStartedAt: room.status === 'starting' ? room.countdownStartedAt ?? serverTimestamp() : null,
    launchAt: room.status === 'starting' && typeof room.launchAt === 'number' ? room.launchAt : null,
    level: Math.max(1, Number(room.level || 1)),
    players: playersMap,
    rematch: room.rematch ? sanitizeForRtdb(room.rematch) : null,
    matchRound: Math.max(1, Number(room.matchRound ?? 1) || 1),
    ...(room.matchState ? { matchState: room.matchState } : {}),
    ...(room.stackStormMatch ? { stackStormMatch: room.stackStormMatch } : {}),
    ...(room.glowTrailsMatch ? { glowTrailsMatch: room.glowTrailsMatch } : {}),
    ...(room.monsoonLaneMatch ? { monsoonLaneMatch: room.monsoonLaneMatch } : {}),
    ...(room.marbleRushMatch ? { marbleRushMatch: room.marbleRushMatch } : {}),
    createdAt: room.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function createRoomInRtdb(params: {
  progress: PlayerProgress;
  gameId: GameId;
  level?: number;
  gameMode?: StackStormMode;
  roomFormat?: RoomFormat;
}): Promise<GameRoom> {
  const { progress, gameId, level = 1, gameMode, roomFormat = 'ffa' } = params;
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('Sign in required to create a room.');
  }

  try {
    await user.getIdToken();

    let roomCode = generateCleanRoomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = await get(ref(rtdb, `rooms/${roomCode}`));
      if (!existing.exists()) break;
      roomCode = generateCleanRoomCode();
    }

    const mode: 'ffa' | 'team' = roomFormat === 'team_2v2' ? 'team' : 'ffa';
    const hostPlayer: RoomParticipant = {
      id: user.uid,
      uid: user.uid,
      name: progress.playerName,
      nickname: progress.playerName,
      avatarId: progress.avatarId,
      heroId: progress.equippedHero,
      petId: progress.equippedPet,
      level: Math.max(1, Number(progress.level || 1)),
      ready: true,
      isHost: true,
      team: mode === 'team' ? 'gold' : undefined,
      joinedAt: Date.now(),
      connected: true,
      isBotControlled: false,
    };

    const resolvedGameMode =
      gameId === 'stackstorm'
        ? gameMode ?? (mode === 'team' ? 'coop' : 'versus')
        : undefined;

    const room: GameRoom = {
      code: roomCode,
      hostId: user.uid,
      hostUid: user.uid,
      gameId,
      ...(resolvedGameMode ? { gameMode: resolvedGameMode } : {}),
      roomFormat,
      mode,
      level: Math.max(1, Number(level || 1)),
      status: 'waiting',
      players: [hostPlayer],
      rematch: null,
      matchRound: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const rtdbPayload = toRtdbRoomPayload(room);
    await set(ref(rtdb, `rooms/${roomCode}`), rtdbPayload);
    await onDisconnect(ref(rtdb, `rooms/${roomCode}/players/${user.uid}`)).remove().catch(() => {});

    return room;
  } catch (err) {
    console.error('[RoomCreate]', err);
    throw new Error(
      formatRtdbOperationError(err, 'Could not create room right now. Please try again.')
    );
  }
}

export async function joinRoomInRtdb(params: {
  codeRaw: string;
  progress: PlayerProgress;
}): Promise<GameRoom | null> {
  const upper = params.codeRaw.trim().toUpperCase();
  if (!upper || upper.length < 4) {
    throw new Error('Enter a valid 6-character room code.');
  }

  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('Sign in required to join a room.');
  }

  try {
    await user.getIdToken();
    const roomRef = ref(rtdb, `rooms/${upper}`);
    const snap = await get(roomRef);
    if (!snap.exists()) {
      throw new Error('Room not found or already ended.');
    }

    const room = normalizeRoomFromRtdb(snap.val());
    if (!room || room.status === 'finished' || room.status === 'abandoned') {
      throw new Error('Room not found or already ended.');
    }

    const existingPlayer = room.players.find((p) => p.id === user.uid || p.uid === user.uid);
    if (room.status === 'playing' && !existingPlayer) {
      throw new Error('Match already in progress! Ask the host for a new room.');
    }

    const isTeam = room.roomFormat === 'team_2v2' || room.mode === 'team';
    const goldCount = room.players.filter((p) => p.team === 'gold' && p.id !== user.uid).length;
    const emeraldCount = room.players.filter((p) => p.team === 'emerald' && p.id !== user.uid).length;
    const assignedTeam: RoomTeamId | undefined = isTeam
      ? existingPlayer?.team ?? (goldCount <= emeraldCount ? 'gold' : 'emerald')
      : undefined;

    const isPlaying = room.status === 'playing';
    const playerPayload = sanitizeForRtdb({
      uid: user.uid,
      id: user.uid,
      nickname: params.progress.playerName,
      name: params.progress.playerName,
      avatarId: params.progress.avatarId,
      heroId: params.progress.equippedHero,
      petId: params.progress.equippedPet,
      level: Math.max(1, Number(params.progress.level || 1)),
      ready: existingPlayer?.ready ?? (isPlaying ? true : false),
      isHost: existingPlayer?.isHost ?? room.hostId === user.uid,
      team: isTeam ? assignedTeam ?? 'gold' : 'none',
      joinedAt: existingPlayer?.joinedAt ?? serverTimestamp(),
      connected: true,
      isBotControlled: false,
      ...(isPlaying ? { rejoinedAt: serverTimestamp() } : {}),
    });

    const playerRef = ref(rtdb, `rooms/${upper}/players/${user.uid}`);
    await onDisconnect(playerRef).cancel().catch(() => {});
    await set(playerRef, playerPayload);
    if (isPlaying) {
      await onDisconnect(playerRef)
        .update(
          sanitizeForRtdb({
            connected: false,
            isBotControlled: true,
            leftAt: serverTimestamp(),
          })
        )
        .catch(() => {});
      await setActiveRoomCodeInRtdb(user.uid, upper);
    } else {
      await onDisconnect(playerRef).remove().catch(() => {});
    }
    await update(roomRef, sanitizeForRtdb({ updatedAt: serverTimestamp() })).catch(() => {});

    // Read fresh room snapshot so all joined players are reflected accurately
    const refreshedSnap = await get(roomRef).catch(() => null);
    if (refreshedSnap && refreshedSnap.exists()) {
      const refreshedRoom = normalizeRoomFromRtdb(refreshedSnap.val());
      if (refreshedRoom) {
        return refreshedRoom;
      }
    }

    const updatedPlayers = existingPlayer
      ? room.players.map((p) =>
          p.id === user.uid
            ? {
                ...p,
                name: params.progress.playerName,
                nickname: params.progress.playerName,
                avatarId: params.progress.avatarId,
                heroId: params.progress.equippedHero,
                petId: params.progress.equippedPet,
                team: assignedTeam,
                connected: true,
                isBotControlled: false,
                ...(isPlaying ? { rejoinedAt: Date.now() } : {}),
              }
            : p
        )
      : [
          ...room.players,
          {
            id: user.uid,
            uid: user.uid,
            name: params.progress.playerName,
            nickname: params.progress.playerName,
            avatarId: params.progress.avatarId,
            heroId: params.progress.equippedHero,
            petId: params.progress.equippedPet,
            level: Math.max(1, Number(params.progress.level || 1)),
            ready: isPlaying ? true : false,
            isHost: room.hostId === user.uid,
            team: assignedTeam,
            joinedAt: Date.now(),
            connected: true,
            isBotControlled: false,
          },
        ];

    return {
      ...room,
      players: updatedPlayers,
      updatedAt: Date.now(),
    };
  } catch (err) {
    console.error('[RoomJoin]', err);
    throw new Error(
      formatRtdbOperationError(err, 'Unable to join room right now. Please retry.')
    );
  }
}

export async function verifyActiveRoomInRtdb(roomCode: string): Promise<GameRoom | null> {
  const upper = roomCode.trim().toUpperCase();
  if (!upper) return null;
  try {
    const snap = await get(ref(rtdb, `rooms/${upper}`));
    if (!snap.exists()) return null;
    const room = normalizeRoomFromRtdb(snap.val());
    if (!room || room.status === 'finished' || room.status === 'abandoned') return null;
    return room;
  } catch {
    return null;
  }
}

export async function setActiveRoomCodeInRtdb(
  uid: string,
  roomCode: string | null
): Promise<void> {
  const user = auth.currentUser;
  if (!uid || !user || user.uid !== uid) return;
  const activeRef = ref(rtdb, `users/${uid}/activeRoomCode`);
  if (!roomCode) {
    await remove(activeRef).catch(() => {});
  } else {
    await set(activeRef, roomCode.trim().toUpperCase()).catch(() => {});
  }
}

export async function armLobbyDisconnectInRtdb(roomCode: string, uid: string): Promise<void> {
  const user = auth.currentUser;
  const upper = roomCode.trim().toUpperCase();
  if (!upper || !uid || !user || user.uid !== uid) return;
  const playerRef = ref(rtdb, `rooms/${upper}/players/${uid}`);
  await onDisconnect(playerRef).cancel().catch(() => {});
  await onDisconnect(playerRef).remove().catch(() => {});
  await setActiveRoomCodeInRtdb(uid, null);
}

export async function armPlayingDisconnectInRtdb(roomCode: string, uid: string): Promise<void> {
  const user = auth.currentUser;
  const upper = roomCode.trim().toUpperCase();
  if (!upper || !uid || !user || user.uid !== uid) return;
  const playerRef = ref(rtdb, `rooms/${upper}/players/${uid}`);
  await onDisconnect(playerRef).cancel().catch(() => {});
  await update(
    playerRef,
    sanitizeForRtdb({
      connected: true,
      isBotControlled: false,
    })
  ).catch(() => {});
  await onDisconnect(playerRef)
    .update(
      sanitizeForRtdb({
        connected: false,
        isBotControlled: true,
        leftAt: serverTimestamp(),
      })
    )
    .catch(() => {});
  await setActiveRoomCodeInRtdb(uid, upper);
}

export async function leaveMatchSoftlyInRtdb(
  roomCode: string,
  uid: string
): Promise<'bot_takeover' | 'abandoned'> {
  const upper = roomCode.trim().toUpperCase();
  if (!upper || !uid) return 'abandoned';
  const playerRef = ref(rtdb, `rooms/${upper}/players/${uid}`);
  await onDisconnect(playerRef).cancel().catch(() => {});

  let outcome: 'bot_takeover' | 'abandoned' = 'bot_takeover';
  try {
    await runTransaction(ref(rtdb, `rooms/${upper}`), (cur) => {
      if (!cur || typeof cur !== 'object') {
        outcome = 'abandoned';
        return cur;
      }
      const normalized = normalizeRoomFromRtdb(cur);
      if (!normalized || normalized.status !== 'playing') {
        outcome = 'abandoned';
        return cur;
      }
      const nextPlayers = normalized.players.map((p) =>
        p.id === uid
          ? {
              ...p,
              connected: false,
              isBotControlled: true,
              leftAt: Date.now(),
            }
          : p
      );
      const remainingHumans = nextPlayers.filter(
        (p) => p.connected !== false && !p.isBotControlled && !p.isBot
      );
      if (remainingHumans.length === 0) {
        outcome = 'abandoned';
        const abandonedRoom: GameRoom = {
          ...normalized,
          status: 'abandoned',
          players: nextPlayers,
          updatedAt: Date.now(),
        };
        return toRtdbRoomPayload(abandonedRoom);
      }

      outcome = 'bot_takeover';
      const nextHostId = remainingHumans.some((p) => p.id === normalized.hostId)
        ? normalized.hostId
        : remainingHumans[0].id;
      const updatedRoom: GameRoom = {
        ...normalized,
        hostId: nextHostId,
        hostUid: nextHostId,
        players: nextPlayers.map((p) => ({
          ...p,
          isHost: p.id === nextHostId,
        })),
        updatedAt: Date.now(),
      };
      return toRtdbRoomPayload(updatedRoom);
    });
  } catch {
    outcome = 'abandoned';
  }

  if (outcome === 'abandoned') {
    await setActiveRoomCodeInRtdb(uid, null);
    await remove(ref(rtdb, `rooms/${upper}`)).catch(() => {});
  }
  return outcome;
}

export async function cleanupAbandonedRoomIfEmptyInRtdb(roomCode: string): Promise<void> {
  const upper = roomCode.trim().toUpperCase();
  if (!upper) return;
  try {
    let wasAbandoned = false;
    await runTransaction(ref(rtdb, `rooms/${upper}`), (cur) => {
      if (!cur || typeof cur !== 'object') return cur;
      const normalized = normalizeRoomFromRtdb(cur);
      if (!normalized || normalized.status !== 'playing') return cur;
      const remainingHumans = normalized.players.filter(
        (p) => p.connected !== false && !p.isBotControlled && !p.isBot
      );
      if (remainingHumans.length > 0) return cur;
      wasAbandoned = true;
      return toRtdbRoomPayload({
        ...normalized,
        status: 'abandoned',
        updatedAt: Date.now(),
      });
    });
    if (wasAbandoned) {
      await remove(ref(rtdb, `rooms/${upper}`)).catch(() => {});
    }
  } catch {
    // ignore
  }
}

export async function getRecoverableMatchForUserInRtdb(
  uid: string
): Promise<ActiveMatchRecovery | null> {
  const user = auth.currentUser;
  if (!uid || !user || user.uid !== uid) return null;
  try {
    const codeSnap = await get(ref(rtdb, `users/${uid}/activeRoomCode`));
    if (!codeSnap.exists()) return null;
    const roomCode = String(codeSnap.val() ?? '').trim().toUpperCase();
    if (!roomCode) {
      await setActiveRoomCodeInRtdb(uid, null);
      return null;
    }
    const roomSnap = await get(ref(rtdb, `rooms/${roomCode}`));
    if (!roomSnap.exists()) {
      await setActiveRoomCodeInRtdb(uid, null);
      return null;
    }
    const room = normalizeRoomFromRtdb(roomSnap.val());
    if (!room || room.status !== 'playing') {
      await setActiveRoomCodeInRtdb(uid, null);
      return null;
    }
    const hasMySlot = room.players.some((p) => (p.uid || p.id) === uid);
    if (!hasMySlot) {
      await setActiveRoomCodeInRtdb(uid, null);
      return null;
    }
    // Check stale matches > 30 mins
    if (Date.now() - room.updatedAt > 30 * 60 * 1000) {
      await setActiveRoomCodeInRtdb(uid, null);
      return null;
    }
    const gameMeta = GAMES_CATALOG.find((g) => g.id === room.gameId);
    return {
      roomCode,
      gameId: room.gameId,
      gameTitle: gameMeta?.name ?? room.gameId.toUpperCase(),
      mode: room.roomFormat === 'team_2v2' || room.mode === 'team' ? 'team' : 'ffa',
      level: room.level,
      updatedAt: room.updatedAt,
    };
  } catch {
    return null;
  }
}

export async function rejoinActiveMatchInRtdb(
  roomCode: string,
  progress: PlayerProgress
): Promise<GameRoom | null> {
  const user = auth.currentUser;
  const upper = roomCode.trim().toUpperCase();
  if (!upper || !user || user.isAnonymous) return null;
  try {
    await user.getIdToken();
    const roomRef = ref(rtdb, `rooms/${upper}`);
    const snap = await get(roomRef);
    if (!snap.exists()) {
      await setActiveRoomCodeInRtdb(user.uid, null);
      return null;
    }
    const room = normalizeRoomFromRtdb(snap.val());
    if (!room || room.status !== 'playing') {
      await setActiveRoomCodeInRtdb(user.uid, null);
      return null;
    }
    const existing = room.players.find((p) => (p.uid || p.id) === user.uid);
    if (!existing) {
      await setActiveRoomCodeInRtdb(user.uid, null);
      return null;
    }

    const playerRef = ref(rtdb, `rooms/${upper}/players/${user.uid}`);
    await update(
      playerRef,
      sanitizeForRtdb({
        connected: true,
        isBotControlled: false,
        rejoinedAt: serverTimestamp(),
        nickname: progress.playerName,
        name: progress.playerName,
        avatarId: progress.avatarId,
        ...(progress.equippedHero ? { heroId: progress.equippedHero } : {}),
        ...(progress.equippedPet ? { petId: progress.equippedPet } : {}),
      })
    );
    await armPlayingDisconnectInRtdb(upper, user.uid);
    await update(roomRef, sanitizeForRtdb({ updatedAt: serverTimestamp() })).catch(() => {});
    const freshSnap = await get(roomRef);
    return freshSnap.exists() ? normalizeRoomFromRtdb(freshSnap.val()) : room;
  } catch {
    return null;
  }
}

export async function dismissActiveRoomRejoinInRtdb(
  uid: string,
  roomCode?: string
): Promise<void> {
  await setActiveRoomCodeInRtdb(uid, null);
  if (roomCode) {
    const upper = roomCode.trim().toUpperCase();
    await onDisconnect(ref(rtdb, `rooms/${upper}/players/${uid}`)).cancel().catch(() => {});
    await cleanupAbandonedRoomIfEmptyInRtdb(upper);
  }
}

export async function requestRematchInRtdb(
  roomCode: string,
  requester: { uid: string; name: string }
): Promise<RoomRematchState | null> {
  const user = auth.currentUser;
  const upper = roomCode.trim().toUpperCase();
  if (!upper || !user || user.uid !== requester.uid) return null;
  const rematchRef = ref(rtdb, `rooms/${upper}/rematch`);
  const nowServer = getServerNow();
  try {
    const res = await runTransaction(rematchRef, (cur) => {
      const existing = normalizeRematchState(cur);
      if (existing && existing.status === 'pending' && Date.now() < existing.expiresAt) {
        return sanitizeForRtdb({
          ...existing,
          responses: {
            ...existing.responses,
            [requester.uid]: 'accepted',
          },
        });
      }
      return sanitizeForRtdb({
        requestId: `rm_${upper}_${nowServer}`,
        requestedByUid: requester.uid,
        requestedByName: requester.name,
        status: 'pending',
        reason: 'none',
        rejectedByName: '',
        responses: {
          [requester.uid]: 'accepted',
        },
        createdAt: nowServer,
        expiresAt: nowServer + 15_000,
      });
    });
    return res.committed ? normalizeRematchState(res.snapshot.val()) : null;
  } catch {
    return null;
  }
}

export async function respondToRematchInRtdb(
  roomCode: string,
  uid: string,
  nickname: string,
  decision: 'accepted' | 'rejected',
  reason: 'declined' | 'left' | 'timeout' = 'declined'
): Promise<RoomRematchState | null> {
  const user = auth.currentUser;
  const upper = roomCode.trim().toUpperCase();
  if (!upper || !uid || !user || user.uid !== uid) return null;
  const rematchRef = ref(rtdb, `rooms/${upper}/rematch`);
  try {
    const res = await runTransaction(rematchRef, (cur) => {
      const existing = normalizeRematchState(cur);
      if (!existing) return cur;
      if (existing.status === 'rejected') return cur;
      const nextResponses: Record<string, 'accepted' | 'rejected'> = {
        ...existing.responses,
        [uid]: decision,
      };
      if (decision === 'rejected') {
        return sanitizeForRtdb({
          ...existing,
          status: 'rejected',
          reason,
          rejectedByName: nickname,
          responses: nextResponses,
        });
      }
      return sanitizeForRtdb({
        ...existing,
        responses: nextResponses,
      });
    });
    return res.committed ? normalizeRematchState(res.snapshot.val()) : null;
  } catch {
    return null;
  }
}

export async function cancelRematchInRtdb(
  roomCode: string,
  uid: string,
  nickname: string,
  asLeft = false
): Promise<void> {
  const upper = roomCode.trim().toUpperCase();
  if (!upper) return;
  if (asLeft) {
    await respondToRematchInRtdb(upper, uid, nickname, 'rejected', 'left');
  } else {
    await remove(ref(rtdb, `rooms/${upper}/rematch`)).catch(() => {});
  }
}

export async function sendInviteInRtdb(params: {
  from: PlayerProgress;
  roomCode: string;
  gameId: GameId;
  gameTitle: string;
  mode: 'ffa' | 'team';
  toUid: string;
}): Promise<RoomInvite> {
  const { from, roomCode, gameId, gameTitle, mode, toUid } = params;
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('Sign in required to send invites.');
  }
  if (!toUid || toUid === user.uid) {
    throw new Error('Cannot invite yourself.');
  }

  try {
    await user.getIdToken();
    const invListRef = ref(rtdb, `invites/${toUid}`);
    const newInvRef = push(invListRef);
    const inviteId = newInvRef.key || `inv_${Date.now()}`;
    const nowServer = getServerNow();
    const expiresAt = nowServer + 180_000;

    const payload = sanitizeForRtdb({
      id: inviteId,
      roomCode: roomCode.trim().toUpperCase(),
      gameId,
      gameTitle,
      mode,
      fromUid: user.uid,
      fromName: from.playerName,
      fromNickname: from.playerName,
      fromAvatar: from.avatarId,
      fromHeroId: from.equippedHero,
      createdAt: serverTimestamp(),
      expiresAt,
    });

    await set(newInvRef, payload);

    return {
      id: inviteId,
      roomCode: roomCode.trim().toUpperCase(),
      gameId,
      gameTitle,
      mode,
      fromUid: user.uid,
      fromName: from.playerName,
      fromNickname: from.playerName,
      fromAvatar: from.avatarId,
      fromHeroId: from.equippedHero,
      createdAt: nowServer,
      expiresAt,
    };
  } catch (err) {
    console.error('[InviteSend]', err);
    throw new Error(
      formatRtdbOperationError(err, 'Unable to send invite right now. Please retry.')
    );
  }
}
