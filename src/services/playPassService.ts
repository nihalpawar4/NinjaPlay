import { HeroId, PetId, PlayPassData, PlayPassType, PlayerProgress, ThemeId } from '../types/game';

export const WELCOME_TRIAL_DURATION_MS = 10 * 60 * 1000;
export const WELCOME_TRIAL_GEMS = 10_000;
export const POST_TRIAL_STARTER_GEMS = 100;

export const DAY_PASS_DURATION_MS = 24 * 60 * 60 * 1000;
export const WEEK_PASS_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export const ALL_HERO_IDS: readonly HeroId[] = [
  'kaze',
  'sora',
  'arjun',
  'mira',
  'vayu',
  'zara',
];

export const ALL_PET_IDS: readonly PetId[] = [
  'rabbit',
  'fox',
  'cat',
  'owl',
  'bear',
  'tiger',
];

export const ALL_THEME_IDS: readonly ThemeId[] = [
  'sunlit-courtyard',
  'emerald-jungle',
  'twilight-lanterns',
  'obsidian-stealth',
];

export interface PlayPassPlanMeta {
  id: 'day' | 'week';
  title: string;
  subtitle: string;
  originalPrice: number;
  price: number;
  discountBadge: string;
  durationMs: number;
}

export const PLAY_PASS_PLANS: Record<'day' | 'week', PlayPassPlanMeta> = {
  day: {
    id: 'day',
    title: '1-DAY PLAY PASS',
    subtitle: '24h Full Unlock',
    originalPrice: 7500,
    price: 6000,
    discountBadge: '20% OFF • DAILY OFFER',
    durationMs: DAY_PASS_DURATION_MS,
  },
  week: {
    id: 'week',
    title: '1-WEEK PLAY PASS',
    subtitle: '7 Days Full Unlock',
    originalPrice: 18000,
    price: 12000,
    discountBadge: '33% OFF • BEST VALUE',
    durationMs: WEEK_PASS_DURATION_MS,
  },
};

export interface UpcomingPassPerk {
  id: string;
  icon: 'worlds' | 'variants' | 'clan' | 'heart' | 'nameplate';
  title: string;
  description: string;
}

export const UPCOMING_PASS_PERKS: readonly UpcomingPassPerk[] = [
  {
    id: 'early-worlds',
    icon: 'worlds',
    title: 'Early Access to 5 Upcoming Worlds',
    description:
      'Play Frostbound Odyssey, Sanctum Sprint, Cloudburst Rescue, Lifeline Rapids, and Skyforge Siege 7 days before public release.',
  },
  {
    id: 'mythic-variants',
    icon: 'variants',
    title: 'Exclusive Mythic Hero & Pet Variants',
    description:
      'Access Pass-only obsidian-gold armor styles and radiant trail effects.',
  },
  {
    id: 'clan-rooms',
    icon: 'clan',
    title: 'Private Clan & Tournament Rooms',
    description:
      'Host custom 8-player bracket rooms with custom rules and private spectator slots.',
  },
  {
    id: 'gauntlet-shield',
    icon: 'heart',
    title: 'Priority Gauntlet Shield',
    description: '1 free extra Gauntlet Heart per daily 5-Game Gauntlet run.',
  },
  {
    id: 'gold-nameplate',
    icon: 'nameplate',
    title: 'Golden Pass Nameplate & Custom Match Presets',
    description:
      'Exclusive antique-gold leaderboard nameplate and quick tactical callouts in Live Rooms.',
  },
];

export function createWelcomeTrialPlayPass(now = Date.now()): PlayPassData {
  return {
    type: 'welcome_trial',
    startedAt: now,
    expiresAt: now + WELCOME_TRIAL_DURATION_MS,
    trialUsed: true,
    trialExpiredHandled: false,
  };
}

export function createPaidPlayPass(
  planId: 'day' | 'week',
  previous?: PlayPassData | null,
  now = Date.now()
): PlayPassData {
  const plan = PLAY_PASS_PLANS[planId];
  const baseStart =
    previous && previous.type === planId && previous.expiresAt > now
      ? previous.expiresAt
      : now;
  return {
    type: planId,
    startedAt: now,
    expiresAt: baseStart + plan.durationMs,
    trialUsed: previous?.trialUsed ?? true,
    trialExpiredHandled: true,
  };
}

export function isPlayPassActive(
  playPass?: PlayPassData | null,
  now = Date.now()
): boolean {
  if (!playPass) return false;
  return (
    playPass.type !== 'none' &&
    Number.isFinite(playPass.expiresAt) &&
    playPass.expiresAt > now
  );
}

export function isWelcomeTrialActive(
  playPass?: PlayPassData | null,
  now = Date.now()
): boolean {
  return isPlayPassActive(playPass, now) && playPass?.type === 'welcome_trial';
}

export function getPlayPassRemainingMs(
  playPass?: PlayPassData | null,
  now = Date.now()
): number {
  if (!isPlayPassActive(playPass, now)) return 0;
  return Math.max(0, (playPass?.expiresAt ?? 0) - now);
}

export function formatPlayPassCountdown(remainingMs: number): string {
  const safeSec = Math.max(0, Math.floor(remainingMs / 1000));
  if (safeSec >= 24 * 3600) {
    const days = Math.floor(safeSec / (24 * 3600));
    const hours = Math.floor((safeSec % (24 * 3600)) / 3600);
    return `${days}d ${String(hours).padStart(2, '0')}h`;
  }
  if (safeSec >= 3600) {
    const hrs = Math.floor(safeSec / 3600);
    const mins = Math.floor((safeSec % 3600) / 60);
    const secs = safeSec % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function normalizePermanentHeroes(list?: readonly HeroId[] | null): HeroId[] {
  const valid = Array.isArray(list) ? list.filter((h): h is HeroId => ALL_HERO_IDS.includes(h)) : [];
  return Array.from(new Set<HeroId>(['kaze', ...valid]));
}

export function normalizePermanentPets(list?: readonly PetId[] | null): PetId[] {
  const valid = Array.isArray(list) ? list.filter((p): p is PetId => ALL_PET_IDS.includes(p)) : [];
  return Array.from(new Set<PetId>(['rabbit', ...valid]));
}

export function normalizePermanentThemes(list?: readonly ThemeId[] | null): ThemeId[] {
  const valid = Array.isArray(list) ? list.filter((t): t is ThemeId => ALL_THEME_IDS.includes(t)) : [];
  return Array.from(new Set<ThemeId>(['sunlit-courtyard', ...valid]));
}

export function applyPlayPassExpiration(
  progress: PlayerProgress,
  now = Date.now()
): {
  expiredNow: boolean;
  wasWelcomeTrial: boolean;
  nextProgress: PlayerProgress;
} {
  const pass = progress.playPass;
  const permHeroes = normalizePermanentHeroes(progress.permanentHeroes);
  const permPets = normalizePermanentPets(progress.permanentPets);
  const permThemes = normalizePermanentThemes(progress.permanentThemes);

  if (isPlayPassActive(pass, now)) {
    return {
      expiredNow: false,
      wasWelcomeTrial: false,
      nextProgress: {
        ...progress,
        permanentHeroes: permHeroes,
        permanentPets: permPets,
        permanentThemes: permThemes,
        unlockedHeroes: [...ALL_HERO_IDS],
        unlockedPets: [...ALL_PET_IDS],
        unlockedThemes: [...ALL_THEME_IDS],
      },
    };
  }

  if (pass && pass.type !== 'none' && Number.isFinite(pass.expiresAt) && now >= pass.expiresAt) {
    const wasWelcomeTrial = pass.type === 'welcome_trial';
    const safeEquippedHero: HeroId = permHeroes.includes(progress.equippedHero)
      ? progress.equippedHero
      : 'kaze';
    const safeEquippedPet: PetId = permPets.includes(progress.equippedPet)
      ? progress.equippedPet
      : 'rabbit';
    const safeActiveTheme: ThemeId = permThemes.includes(progress.activeTheme)
      ? progress.activeTheme
      : 'sunlit-courtyard';

    return {
      expiredNow: true,
      wasWelcomeTrial,
      nextProgress: {
        ...progress,
        gems: wasWelcomeTrial ? POST_TRIAL_STARTER_GEMS : progress.gems,
        permanentHeroes: permHeroes,
        permanentPets: permPets,
        permanentThemes: permThemes,
        unlockedHeroes: permHeroes,
        unlockedPets: permPets,
        unlockedThemes: permThemes,
        equippedHero: safeEquippedHero,
        equippedPet: safeEquippedPet,
        activeTheme: safeActiveTheme,
        playPass: {
          type: 'none',
          startedAt: pass.startedAt,
          expiresAt: 0,
          trialUsed: true,
          trialExpiredHandled: true,
        },
      },
    };
  }

  return {
    expiredNow: false,
    wasWelcomeTrial: false,
    nextProgress: {
      ...progress,
      permanentHeroes: permHeroes,
      permanentPets: permPets,
      permanentThemes: permThemes,
      unlockedHeroes: Array.from(new Set<HeroId>([...permHeroes, ...(progress.unlockedHeroes ?? [])])),
      unlockedPets: Array.from(new Set<PetId>([...permPets, ...(progress.unlockedPets ?? [])])),
      unlockedThemes: Array.from(new Set<ThemeId>([...permThemes, ...(progress.unlockedThemes ?? [])])),
    },
  };
}

export function getPlayPassShortBadgeLabel(
  playPass?: PlayPassData | null,
  now = Date.now()
): string | null {
  if (!isPlayPassActive(playPass, now) || !playPass) return null;
  const cd = formatPlayPassCountdown(getPlayPassRemainingMs(playPass, now));
  if (playPass.type === 'welcome_trial') return `FREE PASS • ${cd}`;
  if (playPass.type === 'day') return `1D PASS • ${cd}`;
  return `1W PASS • ${cd}`;
}

export function hasGoldPassCrest(playPass?: PlayPassData | null, now = Date.now()): boolean {
  if (!isPlayPassActive(playPass, now) || !playPass) return false;
  return playPass.type === 'day' || playPass.type === 'week' || playPass.type === 'welcome_trial';
}

export function getPassLabelForType(passType?: PlayPassType): string {
  if (passType === 'welcome_trial') return '10-MIN WELCOME PASS';
  if (passType === 'day') return '1-DAY PLAY PASS';
  if (passType === 'week') return '1-WEEK PLAY PASS';
  return 'NO ACTIVE PASS';
}
