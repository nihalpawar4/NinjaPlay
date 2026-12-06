import {
  LevelTwistSpec,
  MonsoonBoatSpec,
  MonsoonCoinSpec,
  MonsoonKiteSpec,
  MonsoonLaneLevel,
  MonsoonLaneTwist,
  MonsoonPlatformKind,
  MonsoonPlatformSpec,
  MonsoonPuddleSpec,
  MonsoonSeesawSpec,
} from '../../types/game';

/**
 * Shared physics bounds (must align identically with MonsoonPhysicsEngine).
 * Single jump height ~99px, Double-jump total climb ~183px, horizontal gap reach ~280px.
 */
export const MONSOON_MAX_SAFE_STEP_DY = 114; // <= 0.78 * 183 (~142px), comfortable step climb
export const MONSOON_MAX_SAFE_EDGE_GAP = 145; // <= 0.80 * single+double reach (~225px)

const MONSOON_TWISTS: MonsoonLaneTwist[] = [
  'Sunlit Steps',
  'Paper Boat Crossing',
  'Seesaw Vault',
  'Monsoon Breeze',
  'Golden Coin Rush',
  'Rooftop Relay',
];

const KITE_COLORS: Array<MonsoonKiteSpec['colorVariant']> = [
  'gold_rose',
  'emerald_gold',
  'violet_sun',
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashMonsoonSeed(level: number): number {
  let h = (level * 2654435761 + 0x9e3779b9) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function edgeDistanceX(ax: number, aw: number, bx: number, bw: number): number {
  const aRight = ax + aw;
  const bRight = bx + bw;
  if (aRight < bx) return bx - aRight;
  if (bRight < ax) return ax - bRight;
  return 0;
}

/**
 * Deterministically builds 100+ solvable, ascending & winding Monsoon Lane courses.
 */
export function buildMonsoonLaneLevel(
  level: number,
  chapters: ReadonlyArray<{ id: number; title: string; startLevel: number; endLevel: number }>,
  meta?: {
    isBossLevel: boolean;
    difficultyTier: number;
    activeTwist: LevelTwistSpec;
  }
): MonsoonLaneLevel {
  const safeLevel = Math.max(1, Math.min(150, Math.floor(level)));
  const seed = hashMonsoonSeed(safeLevel);
  const rng = mulberry32(seed);

  const chapter =
    chapters.find((c) => safeLevel >= c.startLevel && safeLevel <= c.endLevel) ?? chapters[0];

  const isBossLevel = meta?.isBossLevel ?? safeLevel % 5 === 0;
  const difficultyTier =
    meta?.difficultyTier ?? Number(Math.min(0.95, 0.15 + ((safeLevel - 1) / 99) * 0.8).toFixed(3));
  const activeTwist: LevelTwistSpec = meta?.activeTwist ?? {
    id: 'classic',
    title: 'CLASSIC',
    badgeText: 'CLASSIC INTRO',
    description: 'Clean foundational steps across sunlit stone terraces.',
    params: {},
  };

  const hasCrumbling = Boolean(activeTwist.params.crumblingTiles);
  const hasCrosswind = Boolean(activeTwist.params.crosswind);
  const hasSeesawVaults = Boolean(activeTwist.params.seesawVaults);
  const hasMultiKite = Boolean(activeTwist.params.multiKite);

  let twist: MonsoonLaneTwist = MONSOON_TWISTS[Math.floor((safeLevel - 1) / 5) % MONSOON_TWISTS.length];
  if (hasCrosswind) twist = 'Monsoon Breeze';
  else if (hasSeesawVaults) twist = 'Seesaw Vault';
  else if (hasCrumbling) twist = 'Paper Boat Crossing';
  else if (hasMultiKite) twist = 'Rooftop Relay';

  const difficulty = Math.min(10, Math.max(1, Math.round(difficultyTier * 10)));

  // Course dimensions grow gracefully with level tier
  const courseWidth = safeLevel <= 4 ? 540 : safeLevel <= 15 ? 640 : 720;
  const groundY = 1480 + Math.min(680, safeLevel * 20);
  const totalMainSteps = Math.min(36, 12 + Math.round(difficultyTier * 20));

  const platforms: MonsoonPlatformSpec[] = [];
  const seesaws: MonsoonSeesawSpec[] = [];
  const puddles: MonsoonPuddleSpec[] = [];
  const boats: MonsoonBoatSpec[] = [];
  const coins: MonsoonCoinSpec[] = [];
  const kites: MonsoonKiteSpec[] = [];

  // Optional base puddle crossing on Lv.5+ or decorative dry courtyard base on Lv.1-4
  const spawnX = 88;
  const spawnY = groundY;

  if (safeLevel >= 5) {
    // Wide cobblestone left spawn plaza -> shimmering flooded puddle with Paper Boat -> right landing bank
    const leftBankW = Math.round(courseWidth * 0.34);
    const puddleLeft = leftBankW;
    const puddleW = clamp(150 + Math.floor(rng() * 55), 140, Math.round(courseWidth * 0.34));
    const puddleRight = puddleLeft + puddleW;
    const rightBankW = courseWidth - puddleRight;

    platforms.push({
      id: 'base-left',
      x: 0,
      y: groundY,
      w: leftBankW,
      h: 96,
      kind: 'stone',
    });
    platforms.push({
      id: 'base-right',
      x: puddleRight,
      y: groundY,
      w: rightBankW,
      h: 96,
      kind: 'stone',
    });
    puddles.push({
      id: 'puddle-base',
      left: puddleLeft,
      right: puddleRight,
      surfaceY: groundY + 12,
    });
    boats.push({
      id: 'boat-base',
      puddleLeft: puddleLeft + 18,
      puddleRight: puddleRight - 18,
      y: groundY + 2,
      w: 76,
      startX: puddleLeft + puddleW * 0.5,
      speed: 68 + Math.min(54, safeLevel * 1.4),
    });

    // Guiding paw coins arcing gently over the first puddle boat
    for (let c = 0; c < 3; c++) {
      coins.push({
        id: `coin-base-${c}`,
        x: puddleLeft + (puddleW * (c + 1)) / 4,
        y: groundY - 46 - (c === 1 ? 18 : 0),
        value: 1,
      });
    }
  } else {
    // Lv. 1-4 starts on a continuous safe sunlit wet stone courtyard deck
    platforms.push({
      id: 'base-plaza',
      x: 0,
      y: groundY,
      w: courseWidth,
      h: 96,
      kind: 'stone',
    });
    // Shallow decorative boat puddle visually gleaming near center right (non-lethal safety deck beneath)
    const pLeft = Math.round(courseWidth * 0.48);
    const pRight = Math.round(courseWidth * 0.84);
    boats.push({
      id: 'boat-showcase',
      puddleLeft: pLeft + 14,
      puddleRight: pRight - 14,
      y: groundY - 4,
      w: 72,
      startX: (pLeft + pRight) * 0.5,
      speed: 44,
    });
  }

  // Starting anchor platform reference for ascending chain
  let prevPlat: MonsoonPlatformSpec =
    safeLevel >= 5
      ? platforms[platforms.length - 1]
      : {
          id: 'virtual-start-anchor',
          x: Math.round(courseWidth * 0.14),
          y: groundY,
          w: 140,
          h: 26,
          kind: 'stone',
        };

  let curY = groundY;
  let sweepDir: 1 | -1 = safeLevel >= 5 ? -1 : 1;
  let platSeq = 0;

  const baseKites =
    safeLevel <= 9
      ? 1
      : safeLevel <= 24
      ? 2
      : safeLevel <= 54
      ? 3
      : safeLevel <= 84
      ? 4
      : Math.min(6, 5 + Math.floor((safeLevel - 85) / 20));
  const targetKiteCount = hasMultiKite
    ? Math.max(2, Math.min(3, Math.max(2, baseKites)))
    : baseKites;

  const midKiteStepIndices = new Set<number>();
  if (targetKiteCount > 1) {
    const intermediateCount = targetKiteCount - 1;
    for (let k = 1; k <= intermediateCount; k++) {
      const idx = clamp(
        Math.round((k / (intermediateCount + 1)) * (totalMainSteps - 2)),
        2,
        totalMainSteps - 2
      );
      midKiteStepIndices.add(idx);
    }
  }

  const addCoinArc = (from: MonsoonPlatformSpec, to: MonsoonPlatformSpec, prefix: string) => {
    const sx = from.x + from.w * 0.5;
    const sy = from.y - 24;
    const ex = to.x + to.w * 0.5;
    const ey = to.y - 24;
    const arcCount = safeLevel >= 10 && rng() > 0.45 ? 3 : 2;
    for (let i = 1; i <= arcCount; i++) {
      const t = i / (arcCount + 1);
      const lift = Math.sin(t * Math.PI) * 34;
      coins.push({
        id: `${prefix}-${i}`,
        x: sx + (ex - sx) * t,
        y: sy + (ey - sy) * t - lift,
        value: twist === 'Golden Coin Rush' ? 2 : 1,
      });
    }
  };

  for (let s = 0; s < totalMainSteps; s++) {
    const isLast = s === totalMainSteps - 1;

    // 1. Choose vertical step climb strictly within verified jump envelope [52..106] px
    const dy = isLast ? 86 : Math.round(58 + rng() * 46);
    curY = curY - dy;

    // 2. Choose platform width and kind smoothly across stone / terracotta / crumble
    const wBase = isLast ? 176 : clamp(Math.round(132 - Math.min(28, safeLevel * 0.3) + (rng() - 0.5) * 30), 96, 168);
    let kind: MonsoonPlatformKind = isLast
      ? 'summit'
      : rng() < 0.36
      ? 'terracotta'
      : 'stone';

    if (
      !isLast &&
      ((hasCrumbling && s >= 1 && s % 2 === 1) ||
        (safeLevel >= 10 && s > 2 && s % 5 === 3 && rng() < 0.65))
    ) {
      kind = 'crumble';
    }

    // 3. Pick horizontal coordinate winding cleanly left-right within course bounds & edge gap <= MONSOON_MAX_SAFE_EDGE_GAP
    const prevCenter = prevPlat.x + prevPlat.w * 0.5;
    let shiftMag = 85 + rng() * 95;
    if (s > 0 && s % 3 === 0 && rng() < 0.5) {
      // Gently steer toward opposite wall for courtyard zig-zag feel
      sweepDir = sweepDir === 1 ? -1 : 1;
    }

    let candidateX = prevCenter + sweepDir * shiftMag - wBase * 0.5;
    if (candidateX < 22) {
      sweepDir = 1;
      candidateX = prevCenter + shiftMag * 0.85 - wBase * 0.5;
    } else if (candidateX + wBase > courseWidth - 22) {
      sweepDir = -1;
      candidateX = prevCenter - shiftMag * 0.85 - wBase * 0.5;
    }

    candidateX = clamp(Math.round(candidateX), 20, courseWidth - wBase - 20);

    // Enforce safe horizontal edge gap <= MONSOON_MAX_SAFE_EDGE_GAP
    let gap = edgeDistanceX(prevPlat.x, prevPlat.w, candidateX, wBase);
    if (gap > MONSOON_MAX_SAFE_EDGE_GAP) {
      if (candidateX > prevPlat.x) {
        candidateX = prevPlat.x + prevPlat.w + MONSOON_MAX_SAFE_EDGE_GAP - 8;
      } else {
        candidateX = prevPlat.x - wBase - (MONSOON_MAX_SAFE_EDGE_GAP - 8);
      }
      candidateX = clamp(Math.round(candidateX), 20, courseWidth - wBase - 20);
    }

    const plat: MonsoonPlatformSpec = {
      id: `step-${platSeq++}`,
      x: candidateX,
      y: curY,
      w: wBase,
      h: kind === 'summit' ? 32 : 24,
      kind,
    };
    platforms.push(plat);
    addCoinArc(prevPlat, plat, `arc-${s}`);

    // 4. Elevated Wet Terrace Crossing with Floating Paper Boat (Lv.5+ every 7th step)
    if (!isLast && safeLevel >= 5 && s >= 3 && s % 7 === 4 && platforms.length < 44) {
      const bankW = 112;
      const onLeft = plat.x < courseWidth * 0.45;
      const boatGap = 152;
      const destX = clamp(
        onLeft ? plat.x + plat.w + boatGap : plat.x - bankW - boatGap,
        22,
        courseWidth - bankW - 22
      );
      const actualGap = edgeDistanceX(plat.x, plat.w, destX, bankW);
      if (actualGap >= 115) {
        const pLeft = onLeft ? plat.x + plat.w : destX + bankW;
        const pRight = onLeft ? destX : plat.x;
        const destPlat: MonsoonPlatformSpec = {
          id: `terrace-bank-${s}`,
          x: destX,
          y: curY,
          w: bankW,
          h: 24,
          kind: 'terracotta',
        };
        platforms.push(destPlat);
        // Flooded basin platform + puddle boat spanning across
        platforms.push({
          id: `terrace-bed-${s}`,
          x: pLeft,
          y: curY + 26,
          w: pRight - pLeft,
          h: 18,
          kind: 'stone',
        });
        puddles.push({
          id: `puddle-terrace-${s}`,
          left: pLeft + 4,
          right: pRight - 4,
          surfaceY: curY + 14,
        });
        boats.push({
          id: `boat-terrace-${s}`,
          puddleLeft: pLeft + 16,
          puddleRight: pRight - 16,
          y: curY + 4,
          w: 70,
          startX: (pLeft + pRight) * 0.5,
          speed: 58 + Math.min(50, safeLevel * 1.2),
        });
        coins.push({
          id: `coin-boat-t-${s}`,
          x: (pLeft + pRight) * 0.5,
          y: curY - 38,
          value: 2,
        });
      }
    }

    // 5. Interactive Wooden Seesaw Catapult + High Bonus Balcony (Lv.5+ or seesaw_vaults)
    if (
      !isLast &&
      ((hasSeesawVaults && s >= 1 && s % 3 === 1) ||
        (safeLevel >= 5 && (s === 2 || (s > 3 && s % 6 === 0))))
    ) {
      // Place seesaw cleanly centered on a wide stone/summit base terrace beside the main step
      const seesawPlatW = 148;
      const placeRight = plat.x + plat.w * 0.5 < courseWidth * 0.5;
      const sx = clamp(
        placeRight ? plat.x + plat.w + 34 : plat.x - seesawPlatW - 34,
        24,
        courseWidth - seesawPlatW - 24
      );
      const seesawBaseGap = edgeDistanceX(plat.x, plat.w, sx, seesawPlatW);
      if (seesawBaseGap <= MONSOON_MAX_SAFE_EDGE_GAP) {
        const seesawY = curY + 24;
        const basePlat: MonsoonPlatformSpec = {
          id: `seesaw-pad-${s}`,
          x: sx,
          y: seesawY,
          w: seesawPlatW,
          h: 24,
          kind: 'stone',
        };
        platforms.push(basePlat);
        const scx = sx + seesawPlatW * 0.5;
        seesaws.push({
          id: `seesaw-${s}`,
          cx: scx,
          cy: seesawY - 12,
          width: 112,
        });

        // High bonus terracotta roof balcony reachable directly via seesaw catapult launch!
        const balconyW = 114;
        const bx = clamp(Math.round(scx - balconyW * 0.5), 24, courseWidth - balconyW - 24);
        const by = seesawY - 165;
        platforms.push({
          id: `balcony-${s}`,
          x: bx,
          y: by,
          w: balconyW,
          h: 22,
          kind: 'terracotta',
        });
        for (let b = 0; b < 3; b++) {
          coins.push({
            id: `coin-seesaw-vault-${s}-${b}`,
            x: scx + (b - 1) * 26,
            y: seesawY - 76 - b * 24,
            value: 2,
          });
        }
        // Extra side kite if scheduled for this tier or bonus vault reward
        if (midKiteStepIndices.has(s)) {
          kites.push({
            id: `kite-${kites.length}`,
            x: bx + balconyW * 0.5,
            y: by - 46,
            colorVariant: KITE_COLORS[kites.length % KITE_COLORS.length],
          });
          midKiteStepIndices.delete(s);
        }
      }
    }

    // Place intermediate mission kites cleanly on reachable ledges if not already placed on seesaw balcony
    if (!isLast && midKiteStepIndices.has(s)) {
      const sideBranchX = clamp(
        plat.x < courseWidth * 0.5 ? plat.x + plat.w + 62 : plat.x - 156,
        24,
        courseWidth - 118
      );
      const kitePlat: MonsoonPlatformSpec = {
        id: `kite-ledge-${s}`,
        x: sideBranchX,
        y: curY - 26,
        w: 96,
        h: 22,
        kind: 'terracotta',
      };
      platforms.push(kitePlat);
      kites.push({
        id: `kite-${kites.length}`,
        x: kitePlat.x + kitePlat.w * 0.5,
        y: kitePlat.y - 44,
        colorVariant: KITE_COLORS[kites.length % KITE_COLORS.length],
      });
    }

    // Final Summit Kite on last ornate platform
    if (isLast) {
      kites.push({
        id: `kite-summit`,
        x: plat.x + plat.w * 0.5,
        y: plat.y - 52,
        colorVariant: KITE_COLORS[kites.length % KITE_COLORS.length],
      });
      // Celebratory crown coin pair flanking the summit kite
      coins.push(
        { id: 'coin-summit-l', x: plat.x + 28, y: plat.y - 28, value: 2 },
        { id: 'coin-summit-r', x: plat.x + plat.w - 28, y: plat.y - 28, value: 2 }
      );
    }

    prevPlat = plat;
  }

  const courseTopY = Math.min(...platforms.map((p) => p.y)) - 220;
  const timeLimitSec = Math.min(95, Math.max(55, 52 + Math.floor(totalMainSteps * 1.15) + kites.length * 4));
  const windGustStrength = hasCrosswind
    ? Math.min(96, Math.max(52, Math.round(46 + difficultyTier * 48)))
    : safeLevel >= 10
    ? Math.min(90, Math.round(24 + difficultyTier * 54))
    : 0;
  const crumbleDelaySec = Number(activeTwist.params.crumbleDelaySec ?? 1.4);
  const crumbleRespawnSec = Number(activeTwist.params.crumbleRespawnSec ?? 3.0);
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
    twist,
    timeLimitSec,
    windGustStrength,
    crumbleDelaySec,
    crumbleRespawnSec,
    courseWidth,
    courseTopY,
    groundY,
    spawnX,
    spawnY,
    platforms,
    seesaws,
    puddles,
    boats,
    coins,
    kites,
    gemReward,
  };
}
