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
  onValue,
  ref,
  remove,
  runTransaction,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import { auth, googleProvider, rtdb } from '../firebase/firebaseConfig';
import { AuthGateStatus, AvatarId, PlayPassData, PlayerProgress } from '../types/game';
import { setLedgerBalance } from './gemLedger';
import {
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
    await set(ref(rtdb, userPath), initialUserDoc);
  } catch (err) {
    console.error(`[RTDB Write Failed] ${userPath}:`, err);
    return {
      ok: false,
      error: 'Could not save your courtyard profile. Please check your connection and try again.',
    };
  }

  const initialLeaderboardDoc = {
    id: activeUser.uid,
    name: cleanName,
    avatarId,
    level: nextProgress.level,
    wins: nextProgress.wins,
    totalWins: nextProgress.wins,
    gems: nextProgress.gems,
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
    updatedAt: Date.now(),
  };

  const leaderboardPath = `leaderboard/${activeUser.uid}`;
  // 3. Targeted leaderboard entry write
  try {
    await set(ref(rtdb, leaderboardPath), initialLeaderboardDoc);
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
  await set(ref(rtdb, `users/${uid}/profile`), payload);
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
  const uid = auth.currentUser?.uid;
  if (uid) {
    await remove(ref(rtdb, `presence/${uid}`)).catch(() => {});
  }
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
