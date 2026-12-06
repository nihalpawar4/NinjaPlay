import {
  ActiveTrialContext,
  AvatarId,
  BoxRewardResult,
  GameId,
  HeroId,
  OnlinePlayer,
  PetId,
  PlayerProgress,
  RivalBountySpec,
  TrialsDailyState,
} from '../types/game';
import { HERO_CATALOG, PET_CATALOG } from '../data/catalog';
import { computePrestigeMatchGems, getTodayKey } from './rewardsEngine';

export const GAUNTLET_STAGE_WIN_GEMS = 8;
export const GAUNTLET_FINAL_GEMS = 65;
export const GAUNTLET_FINAL_SHARDS = 5;
export const GAUNTLET_RETRY_COST_GEMS = 100;

export interface GauntletStageMeta {
  stageIndex: number; // 1..5
  gameId: GameId;
  shortLabel: string;
  gameTitle: string;
  level: number;
  targetDesc: string;
}

export interface ForgeItemStatus {
  key: string;
  targetType: 'hero' | 'pet';
  targetId: HeroId | PetId;
  name: string;
  rarity: string;
  accent: string;
  image: string;
  currentShards: number;
  requiredShards: number;
  pct: number;
  canForge: boolean;
}

function hashDayString(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getMsUntilMidnightLocal(): number {
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, tomorrow.getTime() - now.getTime());
}

export function ensureDailyTrialsState(
  raw?: TrialsDailyState | null,
  dateKey = getTodayKey()
): TrialsDailyState {
  if (!raw || raw.dateKey !== dateKey) {
    return {
      dateKey,
      gauntletStage: 1,
      gauntletLives: 3,
      gauntletRetryCount: 0,
      gauntletCompletedToday: false,
      claimedBountyIds: [],
    };
  }
  return {
    dateKey,
    gauntletStage: Math.max(1, Math.min(5, raw.gauntletStage || 1)),
    gauntletLives: Math.max(0, Math.min(3, raw.gauntletLives ?? 3)),
    gauntletRetryCount: Math.max(0, raw.gauntletRetryCount ?? 0),
    gauntletCompletedToday: Boolean(raw.gauntletCompletedToday),
    claimedBountyIds: Array.isArray(raw.claimedBountyIds) ? raw.claimedBountyIds : [],
  };
}

/**
 * Deterministic Daily 5-Game Gauntlet Relay linking all 5 NinjaPlay games in order.
 */
export function getDailyGauntletStages(dateKey = getTodayKey()): GauntletStageMeta[] {
  const seed = hashDayString(`gauntlet:${dateKey}`);
  return [
    {
      stageIndex: 1,
      gameId: 'bingo25',
      shortLabel: 'Bingo',
      gameTitle: 'Bingo 25',
      level: 4 + (seed % 10),
      targetDesc: 'Win a 5-line Bingo battle',
    },
    {
      stageIndex: 2,
      gameId: 'stackstorm',
      shortLabel: 'Stack',
      gameTitle: 'Stack Storm',
      level: 5 + ((seed >>> 4) % 12),
      targetDesc: 'Stabilize above target height',
    },
    {
      stageIndex: 3,
      gameId: 'glowtrails',
      shortLabel: 'Glow',
      gameTitle: 'Glow Trails',
      level: 5 + ((seed >>> 8) % 12),
      targetDesc: 'Capture courtyard target zone',
    },
    {
      stageIndex: 4,
      gameId: 'monsoonlane',
      shortLabel: 'Monsoon',
      gameTitle: 'Monsoon Lane',
      level: 4 + ((seed >>> 12) % 10),
      targetDesc: 'Rescue courtyard kites in rain',
    },
    {
      stageIndex: 5,
      gameId: 'marblerush',
      shortLabel: 'Marble',
      gameTitle: 'Marble Rush',
      level: 4 + ((seed >>> 16) % 10),
      targetDesc: 'Claim 1st Place in the Boss Race',
    },
  ];
}

const SOLO_CHALLENGER_ROSTER: Array<{ name: string; avatarId: AvatarId }> = [
  { name: 'Temple Challenger', avatarId: 'fox' },
  { name: 'Courtyard Guardian', avatarId: 'rabbit' },
  { name: 'Lantern Warden', avatarId: 'owl' },
];

/**
 * Deterministic 3 daily Rival Bounties using live Firebase Leaderboard contenders when available,
 * cleanly falling back to Courtyard Challenger titles with zero hardcoded fake accounts.
 */
export function getDailyRivalBounties(
  dateKey = getTodayKey(),
  livePlayers: OnlinePlayer[] = [],
  selfId = ''
): RivalBountySpec[] {
  const seed = hashDayString(`bounties:${dateKey}`);

  const marbleTargetSec = 38 + (seed % 5); // e.g., Beat 00:38 .. 00:42
  const stackTargetM = Number((2.3 + ((seed >>> 3) % 5) * 0.2).toFixed(1)); // e.g., Beat 2.5m..3.1m
  const glowTargetPct = 38 + ((seed >>> 6) % 5) * 2; // e.g., Beat 38%..46%
  const monsoonTargetSec = 46 + ((seed >>> 9) % 6); // e.g., Beat 00:46..00:51
  const bingoMaxCalls = 18 + ((seed >>> 12) % 3); // e.g., Win <= 19 Calls

  const externalContenders = livePlayers
    .filter((p) => !p.isSelf && p.id !== selfId && p.name.trim().length > 0)
    .sort((a, b) => b.wins - a.wins);

  const pickContender = (slotIdx: number) => {
    if (externalContenders[slotIdx]) {
      return {
        name: externalContenders[slotIdx].name,
        avatarId: externalContenders[slotIdx].avatarId,
      };
    }
    return SOLO_CHALLENGER_ROSTER[slotIdx % SOLO_CHALLENGER_ROSTER.length];
  };

  const rot = seed % 2;
  const r0 = pickContender(0);
  const r1 = pickContender(1);
  const r2 = pickContender(2);

  const poolA: RivalBountySpec =
    rot === 0
      ? {
          id: `bounty_${dateKey}_1`,
          rivalName: r0.name,
          avatarId: r0.avatarId,
          gameId: 'marblerush',
          level: 4 + (seed % 8),
          targetDesc: `Marble Rush • Beat 00:${String(marbleTargetSec).padStart(2, '0')}`,
          targetMetric: marbleTargetSec,
          stakeGems: 50,
          rewardGems: 95,
        }
      : {
          id: `bounty_${dateKey}_1`,
          rivalName: r0.name,
          avatarId: r0.avatarId,
          gameId: 'bingo25',
          level: 4 + (seed % 8),
          targetDesc: `Bingo 25 • Win in ${bingoMaxCalls} Calls`,
          targetMetric: bingoMaxCalls,
          stakeGems: 50,
          rewardGems: 95,
        };

  const poolB: RivalBountySpec =
    rot === 0
      ? {
          id: `bounty_${dateKey}_2`,
          rivalName: r1.name,
          avatarId: r1.avatarId,
          gameId: 'stackstorm',
          level: 6 + ((seed >>> 5) % 8),
          targetDesc: `Stack Storm • Beat ${stackTargetM.toFixed(1)}m`,
          targetMetric: stackTargetM,
          stakeGems: 80,
          rewardGems: 150,
        }
      : {
          id: `bounty_${dateKey}_2`,
          rivalName: r1.name,
          avatarId: r1.avatarId,
          gameId: 'monsoonlane',
          level: 5 + ((seed >>> 5) % 8),
          targetDesc: `Monsoon Lane • Finish in ${monsoonTargetSec}s`,
          targetMetric: monsoonTargetSec,
          stakeGems: 80,
          rewardGems: 150,
        };

  const poolC: RivalBountySpec = {
    id: `bounty_${dateKey}_3`,
    rivalName: r2.name,
    avatarId: r2.avatarId,
    gameId: 'glowtrails',
    level: 6 + ((seed >>> 9) % 10),
    targetDesc: `Glow Trails • Beat ${glowTargetPct}%`,
    targetMetric: glowTargetPct,
    stakeGems: 120,
    rewardGems: 225,
  };

  return [poolA, poolB, poolC];
}

export function getForgeItems(progress: PlayerProgress): ForgeItemStatus[] {
  const shards = progress.shards ?? {};
  const list: ForgeItemStatus[] = [];

  for (const h of HERO_CATALOG) {
    if (h.price <= 0 || h.shardCost <= 0) continue;
    if (progress.unlockedHeroes.includes(h.id)) continue;
    const key = `hero:${h.id}`;
    const currentShards = Math.max(0, Math.floor(shards[key] ?? 0));
    list.push({
      key,
      targetType: 'hero',
      targetId: h.id,
      name: h.name,
      rarity: h.rarity,
      accent: h.accent,
      image: h.previewImage,
      currentShards,
      requiredShards: h.shardCost,
      pct: Math.min(100, Math.round((currentShards / h.shardCost) * 100)),
      canForge: currentShards >= h.shardCost,
    });
  }

  for (const p of PET_CATALOG) {
    if (p.price <= 0 || p.shardCost <= 0) continue;
    if (progress.unlockedPets.includes(p.id)) continue;
    const key = `pet:${p.id}`;
    const currentShards = Math.max(0, Math.floor(shards[key] ?? 0));
    list.push({
      key,
      targetType: 'pet',
      targetId: p.id,
      name: p.name,
      rarity: p.rarity,
      accent: p.accent,
      image: p.image,
      currentShards,
      requiredShards: p.shardCost,
      pct: Math.min(100, Math.round((currentShards / p.shardCost) * 100)),
      canForge: currentShards >= p.shardCost,
    });
  }

  // Sort ready-to-forge first, then highest percentage, keeping Arjun Ronin prominent cleanly at 0%
  return list.sort((a, b) => {
    if (a.canForge !== b.canForge) return a.canForge ? -1 : 1;
    if (b.pct !== a.pct) return b.pct - a.pct;
    if (b.currentShards !== a.currentShards) return b.currentShards - a.currentShards;
    if (a.targetId === 'arjun') return -1;
    if (b.targetId === 'arjun') return 1;
    return a.requiredShards - b.requiredShards;
  });
}

export function applyShardRewardToRecord(
  shards: Record<string, number> | undefined,
  reward: BoxRewardResult['shardReward']
): Record<string, number> {
  const next = { ...(shards ?? {}) };
  if (!reward || reward.amount <= 0) return next;
  next[reward.key] = (next[reward.key] ?? 0) + reward.amount;
  return next;
}

export function hasTrialsNotificationBadge(progress: PlayerProgress): boolean {
  const t = ensureDailyTrialsState(progress.trials);
  if (!t.gauntletCompletedToday && t.gauntletLives > 0) return true;
  return getForgeItems(progress).some((item) => item.canForge);
}

/**
 * Evaluates whether a finished Bounty match beat the rival's benchmark honestly.
 */
export function evaluateBountySuccess(
  ctx: Extract<ActiveTrialContext, { mode: 'bounty' }>,
  opts: { won: boolean; elapsedSec?: number; metricValue?: number }
): boolean {
  if (!opts.won) return false;
  switch (ctx.gameId) {
    case 'marblerush':
      return typeof opts.elapsedSec === 'number' && opts.elapsedSec <= ctx.targetMetric;
    case 'monsoonlane':
      return typeof opts.elapsedSec === 'number' && opts.elapsedSec <= ctx.targetMetric;
    case 'stackstorm':
      return typeof opts.metricValue === 'number' && opts.metricValue >= ctx.targetMetric;
    case 'glowtrails':
      return typeof opts.metricValue === 'number' && opts.metricValue >= ctx.targetMetric;
    case 'bingo25':
      return typeof opts.metricValue === 'number' && opts.metricValue <= ctx.targetMetric;
    default:
      return opts.won;
  }
}

export function resolveMatchOutcomeMeta(opts: {
  gameId: GameId;
  level: number;
  baseWon: boolean;
  stars: number;
  progress: PlayerProgress;
  inMatchBonus?: number;
  closeEffort?: boolean;
  elapsedSec?: number;
  metricValue?: number;
  trialContext?: ActiveTrialContext | null;
  rivalMode?: {
    rivalId: string;
    name: string;
    portrait: string;
    skillFactor: number;
    gemReward: number;
  } | null;
}): {
  isTrial: boolean;
  isRivalDuel?: boolean;
  trialMode?: 'gauntlet' | 'bounty';
  won: boolean;
  stars: number;
  gemsEarned: number;
  alreadyCleared: boolean;
  trialTitle?: string;
  trialSubtitle?: string;
} {
  if (opts.trialContext?.mode === 'bounty') {
    const won = evaluateBountySuccess(opts.trialContext, {
      won: opts.baseWon,
      elapsedSec: opts.elapsedSec,
      metricValue: opts.metricValue,
    });
    const gemsEarned = won ? opts.trialContext.rewardGems : 0;
    return {
      isTrial: true,
      trialMode: 'bounty',
      won,
      stars: won ? 3 : 0,
      gemsEarned,
      alreadyCleared: false,
      trialTitle: won ? 'BOUNTY CLAIMED!' : 'STAKE LOST',
      trialSubtitle: won
        ? `Defeated ${opts.trialContext.rivalName} • ${opts.trialContext.targetDesc}`
        : `Missed ${opts.trialContext.targetDesc} • Stake forfeited`,
    };
  }

  if (opts.trialContext?.mode === 'gauntlet') {
    const state = ensureDailyTrialsState(opts.progress.trials);
    const gemsEarned = opts.baseWon
      ? state.gauntletCompletedToday
        ? 3
        : GAUNTLET_STAGE_WIN_GEMS
      : 0;
    return {
      isTrial: true,
      trialMode: 'gauntlet',
      won: opts.baseWon,
      stars: opts.baseWon ? opts.stars : 0,
      gemsEarned,
      alreadyCleared: state.gauntletCompletedToday,
      trialTitle: opts.baseWon
        ? opts.trialContext.stageIndex === 5
          ? 'GAUNTLET CLEARED!'
          : `STAGE ${opts.trialContext.stageIndex} CLEARED!`
        : 'STAGE FAILED',
      trialSubtitle: opts.baseWon
        ? opts.trialContext.stageIndex === 5 && !state.gauntletCompletedToday
          ? `Stage 5/5 Boss Defeated • Vault Ready!`
          : `Gauntlet Stage ${opts.trialContext.stageIndex} / 5 Complete`
        : state.gauntletCompletedToday
        ? `Practice Stage ${opts.trialContext.stageIndex} / 5 Failed`
        : `Lost 1 Heart • ${Math.max(0, state.gauntletLives - 1)} Remaining`,
    };
  }

  if (opts.rivalMode) {
    const won = opts.baseWon;
    const rivalNameUpper = opts.rivalMode.name.toUpperCase();
    return {
      isTrial: false,
      isRivalDuel: true,
      won,
      stars: won ? Math.max(1, opts.stars) : 0,
      gemsEarned: won ? opts.rivalMode.gemReward : 0,
      alreadyCleared: false,
      trialTitle: won ? 'VICTORY!' : `${rivalNameUpper} WON!`,
      trialSubtitle: won
        ? `DEFEATED ${rivalNameUpper}!`
        : `${opts.rivalMode.name} claimed this duel • Rematch!`,
    };
  }

  const alreadyCleared = (opts.progress.levelStars?.[`${opts.gameId}:${opts.level}`] ?? 0) > 0;
  const gemsEarned = computePrestigeMatchGems({
    level: opts.level,
    won: opts.baseWon,
    stars: opts.stars,
    alreadyCleared,
    closeEffort: opts.closeEffort,
    inMatchBonus: opts.inMatchBonus,
  });

  return {
    isTrial: false,
    won: opts.baseWon,
    stars: opts.stars,
    gemsEarned,
    alreadyCleared,
  };
}
