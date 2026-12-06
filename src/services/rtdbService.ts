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
import { get, onValue, ref, remove, set } from 'firebase/database';
import { auth, googleProvider, rtdb } from '../firebase/firebaseConfig';
import { AuthGateStatus, AvatarId, PlayerProgress } from '../types/game';
import { setLedgerBalance } from './gemLedger';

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

  const nextProgress: PlayerProgress = {
    ...starterProgress,
    playerId: activeUser.uid,
    playerName: cleanName,
    avatarId,
    unlockedAvatars: [avatarId],
    equippedHero: 'kaze',
    unlockedHeroes: ['kaze'],
    equippedPet: 'rabbit',
    unlockedPets: ['rabbit'],
    unlockedThemes: ['sunlit-courtyard'],
    activeTheme: 'sunlit-courtyard',
    gems: 120,
    email: activeUser.email ?? null,
    authProvider,
    wishlist: {},
  };

  await updateProfile(activeUser, { displayName: cleanName }).catch(() => {});

  const profilePayload = {
    ...nextProgress,
    nickname: cleanName,
    nicknameSlug: slug,
    updatedAt: Date.now(),
  };

  const initialUserDoc = {
    profile: profilePayload,
    wishlist: {},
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
    const [profileSnap, wishlistSnap] = await Promise.all([
      get(ref(rtdb, `users/${user.uid}/profile`)),
      get(ref(rtdb, `users/${user.uid}/wishlist`)),
    ]);
    const rawProfile = profileSnap.exists()
      ? (profileSnap.val() as Record<string, unknown>)
      : null;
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
