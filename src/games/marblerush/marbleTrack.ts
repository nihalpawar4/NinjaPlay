import {
  LevelTwistSpec,
  MarbleControlPoint,
  MarbleGemSpec,
  MarbleObstacleSpec,
  MarbleRushLevel,
  MarbleRushTwist,
  MarbleShortcutSpec,
  MarbleVortexSpec,
} from '../../types/game';

const MARBLE_TWISTS: MarbleRushTwist[] = [
  'Marigold Aqueduct',
  'Water Vortex Express',
  'Bamboo Shortcuts',
  'Steep Plunge',
  'Temple Slalom',
  'Grand Garden Cup',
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

function hashMarbleSeed(level: number): number {
  let h = (level * 2246822519 + 0x85ebca6b) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

export interface TrackFrame {
  s: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  rx: number;
  ry: number;
  rz: number;
  ux: number;
  uy: number;
  uz: number;
  bankingRad: number;
  curvature: number;
  unguarded: boolean;
}

export interface ShortcutGeometry {
  spec: MarbleShortcutSpec;
  startS: number;
  endS: number;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  chordLengthM: number;
}

export function buildMarbleRushLevel(
  level: number,
  chapters: ReadonlyArray<{ id: number; title: string; startLevel: number; endLevel: number }>,
  meta?: {
    isBossLevel: boolean;
    difficultyTier: number;
    activeTwist: LevelTwistSpec;
  }
): MarbleRushLevel {
  const safeLevel = Math.max(1, Math.min(150, Math.floor(level)));
  const seed = hashMarbleSeed(safeLevel);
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
    description: 'Learn curved teakwood rails cleanly.',
    params: {},
  };

  const hasOpenRails = Boolean(activeTwist.params.openRails);
  const hasVortexExpress = Boolean(activeTwist.params.vortexExpress);
  const hasBambooShortcuts = Boolean(activeTwist.params.bambooShortcuts);
  const hasBollardSlalom = Boolean(activeTwist.params.bollardSlalom);

  let twist: MarbleRushTwist = MARBLE_TWISTS[Math.floor((safeLevel - 1) / 5) % MARBLE_TWISTS.length];
  if (hasVortexExpress) twist = 'Water Vortex Express';
  else if (hasBambooShortcuts) twist = 'Bamboo Shortcuts';
  else if (hasBollardSlalom) twist = 'Temple Slalom';
  else if (hasOpenRails) twist = 'Grand Garden Cup';

  const difficulty = Math.min(10, Math.max(1, Math.round(difficultyTier * 10)));

  const laps = safeLevel <= 9 ? 2 : 3;
  const trackLengthM = Math.min(980, 415 + Math.round(difficultyTier * 480));
  const trackWidthM = safeLevel <= 15 ? 7.8 : safeLevel <= 60 ? 7.3 : 6.9;

  const curveIntensity = Number(Math.min(0.36, 0.14 + difficultyTier * 0.21).toFixed(3));
  const elevationRange = Number(Math.min(19, 4.5 + difficultyTier * 13.5).toFixed(2));
  const baseVortexes = Math.min(7, 3 + Math.floor((safeLevel - 1) / 18));
  const boostFunnelCount = Math.min(9, baseVortexes + (hasVortexExpress ? 2 : 0));
  const baseShortcuts = safeLevel <= 3 ? 0 : Math.min(3, 1 + Math.floor((safeLevel - 4) / 22));
  const shortcutBridgeCount = hasBambooShortcuts
    ? Math.min(4, Math.max(2, baseShortcuts + 1))
    : baseShortcuts;
  const baseUnguarded =
    safeLevel <= 3 ? 0 : Math.min(0.32, 0.07 + difficultyTier * 0.25);
  const unguardedRatio = hasOpenRails
    ? Number(Math.min(0.48, Math.max(0.24, baseUnguarded + 0.18)).toFixed(3))
    : Number(baseUnguarded.toFixed(3));
  const baseObstacles = safeLevel <= 3 ? 0 : Math.min(10, 2 + Math.floor(difficultyTier * 8));
  const obstacleCount = hasBollardSlalom
    ? Math.max(4, Math.min(12, baseObstacles + 2))
    : baseObstacles;
  const bollardSlalomAmp = hasBollardSlalom ? 0.44 : 0;
  const aiSkill = Number(Math.min(0.95, 0.48 + difficultyTier * 0.46).toFixed(3));

  // Generate C-infinity closed harmonic loop in cylindrical coords (guarantees zero self-intersection)
  const p1 = rng() * Math.PI * 2;
  const p2 = rng() * Math.PI * 2;
  const p3 = rng() * Math.PI * 2;
  const e1 = rng() * Math.PI * 2;
  const e2 = rng() * Math.PI * 2;

  const amp1 = curveIntensity * 0.56;
  const amp2 = curveIntensity * 0.28;
  const amp3 = curveIntensity * 0.16;

  const rawPointsCount = 180;
  const rawPts: Array<{ x: number; y: number; z: number; curvatureHint: number }> = [];
  const baseRadius = trackLengthM / (2 * Math.PI);

  for (let i = 0; i < rawPointsCount; i++) {
    const theta = (i / rawPointsCount) * Math.PI * 2;
    const radialMod =
      1 +
      amp1 * Math.cos(2 * theta + p1) +
      amp2 * Math.cos(3 * theta + p2) +
      amp3 * Math.sin(4 * theta + p3);
    const r = baseRadius * radialMod;
    const dr =
      baseRadius *
      (-2 * amp1 * Math.sin(2 * theta + p1) -
        3 * amp2 * Math.sin(3 * theta + p2) +
        4 * amp3 * Math.cos(4 * theta + p3));
    const y =
      12 +
      elevationRange *
        (0.65 * Math.sin(2 * theta + e1) + 0.35 * Math.sin(3 * theta + e2));
    rawPts.push({
      x: Math.cos(theta) * r,
      y,
      z: Math.sin(theta) * r,
      curvatureHint: dr / Math.max(1, r),
    });
  }

  // Compute exact raw perimeter so arc-length equals exact requested trackLengthM
  let rawPerimeter = 0;
  for (let i = 0; i < rawPointsCount; i++) {
    const a = rawPts[i];
    const b = rawPts[(i + 1) % rawPointsCount];
    rawPerimeter += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  const scale = trackLengthM / Math.max(1, rawPerimeter);

  // Resample into 120 clean control points
  const controlCount = 120;
  const controlPoints: MarbleControlPoint[] = [];
  for (let i = 0; i < controlCount; i++) {
    const idx = Math.floor((i / controlCount) * rawPointsCount) % rawPointsCount;
    const p = rawPts[idx];
    const sNorm = i / controlCount;

    // Keep start/finish straight guarded cleanly (first & last 10%)
    let unguarded = false;
    if (unguardedRatio > 0 && sNorm > 0.12 && sNorm < 0.88) {
      const segPhase = Math.sin(sNorm * Math.PI * 6 + p2);
      unguarded = segPhase > 1 - unguardedRatio * 2.1;
    }

    const bankingRad = Math.max(-0.22, Math.min(0.22, -p.curvatureHint * 0.42));
    controlPoints.push({
      x: Number((p.x * scale).toFixed(3)),
      y: Number((p.y * scale + (twist === 'Steep Plunge' ? Math.sin(sNorm * Math.PI * 4) * 3.5 : 0)).toFixed(3)),
      z: Number((p.z * scale).toFixed(3)),
      bankingRad: Number(bankingRad.toFixed(3)),
      unguarded,
    });
  }

  // Place Glowing Turquoise Water Boost Vortexes along track
  const vortexes: MarbleVortexSpec[] = [];
  for (let v = 0; v < boostFunnelCount; v++) {
    const sNorm = Number(((0.1 + (v / boostFunnelCount) * 0.82) % 0.94).toFixed(4));
    const dCenter = Number(((rng() - 0.5) * 0.95).toFixed(2));
    vortexes.push({
      id: `vx-${v}`,
      sNorm,
      dCenter,
      radiusNorm: 0.34,
    });
  }

  // Place Narrow Slatted Bamboo Shortcut Bridges across bends (Lv.4+)
  const shortcuts: MarbleShortcutSpec[] = [];
  for (let b = 0; b < shortcutBridgeCount; b++) {
    const startSNorm = Number((0.18 + b * (0.62 / Math.max(1, shortcutBridgeCount))).toFixed(4));
    const endSNorm = Number(Math.min(0.92, startSNorm + 0.068).toFixed(4));
    shortcuts.push({
      id: `sc-${b}`,
      startSNorm,
      endSNorm,
      side: b % 2 === 0 ? -1 : 1,
    });
  }

  // Place Floating Emerald Track Gems in sweeping racing-line triplets
  const gems: MarbleGemSpec[] = [];
  const clusterCount = 7 + Math.min(7, Math.floor(safeLevel / 10));
  for (let c = 0; c < clusterCount; c++) {
    const baseS = 0.07 + (c / clusterCount) * 0.86;
    const laneD = ((c % 3) - 1) * 0.48 + (rng() - 0.5) * 0.14;
    for (let j = 0; j < 3; j++) {
      gems.push({
        id: `gm-${c}-${j}`,
        sNorm: Number(((baseS + j * 0.012) % 0.98).toFixed(4)),
        d: Number(Math.max(-0.78, Math.min(0.78, laneD)).toFixed(2)),
      });
    }
  }

  // Place Carved Sandstone Slalom Pillars cleanly away from start/finish & vortex pads
  const obstacles: MarbleObstacleSpec[] = [];
  for (let o = 0; o < obstacleCount; o++) {
    let sNorm = 0.15 + (o / Math.max(1, obstacleCount)) * 0.75;
    if (vortexes.some((v) => Math.abs(v.sNorm - sNorm) < 0.035)) {
      sNorm = Math.min(0.91, sNorm + 0.048);
    }
    obstacles.push({
      id: `ob-${o}`,
      sNorm: Number(sNorm.toFixed(4)),
      d: Number((((o % 2 === 0 ? 1 : -1) * (0.28 + rng() * 0.34))).toFixed(2)),
      radiusM: 0.56,
    });
  }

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
    laps,
    trackLengthM,
    trackWidthM,
    curveIntensity,
    elevationRange,
    boostFunnelCount,
    shortcutBridgeCount,
    unguardedRatio,
    obstacleCount,
    bollardSlalomAmp,
    aiSkill,
    controlPoints,
    vortexes,
    shortcuts,
    gems,
    obstacles,
    gemReward,
  };
}

/**
 * Equidistant O(1) track spline sampler used simultaneously by 3D mesh builder,
 * marble quaternion physics, camera look-ahead, and shortcut chords.
 */
export class MarbleTrackSampler {
  public readonly level: MarbleRushLevel;
  public readonly frames: TrackFrame[] = [];
  public readonly totalLength: number;
  public readonly shortcuts: ShortcutGeometry[] = [];

  constructor(level: MarbleRushLevel) {
    this.level = level;
    const pts = level.controlPoints;
    const n = pts.length;

    // 1. Compute cumulative arc length around closed control polygon
    const cumS = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      cumS[i + 1] = cumS[i] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    }
    this.totalLength = Math.max(10, cumS[n]);

    // 2. Resample into 240 equidistant frames with smooth banking & curvature
    const sampleCount = 240;
    const tempPts: Array<{
      s: number;
      x: number;
      y: number;
      z: number;
      bankingRad: number;
      unguarded: boolean;
    }> = [];

    let seg = 0;
    for (let i = 0; i < sampleCount; i++) {
      const targetS = (i / sampleCount) * this.totalLength;
      while (seg < n - 1 && cumS[seg + 1] < targetS) {
        seg++;
      }
      const segLen = Math.max(0.0001, cumS[seg + 1] - cumS[seg]);
      const t = (targetS - cumS[seg]) / segLen;
      const a = pts[seg];
      const b = pts[(seg + 1) % n];
      tempPts.push({
        s: targetS,
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
        bankingRad: a.bankingRad + (b.bankingRad - a.bankingRad) * t,
        unguarded: t < 0.5 ? a.unguarded : b.unguarded,
      });
    }

    for (let i = 0; i < sampleCount; i++) {
      const prev = tempPts[(i - 1 + sampleCount) % sampleCount];
      const curr = tempPts[i];
      const next = tempPts[(i + 1) % sampleCount];

      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      let tz = next.z - prev.z;
      const tLen = Math.max(0.0001, Math.hypot(tx, ty, tz));
      tx /= tLen;
      ty /= tLen;
      tz /= tLen;

      // Flat horizontal right vector = normalize(cross(tangent, worldUp))
      let rx = -tz;
      let ry = 0;
      let rz = tx;
      const rLen = Math.max(0.0001, Math.hypot(rx, rz));
      rx /= rLen;
      rz /= rLen;

      // Apply subtle inward track banking rotation around tangent axis
      const bank = curr.bankingRad;
      const cosB = Math.cos(bank);
      const sinB = Math.sin(bank);
      // Up = normalize(cross(rightFlat, tangent))
      let ux = ry * tz - rz * ty;
      let uy = rz * tx - rx * tz;
      let uz = rx * ty - ry * tx;
      const uLen = Math.max(0.0001, Math.hypot(ux, uy, uz));
      ux /= uLen;
      uy /= uLen;
      uz /= uLen;

      const brx = rx * cosB + ux * sinB;
      const bry = ry * cosB + uy * sinB;
      const brz = rz * cosB + uz * sinB;
      const bux = ux * cosB - rx * sinB;
      const buy = uy * cosB - ry * sinB;
      const buz = uz * cosB - rz * sinB;

      // Curvature estimate in XZ plane
      const fx1 = curr.x - prev.x;
      const fz1 = curr.z - prev.z;
      const fx2 = next.x - curr.x;
      const fz2 = next.z - curr.z;
      const crossY = fx1 * fz2 - fz1 * fx2;
      const stepDist = this.totalLength / sampleCount;
      const curvature = crossY / Math.max(0.001, stepDist * stepDist);

      this.frames.push({
        s: curr.s,
        x: curr.x,
        y: curr.y,
        z: curr.z,
        tx,
        ty,
        tz,
        rx: brx,
        ry: bry,
        rz: brz,
        ux: bux,
        uy: buy,
        uz: buz,
        bankingRad: bank,
        curvature,
        unguarded: curr.unguarded,
      });
    }

    // Build Bamboo Shortcut chord world anchors cleanly inside track edge
    const halfW = level.trackWidthM * 0.5;
    for (const sc of level.shortcuts) {
      const startS = sc.startSNorm * this.totalLength;
      const endS = sc.endSNorm * this.totalLength;
      const fA = this.sampleAtS(startS);
      const fB = this.sampleAtS(endS);
      const edgeOffset = sc.side * (halfW * 0.92);
      const ax = fA.x + fA.rx * edgeOffset;
      const ay = fA.y + 0.14;
      const az = fA.z + fA.rz * edgeOffset;
      const bx = fB.x + fB.rx * edgeOffset;
      const by = fB.y + 0.14;
      const bz = fB.z + fB.rz * edgeOffset;
      this.shortcuts.push({
        spec: sc,
        startS,
        endS,
        ax,
        ay,
        az,
        bx,
        by,
        bz,
        chordLengthM: Math.max(4, Math.hypot(bx - ax, by - ay, bz - az)),
      });
    }
  }

  public wrapS(s: number): number {
    const L = this.totalLength;
    return ((s % L) + L) % L;
  }

  public sampleAtS(rawS: number): TrackFrame {
    const s = this.wrapS(rawS);
    const n = this.frames.length;
    const fIdx = (s / this.totalLength) * n;
    const i0 = Math.floor(fIdx) % n;
    const i1 = (i0 + 1) % n;
    const t = fIdx - Math.floor(fIdx);

    const a = this.frames[i0];
    const b = this.frames[i1];

    const lerp = (u: number, v: number) => u + (v - u) * t;
    let tx = lerp(a.tx, b.tx);
    let ty = lerp(a.ty, b.ty);
    let tz = lerp(a.tz, b.tz);
    const tl = Math.max(0.0001, Math.hypot(tx, ty, tz));
    tx /= tl;
    ty /= tl;
    tz /= tl;

    let rx = lerp(a.rx, b.rx);
    let ry = lerp(a.ry, b.ry);
    let rz = lerp(a.rz, b.rz);
    const rl = Math.max(0.0001, Math.hypot(rx, ry, rz));
    rx /= rl;
    ry /= rl;
    rz /= rl;

    let ux = lerp(a.ux, b.ux);
    let uy = lerp(a.uy, b.uy);
    let uz = lerp(a.uz, b.uz);
    const ul = Math.max(0.0001, Math.hypot(ux, uy, uz));
    ux /= ul;
    uy /= ul;
    uz /= ul;

    return {
      s,
      x: lerp(a.x, b.x),
      y: lerp(a.y, b.y),
      z: lerp(a.z, b.z),
      tx,
      ty,
      tz,
      rx,
      ry,
      rz,
      ux,
      uy,
      uz,
      bankingRad: lerp(a.bankingRad, b.bankingRad),
      curvature: lerp(a.curvature, b.curvature),
      unguarded: t < 0.5 ? a.unguarded : b.unguarded,
    };
  }

  /** Converts spline track coordinates (s, lateral d in [-1..1], height y) to 3D world point. */
  public toWorldPoint(s: number, dNorm: number, heightOffset = 0): {
    x: number;
    y: number;
    z: number;
    frame: TrackFrame;
  } {
    const frame = this.sampleAtS(s);
    const latM = dNorm * (this.level.trackWidthM * 0.5);
    return {
      x: frame.x + frame.rx * latM + frame.ux * heightOffset,
      y: frame.y + frame.ry * latM + frame.uy * heightOffset,
      z: frame.z + frame.rz * latM + frame.uz * heightOffset,
      frame,
    };
  }
}
