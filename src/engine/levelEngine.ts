import {
  AvatarId,
  BingoTwist,
  GameId,
  GlowObstacleRect,
  GlowSpeedPad,
  GlowTrailsLevel,
  GlowTrailsTwist,
  LevelTwistSpec,
  MarbleRushLevel,
  MonsoonLaneLevel,
  ProceduralLevel,
  StackStormLevel,
  StackStormPieceId,
  StackStormTwist,
} from '../types/game';
import { buildMonsoonLaneLevel } from '../games/monsoonlane/monsoonLevelBuilder';
import { buildMarbleRushLevel } from '../games/marblerush/marbleTrack';

export const WORLD_CHAPTERS = [
  { id: 1, title: 'MONSOON LANE', subtitle: 'Sunlit Courtyard', startLevel: 1, endLevel: 30, themeColor: '#22C55E' },
  { id: 2, title: 'STACK ROOFTOP', subtitle: 'Lantern Pagodas', startLevel: 31, endLevel: 60, themeColor: '#F59E0B' },
  { id: 3, title: 'MARBLE GARDEN', subtitle: 'Ancient Terrace', startLevel: 61, endLevel: 90, themeColor: '#38BDF8' },
  { id: 4, title: 'GLOW ARENA', subtitle: 'Crystal Summit', startLevel: 91, endLevel: 120, themeColor: '#A855F7' },
  { id: 5, title: 'SKY SANCTUM', subtitle: 'Apex Temple Horizon', startLevel: 121, endLevel: 150, themeColor: '#FBBF24' },
] as const;

export const MAX_PROCEDURAL_LEVELS = 150;

interface TwistBlueprint {
  id: string;
  title: string;
  description: string;
  params: Record<string, number | boolean>;
}

const GAME_TWIST_POOL: Record<GameId, readonly TwistBlueprint[]> = {
  bingo25: [
    {
      id: 'blitz_4s',
      title: '4S BLITZ TIMERS',
      description: 'Turn countdown tightens to 4.0s per move!',
      params: { turnSec: 4, blitz4s: true },
    },
    {
      id: 'frozen_center',
      title: 'FROZEN CENTER',
      description: 'Center tile starts iced over until any 1 line completes!',
      params: { frozenCenter: true },
    },
    {
      id: 'quick_3',
      title: 'QUICK 3 SPRINT',
      description: 'Fast sprint — first ninja to finish 3 lines wins!',
      params: { targetLines: 3, quick3: true },
    },
    {
      id: 'double_gems',
      title: 'TRIPLE GEM TILES',
      description: 'Spawns 3 emerald bonus gem tiles on the board!',
      params: { bonusGemTiles: 3, doubleGems: true },
    },
  ],
  stackstorm: [
    {
      id: 'monsoon_gusts',
      title: 'MONSOON GUSTS',
      description: 'Visible wind gusts pulse every 4.5s pushing falling blocks!',
      params: { gustIntervalMs: 4500, monsoonGusts: true },
    },
    {
      id: 'wet_stone',
      title: 'WET STONE',
      description: 'Slick rain-wet surfaces lower friction to 0.62x!',
      params: { frictionMult: 0.62, wetStone: true },
    },
    {
      id: 'heavy_brass',
      title: 'HEAVY BRASS',
      description: 'Dense 1.65x brass blocks tilt off-center seesaws sharply!',
      params: { massMult: 1.65, heavyBrass: true },
    },
    {
      id: 'narrow_beam',
      title: 'NARROW BEAM',
      description: 'Seesaw timber beam shrinks 18% for crisp precision!',
      params: { beamWidthMult: 0.82, narrowBeam: true },
    },
  ],
  glowtrails: [
    {
      id: 'vortex_surge',
      title: 'VORTEX SURGE',
      description: 'Spawns 2 extra golden vortex boost pads on the courtyard!',
      params: { extraPads: 2, vortexSurge: true },
    },
    {
      id: 'hyper_dash',
      title: 'HYPER DASH',
      description: 'Dash cooldown halved to 2.1s for aggressive trail cuts!',
      params: { dashCooldownSec: 2.1, hyperDash: true },
    },
    {
      id: 'sudden_cut',
      title: 'SUDDEN CUT',
      description: '1-life high-stakes round with +4 Bonus Gems on win!',
      params: { livesCount: 1, bonusGems: 4, suddenCut: true },
    },
    {
      id: 'twin_rivals',
      title: 'TWIN RIVALS',
      description: 'An extra rival spirit patrols the firefly courtyard!',
      params: { extraRivals: 1, twinRivals: true },
    },
  ],
  monsoonlane: [
    {
      id: 'crumbling_tiles',
      title: 'CRUMBLING TILES',
      description: 'Marked wet ledges tremble and drop 1.4s after landing!',
      params: { crumbleDelaySec: 1.4, crumbleRespawnSec: 3.0, crumblingTiles: true },
    },
    {
      id: 'crosswind',
      title: 'MONSOON CROSSWIND',
      description: 'Visible blowing rain & petals push mid-air leaps!',
      params: { crosswind: true },
    },
    {
      id: 'seesaw_vaults',
      title: 'SEESAW VAULTS',
      description: 'Extra wooden seesaw catapults reach high bonus balconies!',
      params: { extraSeesaws: true, seesawVaults: true },
    },
    {
      id: 'multi_kite',
      title: 'MULTI-KITE RESCUE',
      description: 'Rescue 2 to 3 stranded kites across rooftop tiers!',
      params: { multiKite: true },
    },
  ],
  marblerush: [
    {
      id: 'open_rails',
      title: 'OPEN SKY RAILS',
      description: 'Longer unguarded cliff bends demand sharp steering!',
      params: { openRails: true },
    },
    {
      id: 'vortex_express',
      title: 'VORTEX EXPRESS',
      description: 'Extra chained turquoise boost vortexes line straightaways!',
      params: { extraVortexes: 2, vortexExpress: true },
    },
    {
      id: 'bamboo_shortcuts',
      title: 'BAMBOO SHORTCUTS',
      description: 'Narrow raised bamboo bridges cut across inner hairpins!',
      params: { extraShortcuts: 1, bambooShortcuts: true },
    },
    {
      id: 'bollard_slalom',
      title: 'BOLLARD SLALOM',
      description: 'Carved sandstone bollards slide rhythmically across lanes!',
      params: { bollardSlalom: true },
    },
  ],
};

/**
 * Sawtooth difficulty formula:
 * - Climbs smoothly from 0.15 (Lv. 1) to 0.95 (Lv. 100+).
 * - Every 5-level chapter dips -0.08 on Lv.+1, ramps Lv.+2..+4, and spikes +0.10 on Boss Lv.+5.
 */
export function computeSawtoothDifficulty(level: number): {
  isBossLevel: boolean;
  difficultyTier: number;
} {
  const safeLevel = Math.max(1, Math.min(MAX_PROCEDURAL_LEVELS, Math.floor(level || 1)));
  const isBossLevel = safeLevel % 5 === 0;
  const ratio = Math.min(1, (safeLevel - 1) / 99);
  const base = 0.15 + ratio * 0.80;
  const posInCycle = ((safeLevel - 1) % 5) + 1;

  let sawOffset = 0;
  if (safeLevel > 1) {
    if (posInCycle === 1) sawOffset = -0.08;
    else if (posInCycle === 2) sawOffset = 0;
    else if (posInCycle === 3) sawOffset = 0.03;
    else if (posInCycle === 4) sawOffset = 0.06;
    else sawOffset = 0.10;
  }

  return {
    isBossLevel,
    difficultyTier: Number(Math.max(0.15, Math.min(0.99, base + sawOffset)).toFixed(3)),
  };
}

export function resolveGameTwist(
  gameId: GameId,
  level: number,
  isBossLevel: boolean
): LevelTwistSpec {
  const safeLevel = Math.max(1, Math.min(MAX_PROCEDURAL_LEVELS, Math.floor(level || 1)));
  if (safeLevel <= 3) {
    return {
      id: 'classic',
      title: 'CLASSIC',
      badgeText: 'CLASSIC INTRO',
      description: 'Clean foundational rules to sharpen core control.',
      params: {},
    };
  }

  const pool = GAME_TWIST_POOL[gameId];
  const idx = Math.floor((safeLevel - 4) / 3) % pool.length;
  const primary = pool[idx];

  // Combine two real mechanical twists on Milestone Boss stages Lv. 25, 50, 75, 100, 125, 150
  if (isBossLevel && safeLevel % 25 === 0) {
    const secondary = pool[(idx + 1) % pool.length];
    return {
      id: primary.id,
      title: `${primary.title} + ${secondary.title}`,
      badgeText: `BOSS STAGE • ${primary.title} + ${secondary.title}`,
      description: `${primary.description} Plus: ${secondary.description}`,
      secondaryTwist: {
        id: secondary.id,
        title: secondary.title,
        description: secondary.description,
      },
      params: { ...primary.params, ...secondary.params },
    };
  }

  return {
    id: primary.id,
    title: primary.title,
    badgeText: isBossLevel ? `BOSS STAGE • ${primary.title}` : `TWIST • ${primary.title}`,
    description: primary.description,
    params: { ...primary.params },
  };
}

/**
 * Deterministic 32-bit FNV-1a hash from (gameId, level, salt)
 */
export function hashSeed(gameId: GameId, level: number, salt = 0): number {
  const input = `${gameId}:${level}:${salt}`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG from uint32 seed
 */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getChapterForLevel(level: number) {
  const clamped = Math.max(1, Math.min(MAX_PROCEDURAL_LEVELS, level));
  return (
    WORLD_CHAPTERS.find((c) => clamped >= c.startLevel && clamped <= c.endLevel) ??
    WORLD_CHAPTERS[0]
  );
}

/**
 * Pure deterministic level generator producing 150+ unique achievable levels per game
 * with Sawtooth Difficulty scaling and active mechanical twist modifiers.
 */
export function generateProceduralLevel(gameId: GameId, level: number): ProceduralLevel {
  const safeLevel = Math.max(1, Math.min(MAX_PROCEDURAL_LEVELS, level));
  const seed = hashSeed(gameId, safeLevel);
  const rng = createRng(seed);
  const chapter = getChapterForLevel(safeLevel);
  const { isBossLevel, difficultyTier } = computeSawtoothDifficulty(safeLevel);
  const activeTwist = resolveGameTwist(gameId, safeLevel, isBossLevel);

  const hasBlitz = Boolean(activeTwist.params.blitz4s);
  const hasFrozen = Boolean(activeTwist.params.frozenCenter);
  const hasQuick3 = Boolean(activeTwist.params.quick3);
  const hasDoubleGems = Boolean(activeTwist.params.doubleGems);

  let twist: BingoTwist = 'Classic';
  if (hasBlitz) twist = 'Speed Blitz';
  else if (hasFrozen) twist = 'Frozen Center';
  else if (hasQuick3) twist = 'Quick 3';
  else if (hasDoubleGems) twist = 'Bonus Gem Tiles';

  const turnSeconds = hasBlitz ? 4 : 5;
  const targetLinesNeeded = hasQuick3 ? 3 : 5;

  const botCount =
    safeLevel === 1
      ? 1
      : safeLevel <= 4
      ? 2
      : isBossLevel
      ? Math.min(4, 3 + (safeLevel >= 15 ? 1 : 0))
      : safeLevel <= 15
      ? 3
      : Math.min(4, 3 + (rng() > 0.35 ? 1 : 0));

  // Challenger IQ follows sawtooth difficulty curve cleanly
  const botIQ = Math.min(0.95, Number((0.24 + difficultyTier * 0.68).toFixed(2)));

  // Pick 3 bonus gem numbers when double_gems is active, otherwise 1 on classic / 2 mid
  const pool = Array.from({ length: 25 }, (_, i) => i + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const gemTileCount = hasDoubleGems ? 3 : safeLevel <= 3 ? 1 : 2;
  const bonusGemNumbers = pool.slice(0, gemTileCount);

  const difficulty = Math.min(10, Math.max(1, Math.round(difficultyTier * 10)));
  const gemReward = 8 + Math.min(10, Math.floor((safeLevel - 1) / 8)) + (isBossLevel ? 2 : 0);

  return {
    gameId,
    level: safeLevel,
    seed,
    chapter: chapter.id,
    chapterTitle: chapter.title,
    difficulty,
    isBossLevel,
    difficultyTier,
    activeTwist,
    turnSeconds,
    targetLinesNeeded,
    botCount,
    botIQ,
    twist,
    gemReward,
    bonusGemNumbers,
  };
}

export function getBingo25Level(level: number): ProceduralLevel {
  return generateProceduralLevel('bingo25', level);
}

/**
 * Generates a unique shuffled 5x5 Bingo board (numbers 1-25) from a deterministic seed.
 */
export function generateBingoBoard(seed: number): number[] {
  const rng = createRng(seed);
  const nums = Array.from({ length: 25 }, (_, i) => i + 1);
  for (let i = nums.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [nums[i], nums[j]] = [nums[j], nums[i]];
  }
  return nums;
}

/**
 * All 12 winning lines in a 5x5 grid (5 rows, 5 cols, 2 diagonals).
 */
export const BINGO_LINES: number[][] = [
  // Rows
  [0, 1, 2, 3, 4],
  [5, 6, 7, 8, 9],
  [10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19],
  [20, 21, 22, 23, 24],
  // Columns
  [0, 5, 10, 15, 20],
  [1, 6, 11, 16, 21],
  [2, 7, 12, 17, 22],
  [3, 8, 13, 18, 23],
  [4, 9, 14, 19, 24],
  // Diagonals
  [0, 6, 12, 18, 24],
  [4, 8, 12, 16, 20],
];

export function evaluateBoardLines(board: number[], calledSet: Set<number>): number[] {
  const completed: number[] = [];
  BINGO_LINES.forEach((line, idx) => {
    if (line.every((cellIdx) => calledSet.has(board[cellIdx]))) {
      completed.push(idx);
    }
  });
  return completed;
}

/**
 * Smart tactical decision maker for Bingo 25 solo challengers.
 */
export function chooseBotCallNumber(
  board: number[],
  calledSet: Set<number>,
  botIQ: number,
  lockedCenterNumber: number | null
): number {
  const candidates = board.filter(
    (num) => !calledSet.has(num) && (lockedCenterNumber === null || num !== lockedCenterNumber)
  );
  if (candidates.length === 0) {
    const fallback = board.find((num) => !calledSet.has(num));
    return fallback ?? 1;
  }

  // Random exploratory move when below IQ threshold
  if (Math.random() > botIQ) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  // Score each unmarked number by how close its belonging lines are to completion
  let bestNum = candidates[0];
  let bestScore = -1;

  for (const num of candidates) {
    const cellIdx = board.indexOf(num);
    let score = 0;
    for (const line of BINGO_LINES) {
      if (!line.includes(cellIdx)) continue;
      let markedCount = 0;
      for (const idx of line) {
        if (calledSet.has(board[idx])) markedCount++;
      }
      if (markedCount === 4) score += 100;
      else if (markedCount === 3) score += 25;
      else if (markedCount === 2) score += 7;
      else score += 2;
    }
    // Prefer center / corner intersection tiles slightly
    if (cellIdx === 12) score += 4;
    if (score > bestScore) {
      bestScore = score;
      bestNum = num;
    }
  }

  return bestNum;
}

export const SOLO_CHALLENGERS: Array<{ id: string; name: string; avatarId: AvatarId }> = [
  { id: 'chal-runner', name: 'Temple Runner', avatarId: 'cat' },
  { id: 'chal-rival', name: 'Courtyard Rival', avatarId: 'fox' },
  { id: 'chal-pacer', name: 'Lantern Pacer', avatarId: 'owl' },
  { id: 'chal-guardian', name: 'Bamboo Challenger', avatarId: 'bear' },
];

const STACK_TWIST_ROTATION: StackStormTwist[] = [
  'Calm Courtyard',
  'Monsoon Gusts',
  'Heavy Stones',
  'Fruit Frenzy',
  'Narrow Plank',
  'Slippery Tins',
];

const ALL_STACK_PIECES: StackStormPieceId[] = [
  'redBrick',
  'oakBeam',
  'riverStone',
  'tinCan',
  'mustardMug',
  'slateBlock',
  'watermelon',
  'oakLBlock',
];

const FRIENDLY_START_PIECES: StackStormPieceId[] = ['oakBeam', 'redBrick', 'slateBlock'];

/**
 * Deterministic procedural generator producing 120 unique, achievable Stack Storm physics levels.
 */
export function getStackStormLevel(level: number): StackStormLevel {
  const safeLevel = Math.max(1, Math.min(MAX_PROCEDURAL_LEVELS, Math.floor(level || 1)));
  const seed = hashSeed('stackstorm', safeLevel, 77);
  const rng = createRng(seed);
  const chapter = getChapterForLevel(safeLevel);
  const { isBossLevel, difficultyTier } = computeSawtoothDifficulty(safeLevel);
  const activeTwist = resolveGameTwist('stackstorm', safeLevel, isBossLevel);

  const hasGusts = Boolean(activeTwist.params.monsoonGusts);
  const hasWetStone = Boolean(activeTwist.params.wetStone);
  const hasHeavyBrass = Boolean(activeTwist.params.heavyBrass);
  const hasNarrowBeam = Boolean(activeTwist.params.narrowBeam);

  let twist: StackStormTwist = 'Calm Courtyard';
  if (hasGusts) twist = 'Monsoon Gusts';
  else if (hasWetStone) twist = 'Slippery Tins';
  else if (hasHeavyBrass) twist = 'Heavy Stones';
  else if (hasNarrowBeam) twist = 'Narrow Plank';
  else if (safeLevel > 3) {
    twist = STACK_TWIST_ROTATION[Math.floor((safeLevel - 1) / 5) % STACK_TWIST_ROTATION.length];
  }

  // Sawtooth height target from 1.4m (Lv.1) up to 4.8m
  const targetHeightM = Math.min(
    4.8,
    Number((1.3 + Math.pow(difficultyTier, 0.85) * 3.5).toFixed(1))
  );

  // Comfortable piece budget above targetHeightM
  const baseLimit = Math.round(6 + difficultyTier * 12);
  const minRequiredPieces = Math.ceil(targetHeightM * 3.2) + 2;
  const pieceLimit = Math.min(18, Math.max(6, baseLimit, minRequiredPieces));

  const seesawStiffness = Math.max(0.38, Number((0.88 - difficultyTier * 0.46).toFixed(2)));
  const plankWidthRatio = hasNarrowBeam ? 0.82 : safeLevel <= 3 ? 1.06 : 1.0;

  const baseWind =
    safeLevel <= 3
      ? 0
      : Math.min(9, Math.max(2, Math.round(2 + difficultyTier * 6)));
  const windMaxKmh = hasGusts ? Math.min(10, Math.max(6, baseWind + 2)) : baseWind;
  const windCycleMs = hasGusts ? 4500 : Math.max(5200, 9200 - safeLevel * 28);
  const frictionScale = hasWetStone ? 0.62 : 1.0;
  const massScale = hasHeavyBrass ? 1.65 : 1.0;

  const buildWeightedPool = (): StackStormPieceId[] => {
    const unlocked: StackStormPieceId[] =
      safeLevel === 1
        ? ['oakBeam', 'redBrick', 'slateBlock', 'tinCan']
        : safeLevel <= 3
        ? ['oakBeam', 'redBrick', 'slateBlock', 'tinCan', 'mustardMug', 'riverStone']
        : ALL_STACK_PIECES;

    const pool: StackStormPieceId[] = [];
    for (const id of unlocked) {
      let weight = 3;
      if (hasHeavyBrass && (id === 'riverStone' || id === 'slateBlock' || id === 'redBrick')) {
        weight += 4;
      }
      if (hasWetStone && (id === 'tinCan' || id === 'mustardMug' || id === 'oakLBlock')) {
        weight += 4;
      }
      if (safeLevel <= 4 && (id === 'oakBeam' || id === 'redBrick' || id === 'slateBlock')) {
        weight += 2;
      }
      for (let w = 0; w < weight; w++) {
        pool.push(id);
      }
    }
    return pool;
  };

  const weightedPool = buildWeightedPool();
  const pieceSequence: StackStormPieceId[] = [];
  for (let i = 0; i < pieceLimit; i++) {
    if (i === 0 && safeLevel <= 6) {
      pieceSequence.push(FRIENDLY_START_PIECES[Math.floor(rng() * FRIENDLY_START_PIECES.length)]);
      continue;
    }
    let pick = weightedPool[Math.floor(rng() * weightedPool.length)];
    if (i >= 2 && pieceSequence[i - 1] === pick && pieceSequence[i - 2] === pick) {
      const alt = ALL_STACK_PIECES[(ALL_STACK_PIECES.indexOf(pick) + 1 + Math.floor(rng() * 4)) % ALL_STACK_PIECES.length];
      pick = alt;
    }
    pieceSequence.push(pick);
  }

  const botCount = safeLevel <= 2 ? 1 : 2;
  const botSkill = Math.min(0.95, Number((0.40 + difficultyTier * 0.54).toFixed(2)));
  const difficulty = Math.min(10, Math.max(1, Math.round(difficultyTier * 10)));
  const gemReward = 8 + Math.min(10, Math.floor((safeLevel - 1) / 8)) + (isBossLevel ? 2 : 0);

  return {
    level: safeLevel,
    seed,
    chapter: chapter.id,
    chapterTitle: chapter.title,
    difficulty,
    isBossLevel,
    difficultyTier,
    activeTwist,
    targetHeightM,
    pieceLimit,
    seesawStiffness,
    plankWidthRatio,
    windMaxKmh,
    windCycleMs,
    frictionScale,
    massScale,
    twist,
    pieceSequence,
    botCount,
    botSkill,
    gemReward,
  };
}

export const GLOW_GRID_W = 96;
export const GLOW_GRID_H = 128;

const GLOW_TWIST_ROTATION: GlowTrailsTwist[] = [
  'Lantern Courtyard',
  'Speed Surge',
  'Twin Pillars',
  'Hunter Swarm',
  'Golden Crown Zone',
  'Blitz Capture',
];

// Candidate pillar slots safely clear of the 5 spawn corners/zones
const PILLAR_SLOTS: GlowObstacleRect[] = [
  { x: 20, y: 48, w: 9, h: 17 },
  { x: 66, y: 36, w: 9, h: 17 },
  { x: 43, y: 56, w: 10, h: 14 },
  { x: 25, y: 78, w: 9, h: 15 },
  { x: 64, y: 76, w: 9, h: 15 },
];

const PAD_SLOTS: GlowSpeedPad[] = [
  { x: 48, y: 84, radiusCells: 4.8 },
  { x: 48, y: 34, radiusCells: 4.8 },
  { x: 30, y: 62, radiusCells: 4.4 },
  { x: 66, y: 62, radiusCells: 4.4 },
  { x: 18, y: 30, radiusCells: 4.2 },
  { x: 78, y: 94, radiusCells: 4.2 },
];

/**
 * Deterministic procedural generator producing 150+ unique Glow Trails courtyard levels.
 */
export function getGlowTrailsLevel(level: number): GlowTrailsLevel {
  const safeLevel = Math.max(1, Math.min(MAX_PROCEDURAL_LEVELS, Math.floor(level || 1)));
  const seed = hashSeed('glowtrails', safeLevel, 109);
  const rng = createRng(seed);
  const chapter = getChapterForLevel(safeLevel);
  const { isBossLevel, difficultyTier } = computeSawtoothDifficulty(safeLevel);
  const activeTwist = resolveGameTwist('glowtrails', safeLevel, isBossLevel);

  const hasVortexSurge = Boolean(activeTwist.params.vortexSurge);
  const hasHyperDash = Boolean(activeTwist.params.hyperDash);
  const hasSuddenCut = Boolean(activeTwist.params.suddenCut);
  const hasTwinRivals = Boolean(activeTwist.params.twinRivals);

  let twist: GlowTrailsTwist = 'Lantern Courtyard';
  if (hasVortexSurge) twist = 'Speed Surge';
  else if (hasHyperDash) twist = 'Blitz Capture';
  else if (hasTwinRivals) twist = 'Hunter Swarm';
  else if (safeLevel > 3) {
    twist = GLOW_TWIST_ROTATION[Math.floor((safeLevel - 1) / 5) % GLOW_TWIST_ROTATION.length];
  }

  const targetPercent = Math.min(
    74,
    Math.round(32 + Math.pow(difficultyTier, 0.84) * 40)
  );

  const baseDuration = Math.round(72 + difficultyTier * 30);
  const durationSec = hasHyperDash ? Math.max(62, baseDuration - 10) : baseDuration;

  const baseBots = safeLevel <= 4 ? 2 : 3;
  const botCount = Math.min(4, baseBots + (hasTwinRivals ? 1 : 0));

  const botAggression = Math.min(
    0.92,
    Number((0.26 + difficultyTier * 0.56 + (hasTwinRivals ? 0.06 : 0)).toFixed(2))
  );

  const desiredObstacles =
    safeLevel === 1
      ? 1
      : Math.min(5, Math.max(1, Math.round(1 + difficultyTier * 3.8)));

  const shuffledPillars = [...PILLAR_SLOTS];
  for (let i = shuffledPillars.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledPillars[i], shuffledPillars[j]] = [shuffledPillars[j], shuffledPillars[i]];
  }
  const obstacles =
    safeLevel <= 2 && rng() > 0.65
      ? []
      : shuffledPillars.slice(0, desiredObstacles).map((p) => ({
          x: p.x + Math.round((rng() - 0.5) * 3),
          y: p.y + Math.round((rng() - 0.5) * 3),
          w: p.w,
          h: p.h,
        }));

  const basePads = Math.min(3, Math.max(1, 1 + Math.floor(safeLevel / 18)));
  const desiredPads = hasVortexSurge ? Math.min(PAD_SLOTS.length, basePads + 2) : basePads;
  const validPads = PAD_SLOTS.filter((pad) =>
    obstacles.every(
      (obs) =>
        pad.x < obs.x - 4 ||
        pad.x > obs.x + obs.w + 4 ||
        pad.y < obs.y - 4 ||
        pad.y > obs.y + obs.h + 4
    )
  );
  const speedPads = (validPads.length > 0 ? validPads : [PAD_SLOTS[0]]).slice(0, desiredPads);

  const dashCooldownSec = hasHyperDash ? 2.1 : 4.2;
  const livesCount = hasSuddenCut ? 1 : 3;
  const bonusGemsOnClear = hasSuddenCut ? 4 : 0;

  const difficulty = Math.min(10, Math.max(1, Math.round(difficultyTier * 10)));
  const gemReward = 8 + Math.min(10, Math.floor((safeLevel - 1) / 8)) + (isBossLevel ? 2 : 0);

  return {
    level: safeLevel,
    seed,
    chapter: chapter.id,
    chapterTitle: chapter.title,
    difficulty,
    isBossLevel,
    difficultyTier,
    activeTwist,
    targetPercent,
    durationSec,
    botCount,
    botAggression,
    dashCooldownSec,
    livesCount,
    bonusGemsOnClear,
    obstacles,
    speedPads,
    twist,
    gemReward,
  };
}

export function getMonsoonLaneLevel(level: number): MonsoonLaneLevel {
  const { isBossLevel, difficultyTier } = computeSawtoothDifficulty(level);
  const activeTwist = resolveGameTwist('monsoonlane', level, isBossLevel);
  return buildMonsoonLaneLevel(level, WORLD_CHAPTERS, {
    isBossLevel,
    difficultyTier,
    activeTwist,
  });
}

export function getMarbleRushLevel(level: number): MarbleRushLevel {
  const { isBossLevel, difficultyTier } = computeSawtoothDifficulty(level);
  const activeTwist = resolveGameTwist('marblerush', level, isBossLevel);
  return buildMarbleRushLevel(level, WORLD_CHAPTERS, {
    isBossLevel,
    difficultyTier,
    activeTwist,
  });
}

export interface GameWorldBiome {
  gameId: GameId;
  shortLabel: string;
  subtitle: string;
  accentColor: string;
  pathStroke: string;
  skyGradient: string;
  orbTint: string;
  cardImage: string;
  mapImage: string;
  phaseBadge?: string;
  regions: ReadonlyArray<{
    id: number;
    title: string;
    subtitle: string;
    startLevel: number;
    endLevel: number;
    accent: string;
  }>;
}

export const GAME_WORLD_BIOMES: Record<GameId, GameWorldBiome> = {
  bingo25: {
    gameId: 'bingo25',
    shortLabel: 'Bingo 25',
    subtitle: 'GOLDEN PAVILION',
    accentColor: '#FFC933',
    pathStroke: '#F5C451',
    skyGradient: 'linear-gradient(180deg, rgba(24,14,6,0.42) 0%, rgba(16,10,5,0.18) 52%, rgba(12,8,4,0.62) 100%)',
    orbTint: 'rgba(250, 204, 21, 0.24)',
    cardImage: '/art/card-bingo.jpg',
    mapImage: '/assets/maps/map-bingo25.webp',
    regions: [
      { id: 1, title: 'MOSAIC PLAZA', subtitle: 'Sunlit Sandstone Tiles', startLevel: 1, endLevel: 30, accent: '#FBBF24' },
      { id: 2, title: 'CRIMSON CANOPIES', subtitle: 'Silk Pavilion Court', startLevel: 31, endLevel: 60, accent: '#FB7185' },
      { id: 3, title: 'BRASS BRAZIERS', subtitle: 'Golden Hour Terrace', startLevel: 61, endLevel: 90, accent: '#F59E0B' },
      { id: 4, title: 'PALACE DOME APEX', subtitle: 'Grand Sanctuary', startLevel: 91, endLevel: 120, accent: '#FDE68A' },
    ],
  },
  stackstorm: {
    gameId: 'stackstorm',
    shortLabel: 'Stack Storm',
    subtitle: 'SKYSTONE PEAKS',
    accentColor: '#F59E0B',
    pathStroke: '#EAB308',
    skyGradient: 'linear-gradient(180deg, rgba(22,16,10,0.4) 0%, rgba(14,18,28,0.18) 46%, rgba(10,14,22,0.62) 100%)',
    orbTint: 'rgba(245, 158, 11, 0.22)',
    cardImage: '/art/card-stack.jpg',
    mapImage: '/assets/maps/map-stackstorm.webp',
    regions: [
      { id: 1, title: 'CAIRN TERRACES', subtitle: 'Warm Sandstone Ledges', startLevel: 1, endLevel: 30, accent: '#4ADE80' },
      { id: 2, title: 'ROPE BRIDGES', subtitle: 'Misty Mountain Span', startLevel: 31, endLevel: 60, accent: '#FBBF24' },
      { id: 3, title: 'PENNANT GORGE', subtitle: 'High Crosswinds', startLevel: 61, endLevel: 90, accent: '#FB923C' },
      { id: 4, title: 'CLOUD SUMMIT PEAK', subtitle: 'Himalayan Zenith', startLevel: 91, endLevel: 120, accent: '#38BDF8' },
    ],
  },
  glowtrails: {
    gameId: 'glowtrails',
    shortLabel: 'Glow Trails',
    subtitle: 'TWILIGHT SANCTUM',
    accentColor: '#34D399',
    pathStroke: '#D4A84B',
    skyGradient: 'linear-gradient(180deg, rgba(8,14,24,0.48) 0%, rgba(10,18,32,0.2) 50%, rgba(6,10,18,0.68) 100%)',
    orbTint: 'rgba(52, 211, 153, 0.22)',
    cardImage: '/art/card-glow.jpg',
    mapImage: '/assets/maps/map-glowtrails.webp',
    regions: [
      { id: 1, title: 'RAIN FLAGSTONES', subtitle: 'Moonlit Inner Gate', startLevel: 1, endLevel: 30, accent: '#34D399' },
      { id: 2, title: 'LOTUS CANDLE PONDS', subtitle: 'Tranquil Water Court', startLevel: 31, endLevel: 60, accent: '#2DD4BF' },
      { id: 3, title: 'RUNE PILLARS', subtitle: 'Emerald Carved Columns', startLevel: 61, endLevel: 90, accent: '#FBBF24' },
      { id: 4, title: 'SANCTUM THRONE', subtitle: 'Midnight Shrine', startLevel: 91, endLevel: 120, accent: '#C084FC' },
    ],
  },
  monsoonlane: {
    gameId: 'monsoonlane',
    shortLabel: 'Monsoon Lane',
    subtitle: 'COURTYARD CANYON',
    accentColor: '#38BDF8',
    pathStroke: '#E5B95C',
    skyGradient: 'linear-gradient(180deg, rgba(14,22,28,0.38) 0%, rgba(12,24,22,0.16) 52%, rgba(8,14,20,0.6) 100%)',
    orbTint: 'rgba(56, 189, 248, 0.24)',
    cardImage: '/art/card-monsoon.jpg',
    mapImage: '/assets/maps/map-monsoonlane.webp',
    regions: [
      { id: 1, title: 'RAIN PUDDLES', subtitle: 'Paper Boat Courtyard', startLevel: 1, endLevel: 30, accent: '#38BDF8' },
      { id: 2, title: 'MANGO ARCHWAYS', subtitle: 'Terracotta Balconies', startLevel: 31, endLevel: 60, accent: '#2DD4BF' },
      { id: 3, title: 'BOUGAINVILLEA STEPS', subtitle: 'Seesaw Vaults & Gusts', startLevel: 61, endLevel: 90, accent: '#34D399' },
      { id: 4, title: 'SUNLIT ROOFTOPS', subtitle: 'Summit Sanctuary', startLevel: 91, endLevel: 120, accent: '#FBBF24' },
    ],
  },
  marblerush: {
    gameId: 'marblerush',
    shortLabel: 'Marble Rush',
    subtitle: 'MARBLE GARDEN',
    accentColor: '#EF4444',
    pathStroke: '#E7BC64',
    skyGradient: 'linear-gradient(180deg, rgba(16,18,14,0.36) 0%, rgba(18,22,16,0.16) 50%, rgba(10,14,18,0.6) 100%)',
    orbTint: 'rgba(251, 146, 60, 0.22)',
    cardImage: '/art/card-marble.jpg',
    mapImage: '/assets/maps/map-marblerush.webp',
    regions: [
      { id: 1, title: 'MARIGOLD STEPS', subtitle: 'Teakwood Curves', startLevel: 1, endLevel: 30, accent: '#FB923C' },
      { id: 2, title: 'LOTUS CASCADE', subtitle: 'Emerald Water Gardens', startLevel: 31, endLevel: 60, accent: '#2DD4BF' },
      { id: 3, title: 'AQUEDUCT BRIDGES', subtitle: 'Vortex Rapid Runs', startLevel: 61, endLevel: 90, accent: '#FBBF24' },
      { id: 4, title: 'GARDEN TEMPLE CUP', subtitle: 'Sandstone Summit', startLevel: 91, endLevel: 120, accent: '#F87171' },
    ],
  },
};
