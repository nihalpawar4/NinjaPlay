import {
  AvatarId,
  BoxRewardResult,
  BoxTier,
  DailyQuest,
  HeroId,
  PetId,
  PlayerProgress,
  ThemeId,
} from '../types/game';
import { HERO_CATALOG, PET_CATALOG } from '../data/catalog';

export const STREAK_REWARDS = [
  { day: 1, gems: 5, label: '+5', type: 'gems' as const },
  { day: 2, gems: 8, label: '+8', type: 'gems' as const },
  { day: 3, gems: 12, label: '+12', type: 'gems' as const },
  { day: 4, gems: 15, label: '+15', type: 'gems' as const },
  { day: 5, gems: 20, label: '+20', type: 'gems' as const },
  { day: 6, gems: 35, label: 'PAPER', type: 'gift' as const },
  { day: 7, gems: 95, label: 'JADE', type: 'royal' as const },
];

export interface SpinWedge {
  id: string;
  label: string;
  shortLabel: string;
  color: string;
  weight: number;
  gems: number;
  bonusBox?: BoxTier;
}

// Clockwise starting at 12 o'clock (Index 0..7): Prestige Scarcity Wheel Weights (Sum = 100%)
export const SPIN_WEDGES: SpinWedge[] = [
  { id: 'jadeBox', label: 'Jade Box', shortLabel: 'JADE BOX', color: '#10B981', weight: 1.5, gems: 0, bonusBox: 'jade' },
  { id: 'g10', label: '+10 Gems', shortLabel: '+10', color: '#1D4ED8', weight: 26, gems: 10 },
  { id: 'g15', label: '+15 Gems', shortLabel: '+15', color: '#D97706', weight: 24, gems: 15 },
  { id: 'g25', label: '+25 Gems', shortLabel: '+25', color: '#059669', weight: 20, gems: 25 },
  { id: 'g40', label: '+40 Gems', shortLabel: '+40', color: '#2563EB', weight: 13, gems: 40 },
  { id: 'g65', label: '+65 Gems', shortLabel: '+65', color: '#B45309', weight: 8, gems: 65 },
  { id: 'g120', label: '+120 Jackpot', shortLabel: '+120', color: '#9333EA', weight: 3, gems: 120 },
  { id: 'paperBox', label: 'Paper Box', shortLabel: 'PAPER BOX', color: '#475569', weight: 4.5, gems: 0, bonusBox: 'paper' },
];

export const RESPIN_COST_GEMS = 200;
export const LUCKY_SPIN_TARGET = 7;
export const SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export const BOX_COSTS: Record<BoxTier, number> = {
  paper: 350,
  jade: 850,
  solar: 1400,
  royal: 2400,
  mythic: 4800,
};

export interface SurpriseBoxCatalogItem {
  tier: BoxTier;
  title: string;
  rarity: string;
  cost: number;
  oddsSummary: string;
  ringClass: string;
  badgeClass: string;
  glowColor: string;
}

export const SURPRISE_BOX_CATALOG: SurpriseBoxCatalogItem[] = [
  {
    tier: 'paper',
    title: 'PAPER BOX',
    rarity: 'Common',
    cost: BOX_COSTS.paper,
    oddsSummary: 'Always 35-85 Gems | 93% Gems Only, 6.5% +2-3 Shards, 0.5% Hero/Pet',
    ringClass: 'border-slate-400/55 hover:border-slate-200/80',
    badgeClass: 'bg-slate-700/85 text-slate-200',
    glowColor: 'rgba(203, 213, 225, 0.35)',
  },
  {
    tier: 'jade',
    title: 'JADE BOX',
    rarity: 'Rare',
    cost: BOX_COSTS.jade,
    oddsSummary: 'Always 95-210 Gems | 86% Gems Only, 12.5% +4-6 Shards, 1.5% Hero/Pet',
    ringClass: 'border-emerald-400/60 hover:border-emerald-300',
    badgeClass: 'bg-emerald-600/85 text-emerald-50',
    glowColor: 'rgba(16, 185, 129, 0.48)',
  },
  {
    tier: 'solar',
    title: 'SOLAR VAULT',
    rarity: 'Epic',
    cost: BOX_COSTS.solar,
    oddsSummary: 'Always 180-360 Gems | 81% Gems Only, 16.5% +6-9 Shards, 2.5% Hero/Pet/Theme',
    ringClass: 'border-amber-400/65 hover:border-amber-200',
    badgeClass: 'bg-amber-500/85 text-amber-950',
    glowColor: 'rgba(245, 158, 11, 0.54)',
  },
  {
    tier: 'royal',
    title: 'ROYAL BOX',
    rarity: 'Legendary',
    cost: BOX_COSTS.royal,
    oddsSummary: 'Always 320-620 Gems | 76% Gems Only, 19.5% +10-14 Shards, 4.5% Hero/Pet',
    ringClass: 'border-purple-400/70 hover:border-purple-200',
    badgeClass: 'bg-purple-600/90 text-purple-50',
    glowColor: 'rgba(192, 132, 252, 0.56)',
  },
  {
    tier: 'mythic',
    title: 'MYTHIC RELIC',
    rarity: 'Mythic',
    cost: BOX_COSTS.mythic,
    oddsSummary: 'Always 650-1,250 Gems | 64% +18-24 Shards, 28% +25-35 Shards, 8.0% Hero/Pet',
    ringClass: 'border-rose-400/75 hover:border-amber-300',
    badgeClass: 'bg-gradient-to-r from-rose-500 to-amber-500 text-white',
    glowColor: 'rgba(244, 63, 94, 0.58)',
  },
];

export function getTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getTotalStars(progress: PlayerProgress): number {
  return Object.values(progress.levelStars ?? {}).reduce(
    (sum, stars) => sum + (Number.isFinite(stars) ? Math.max(0, Math.min(3, stars)) : 0),
    0
  );
}

export interface NinjaRankTier {
  title: string;
  tierLevel: number;
  minStars: number;
  nextStars: number;
}

const NINJA_RANK_TIERS: Array<{ title: string; tierLevel: number; minStars: number }> = [
  { title: 'Temple Scout', tierLevel: 1, minStars: 0 },
  { title: 'Lantern Initiate', tierLevel: 2, minStars: 12 },
  { title: 'Shadow Adept', tierLevel: 3, minStars: 30 },
  { title: 'Monsoon Blade', tierLevel: 4, minStars: 60 },
  { title: 'Star Sovereign', tierLevel: 5, minStars: 100 },
  { title: 'Grand Master', tierLevel: 6, minStars: 150 },
];

export function getNinjaRank(totalStars: number): NinjaRankTier {
  let current = NINJA_RANK_TIERS[0];
  let nextStars = NINJA_RANK_TIERS[1].minStars;
  for (let i = 0; i < NINJA_RANK_TIERS.length; i++) {
    if (totalStars >= NINJA_RANK_TIERS[i].minStars) {
      current = NINJA_RANK_TIERS[i];
      nextStars = NINJA_RANK_TIERS[i + 1]?.minStars ?? current.minStars + 50;
    }
  }
  return {
    title: current.title,
    tierLevel: current.tierLevel,
    minStars: current.minStars,
    nextStars,
  };
}

export function canClaimStreakToday(progress: PlayerProgress): boolean {
  return progress.lastStreakClaimDate !== getTodayKey();
}

export function pickWeightedSpinWedge(): { wedge: SpinWedge; index: number } {
  const total = SPIN_WEDGES.reduce((acc, w) => acc + w.weight, 0);
  let r = Math.random() * total;
  for (let i = 0; i < SPIN_WEDGES.length; i++) {
    r -= SPIN_WEDGES[i].weight;
    if (r <= 0) {
      return { wedge: SPIN_WEDGES[i], index: i };
    }
  }
  return { wedge: SPIN_WEDGES[0], index: 0 };
}

export function getSpinCooldownRemainingMs(progress: PlayerProgress): number {
  if (!progress.lastFreeSpinAt) return 0;
  const elapsed = Date.now() - progress.lastFreeSpinAt;
  return Math.max(0, SPIN_COOLDOWN_MS - elapsed);
}

export function getDailyBoxCooldownRemainingMs(progress: PlayerProgress): number {
  if (!progress.lastDailyBoxAt) return 0;
  const elapsed = Date.now() - progress.lastDailyBoxAt;
  return Math.max(0, SPIN_COOLDOWN_MS - elapsed);
}

export function canClaimDailyBox(progress: PlayerProgress): boolean {
  return getDailyBoxCooldownRemainingMs(progress) === 0;
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.ceil(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function randInt(min: number, max: number): number {
  return Math.floor(min + Math.random() * (max - min + 1));
}

export function pickRandomShardReward(
  unlockedHeroes: HeroId[] = ['kaze'],
  unlockedPets: PetId[] = ['rabbit'],
  minShards: number,
  maxShards: number
): BoxRewardResult['shardReward'] | undefined {
  const lockedHeroes = HERO_CATALOG.filter((h) => h.price > 0 && !unlockedHeroes.includes(h.id));
  const lockedPets = PET_CATALOG.filter((p) => p.price > 0 && !unlockedPets.includes(p.id));
  const pool = [
    ...lockedHeroes.map((h) => ({
      key: `hero:${h.id}`,
      targetId: h.id as HeroId,
      targetType: 'hero' as const,
      name: h.name,
    })),
    ...lockedPets.map((p) => ({
      key: `pet:${p.id}`,
      targetId: p.id as PetId,
      targetType: 'pet' as const,
      name: p.name,
    })),
  ];

  // If every single hero & pet is already unlocked, reward shards on a signature hero
  const fallbackPool = [
    { key: 'hero:arjun', targetId: 'arjun' as HeroId, targetType: 'hero' as const, name: 'Arjun Ronin' },
  ];
  const chosen =
    pool.length > 0
      ? pool[Math.floor(Math.random() * pool.length)]
      : fallbackPool[0];

  return {
    ...chosen,
    amount: randInt(minShards, maxShards),
  };
}

/**
 * Daily 24h Free Supply Relic:
 * Always +12-28 Gems + 1-2 Relic Shards, with 0.4% ultra-rare direct Hero/Pet unlock.
 */
export function rollDailyFreeBox(
  unlockedHeroes: HeroId[] = ['kaze'],
  unlockedPets: PetId[] = ['rabbit']
): BoxRewardResult {
  const gemsEarned = randInt(12, 28);
  const availHeroes = HERO_CATALOG.filter((h) => h.price > 0 && !unlockedHeroes.includes(h.id));
  const availPets = PET_CATALOG.filter((p) => p.price > 0 && !unlockedPets.includes(p.id));

  let unlockedHero: HeroId | undefined;
  let unlockedPet: PetId | undefined;
  const rareRoll = Math.random();

  if (rareRoll < 0.004 && (availHeroes.length > 0 || availPets.length > 0)) {
    if (availPets.length > 0 && (availHeroes.length === 0 || Math.random() < 0.6)) {
      unlockedPet = availPets[Math.floor(Math.random() * availPets.length)].id;
    } else if (availHeroes.length > 0) {
      unlockedHero = availHeroes[Math.floor(Math.random() * availHeroes.length)].id;
    }
  }

  const shardReward = pickRandomShardReward(unlockedHeroes, unlockedPets, 1, 2);
  let label = shardReward
    ? `+${gemsEarned} Gems & +${shardReward.amount} ${shardReward.name} Shard`
    : `+${gemsEarned} Gems`;
  if (unlockedHero) {
    label = `Ultra-Rare Hero ${unlockedHero.toUpperCase()} + ${gemsEarned} Gems`;
  } else if (unlockedPet) {
    label = `Ultra-Rare Pet ${unlockedPet.toUpperCase()} + ${gemsEarned} Gems`;
  }

  return {
    tier: 'paper',
    gemsEarned,
    unlockedHero,
    unlockedPet,
    shardReward,
    label,
  };
}

/**
 * Prestige Scarcity Surprise Box Roll:
 * EVERY tier always drops modest Gems alongside rare Relic Shards or Ultra-Rare unlocks.
 */
export function rollSurpriseBox(
  tier: BoxTier,
  _unlockedAvatars: AvatarId[],
  unlockedThemes: ThemeId[],
  unlockedHeroes: HeroId[] = ['kaze'],
  unlockedPets: PetId[] = ['rabbit']
): BoxRewardResult {
  const heroesByTier: Record<BoxTier, HeroId[]> = {
    paper: ['sora'],
    jade: ['sora', 'arjun', 'mira'],
    solar: ['arjun', 'mira', 'sora', 'vayu'],
    royal: ['arjun', 'mira', 'vayu', 'zara'],
    mythic: ['vayu', 'zara', 'arjun', 'mira', 'sora'],
  };

  const petsByTier: Record<BoxTier, PetId[]> = {
    paper: ['fox', 'cat'],
    jade: ['fox', 'cat', 'owl', 'bear'],
    solar: ['cat', 'owl', 'bear', 'fox'],
    royal: ['owl', 'bear', 'tiger'],
    mythic: ['tiger', 'bear', 'owl', 'fox', 'cat'],
  };

  const themesByTier: Record<BoxTier, ThemeId[]> = {
    paper: ['emerald-jungle'],
    jade: ['emerald-jungle', 'twilight-lanterns'],
    solar: ['twilight-lanterns', 'emerald-jungle'],
    royal: ['twilight-lanterns', 'obsidian-stealth', 'emerald-jungle'],
    mythic: ['obsidian-stealth', 'twilight-lanterns', 'emerald-jungle'],
  };

  const availHeroes = heroesByTier[tier].filter((h) => !unlockedHeroes.includes(h));
  const availPets = petsByTier[tier].filter((p) => !unlockedPets.includes(p));
  const availThemes = themesByTier[tier].filter((t) => !unlockedThemes.includes(t));

  const gemRanges: Record<BoxTier, [number, number]> = {
    paper: [35, 85],
    jade: [95, 210],
    solar: [180, 360],
    royal: [320, 620],
    mythic: [650, 1250],
  };

  const [minG, maxG] = gemRanges[tier];
  const gemsEarned = randInt(minG, maxG);

  const roll = Math.random();
  let unlockedHero: HeroId | undefined;
  let unlockedPet: PetId | undefined;
  let unlockedTheme: ThemeId | undefined;
  let shardReward: BoxRewardResult['shardReward'] | undefined;
  let isJackpot = false;

  if (tier === 'paper') {
    // 93% Gems only, 6.5% +2-3 Shards, 0.5% Ultra-Rare Pet/Hero
    if (roll >= 0.995 && (availPets.length > 0 || availHeroes.length > 0)) {
      if (availPets.length > 0 && (availHeroes.length === 0 || Math.random() < 0.65)) {
        unlockedPet = availPets[Math.floor(Math.random() * availPets.length)];
      } else {
        unlockedHero = availHeroes[Math.floor(Math.random() * availHeroes.length)];
      }
      isJackpot = true;
    } else if (roll >= 0.93) {
      shardReward = pickRandomShardReward(unlockedHeroes, unlockedPets, 2, 3);
    }
  } else if (tier === 'jade') {
    // 86% Gems only, 12.5% +4-6 Shards, 1.5% Very Rare Pet/Hero
    if (roll >= 0.985 && (availPets.length > 0 || availHeroes.length > 0)) {
      if (availPets.length > 0 && (availHeroes.length === 0 || Math.random() < 0.6)) {
        unlockedPet = availPets[Math.floor(Math.random() * availPets.length)];
      } else {
        unlockedHero = availHeroes[Math.floor(Math.random() * availHeroes.length)];
      }
      isJackpot = true;
    } else if (roll >= 0.86) {
      shardReward = pickRandomShardReward(unlockedHeroes, unlockedPets, 4, 6);
    }
  } else if (tier === 'solar') {
    // 81% Gems only, 16.5% +6-9 Shards, 2.5% Rare Hero/Pet/Theme
    if (roll >= 0.975 && (availHeroes.length > 0 || availPets.length > 0 || availThemes.length > 0)) {
      const pickRoll = Math.random();
      if (availHeroes.length > 0 && pickRoll < 0.45) {
        unlockedHero = availHeroes[Math.floor(Math.random() * availHeroes.length)];
      } else if (availPets.length > 0 && pickRoll < 0.82) {
        unlockedPet = availPets[Math.floor(Math.random() * availPets.length)];
      } else if (availThemes.length > 0) {
        unlockedTheme = availThemes[Math.floor(Math.random() * availThemes.length)];
      }
      isJackpot = true;
    } else if (roll >= 0.81) {
      shardReward = pickRandomShardReward(unlockedHeroes, unlockedPets, 6, 9);
    }
  } else if (tier === 'royal') {
    // 76% Gems only, 19.5% +10-14 Shards, 4.5% Legendary Hero/Pet/Theme
    if (roll >= 0.955 && (availHeroes.length > 0 || availPets.length > 0 || availThemes.length > 0)) {
      const pickRoll = Math.random();
      if (availHeroes.length > 0 && pickRoll < 0.5) {
        unlockedHero = availHeroes[Math.floor(Math.random() * availHeroes.length)];
      } else if (availPets.length > 0 && pickRoll < 0.88) {
        unlockedPet = availPets[Math.floor(Math.random() * availPets.length)];
      } else if (availThemes.length > 0) {
        unlockedTheme = availThemes[Math.floor(Math.random() * availThemes.length)];
      }
      isJackpot = true;
    } else if (roll >= 0.76) {
      shardReward = pickRandomShardReward(unlockedHeroes, unlockedPets, 10, 14);
    }
  } else if (tier === 'mythic') {
    // 64% Gems + Big Shards (18-24), 28% Gems + Mega Shards (25-35), 8.0% Direct Mythic Hero/Pet
    if (roll >= 0.92 && (availHeroes.length > 0 || availPets.length > 0)) {
      if (availHeroes.length > 0 && (availPets.length === 0 || Math.random() < 0.6)) {
        unlockedHero = availHeroes[Math.floor(Math.random() * availHeroes.length)];
      } else {
        unlockedPet = availPets[Math.floor(Math.random() * availPets.length)];
      }
      isJackpot = true;
    } else if (roll >= 0.64) {
      shardReward = pickRandomShardReward(unlockedHeroes, unlockedPets, 25, 35);
      isJackpot = true;
    } else {
      shardReward = pickRandomShardReward(unlockedHeroes, unlockedPets, 18, 24);
    }
  }

  // Build crisp descriptive label
  let label = `+${gemsEarned} Gems`;
  if (unlockedHero) {
    label = `Unlocked Hero ${unlockedHero.toUpperCase()} + ${gemsEarned} Gems`;
  } else if (unlockedPet) {
    label = `Unlocked Pet ${unlockedPet.toUpperCase()} + ${gemsEarned} Gems`;
  } else if (unlockedTheme) {
    label = `Unlocked Scenic Theme + ${gemsEarned} Gems`;
  } else if (shardReward) {
    label = `+${gemsEarned} Gems & +${shardReward.amount} ${shardReward.name} Shards`;
  }

  return {
    tier,
    gemsEarned,
    unlockedHero,
    unlockedPet,
    unlockedTheme,
    shardReward,
    isJackpot,
    label,
  };
}

/**
 * Unified match payout math enforcing prestige scarcity:
 * - First-time clear: +8 to +22 Gems (+ up to +3 capped in-match bonuses)
 * - Replay already-cleared level: +3 Gems flat
 * - Close defeat: +1 Gem (early exit: 0)
 */
export function computePrestigeMatchGems(opts: {
  level: number;
  won: boolean;
  stars: number;
  alreadyCleared?: boolean;
  closeEffort?: boolean;
  inMatchBonus?: number;
}): number {
  if (!opts.won) {
    return opts.closeEffort ? 1 : 0;
  }
  if (opts.alreadyCleared) {
    return 3;
  }
  const safeLevel = Math.max(1, Math.floor(opts.level || 1));
  const starAdd = opts.stars >= 3 ? 4 : opts.stars === 2 ? 2 : 0;
  const clearBase = Math.min(22, 8 + Math.min(10, Math.floor((safeLevel - 1) / 8)) + starAdd);
  const cappedBonus = Math.min(3, Math.max(0, Math.floor(opts.inMatchBonus || 0)));
  return clearBase + cappedBonus;
}

export function createDailyQuests(): DailyQuest[] {
  return [
    {
      id: 'q-matches',
      title: 'Courtyard Striker',
      description: 'Play 2 NinjaPlay matches',
      target: 2,
      progress: 0,
      gemReward: 15,
      claimed: false,
      type: 'matches',
    },
    {
      id: 'q-lines',
      title: 'Line & Trail Master',
      description: 'Complete 5 lines or challenges',
      target: 5,
      progress: 0,
      gemReward: 22,
      claimed: false,
      type: 'lines',
    },
    {
      id: 'q-spin',
      title: 'Lucky Ninja',
      description: 'Spin the Daily Wheel or open a Box',
      target: 1,
      progress: 0,
      gemReward: 12,
      claimed: false,
      type: 'spin',
    },
  ];
}

export function advanceQuestProgress(
  quests: DailyQuest[],
  type: DailyQuest['type'],
  delta: number
): DailyQuest[] {
  return quests.map((q) => {
    if (q.type !== type && !(type === 'boxes' && q.type === 'spin')) return q;
    return {
      ...q,
      progress: Math.min(q.target, q.progress + delta),
    };
  });
}
