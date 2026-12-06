import { AvatarId, GlowSpiritPacket, GlowTrailsLevel } from '../../types/game';
import {
  SOLO_CHALLENGERS,
  GLOW_GRID_H,
  GLOW_GRID_W,
  createRng,
} from '../../engine/levelEngine';

export interface SpiritPalette {
  slotId: number;
  label: string;
  core: string;
  glow: string;
  territoryTint: string;
  edgeBright: string;
  trailHead: string;
}

export function resolveSpiritPalette(
  spirit: Pick<GlowSpirit, 'colorIdx' | 'colorHex' | 'accentHex'>
): SpiritPalette {
  const base = SPIRIT_PALETTES[spirit.colorIdx % SPIRIT_PALETTES.length];
  if (!spirit.colorHex) return base;
  const accent = spirit.accentHex ?? base.edgeBright;
  return {
    slotId: base.slotId,
    label: base.label,
    core: spirit.colorHex,
    glow: accent,
    territoryTint: spirit.colorHex,
    edgeBright: accent,
    trailHead: '#FFFBEB',
  };
}

export const SPIRIT_PALETTES: SpiritPalette[] = [
  {
    slotId: 1,
    label: 'Coral',
    core: '#FF7A59',
    glow: '#FFAA8E',
    territoryTint: '#FF7A59',
    edgeBright: '#FFD4C2',
    trailHead: '#FFF2E6',
  },
  {
    slotId: 2,
    label: 'Mint',
    core: '#34D399',
    glow: '#A7F3D0',
    territoryTint: '#34D399',
    edgeBright: '#CCFBF1',
    trailHead: '#ECFDF5',
  },
  {
    slotId: 3,
    label: 'Gold',
    core: '#FBBF24',
    glow: '#FDE68A',
    territoryTint: '#FBBF24',
    edgeBright: '#FEF3C7',
    trailHead: '#FFFBEB',
  },
  {
    slotId: 4,
    label: 'Violet',
    core: '#C084FC',
    glow: '#E9D5FF',
    territoryTint: '#C084FC',
    edgeBright: '#F3E8FF',
    trailHead: '#FAF5FF',
  },
  {
    slotId: 5,
    label: 'Ivory',
    core: '#F5E6C8',
    glow: '#FFFBEB',
    territoryTint: '#E9D7B6',
    edgeBright: '#FFFFFF',
    trailHead: '#FFFFFF',
  },
];

export interface SpiritTrailSample {
  x: number;
  y: number;
  age: number;
}

export interface GlowSparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface GlowFloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface GlowCapturePulse {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

export interface GlowCaptureRegionFlash {
  cells: number[];
  color: string;
  life: number;
  maxLife: number;
}

export interface GlowSpirit {
  slotId: number; // 1..6
  id: string;
  name: string;
  avatarId: AvatarId;
  isHuman: boolean;
  isBot: boolean;
  isRemoteHuman: boolean;
  isBotControlled?: boolean;
  colorIdx: number;
  colorHex?: string;
  accentHex?: string;
  isTeammate?: boolean;
  teamName?: 'GOLD' | 'EMERALD' | null;
  x: number;
  y: number;
  angle: number;
  targetAngle: number;
  speed: number;
  alive: boolean;
  respawnTimer: number;
  invulnTimer: number;
  dashTimer: number;
  dashCooldown: number;
  speedPadTimer: number;
  killBoostTimer: number;
  territoryCells: number;
  territoryPct: number;
  trailIndices: number[];
  trailSamples: SpiritTrailSample[];
  homeX: number;
  homeY: number;
  eliminations: number;
  aiPhaseTimer: number;
  aiWanderAngle: number;
}

export interface GlowEngineCallbacks {
  onCapture?: (slotId: number, addedPct: number, totalPct: number, worldX: number, worldY: number) => void;
  onElimination?: (killerSlotId: number, victimSlotId: number, worldX: number, worldY: number) => void;
  onDash?: (slotId: number) => void;
  onPadBoost?: (slotId: number) => void;
}

const MAX_TURN_RATE = 6.2; // rad/s prevents accidental instant 180 deg reversals
const BASE_SPEED = 19.5; // grid cells / s
const DASH_DURATION = 1.3;
const DASH_COOLDOWN = 4.2;
const SPEED_PAD_DURATION = 2.0;
const BOT_RESPAWN_SEC = 3.5;
const SELF_TRAIL_GRACE_STEPS = 26;

const SPAWN_ANCHORS: Array<{ x: number; y: number; angle: number }> = [
  { x: 18, y: 22, angle: 0.55 },
  { x: GLOW_GRID_W - 18, y: 22, angle: Math.PI - 0.55 },
  { x: GLOW_GRID_W - 18, y: Math.round(GLOW_GRID_H * 0.52), angle: Math.PI },
  { x: GLOW_GRID_W - 18, y: GLOW_GRID_H - 22, angle: -Math.PI + 0.55 },
  { x: 18, y: GLOW_GRID_H - 22, angle: -0.55 },
];

export class GlowTrailsEngine {
  public readonly gridW = GLOW_GRID_W;
  public readonly gridH = GLOW_GRID_H;
  public readonly totalPlayableCells: number;
  public readonly level: GlowTrailsLevel;

  public readonly territoryOwner: Uint8Array;
  public readonly trailOwner: Uint8Array;
  public readonly trailStep: Int32Array;
  public readonly isObstacle: Uint8Array;

  public territoryVersion = 1;
  public simTimeSec = 0;
  public remainingSec: number;
  public livesRemaining = 3;
  public ended = false;
  public victory = false;
  public endReason: 'target' | 'eliminated_rivals' | 'timer_win' | 'no_lives' | 'timer_loss' | null = null;
  public totalEliminations = 0;
  public bestTerritoryPct = 0;

  public spirits: GlowSpirit[] = [];
  public sparks: GlowSparkParticle[] = [];
  public popups: GlowFloatingText[] = [];
  public pulses: GlowCapturePulse[] = [];
  public captureFlashes: GlowCaptureRegionFlash[] = [];

  private padCooldowns = new Map<number, number>();
  private stepCounter = 100;
  private bfsVisited: Uint8Array;
  private bfsQueue: Int32Array;
  private rng: () => number;
  private callbacks: GlowEngineCallbacks;
  public readonly isRoomMode: boolean;
  public canSimulateBotTakeover = false;
  private botSkillFactor: number;

  constructor(
    level: GlowTrailsLevel,
    humanPlayer: { id: string; name: string; avatarId: AvatarId },
    participantsOverride?: Array<{
      id: string;
      name: string;
      avatarId: AvatarId;
      isHuman: boolean;
      isBot: boolean;
      colorIdx: number;
      colorHex?: string;
      accentHex?: string;
      isTeammate?: boolean;
      teamName?: 'GOLD' | 'EMERALD' | null;
    }>,
    callbacks: GlowEngineCallbacks = {},
    botSkillOverride?: number
  ) {
    this.level = level;
    this.remainingSec = level.durationSec;
    this.livesRemaining = Math.max(1, level.livesCount ?? 3);
    this.rng = createRng(level.seed);
    this.callbacks = callbacks;
    this.isRoomMode = Boolean(participantsOverride && participantsOverride.length > 0);
    this.botSkillFactor = botSkillOverride ?? level.botAggression;

    const cellCount = this.gridW * this.gridH;
    this.territoryOwner = new Uint8Array(cellCount);
    this.trailOwner = new Uint8Array(cellCount);
    this.trailStep = new Int32Array(cellCount);
    this.isObstacle = new Uint8Array(cellCount);

    const paddedCount = (this.gridW + 2) * (this.gridH + 2);
    this.bfsVisited = new Uint8Array(paddedCount);
    this.bfsQueue = new Int32Array(paddedCount);

    // Paint static stone pillar obstacles
    let obstacleCount = 0;
    for (const obs of level.obstacles) {
      const x0 = Math.max(2, Math.floor(obs.x));
      const y0 = Math.max(2, Math.floor(obs.y));
      const x1 = Math.min(this.gridW - 2, Math.ceil(obs.x + obs.w));
      const y1 = Math.min(this.gridH - 2, Math.ceil(obs.y + obs.h));
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const idx = y * this.gridW + x;
          if (this.isObstacle[idx] === 0) {
            this.isObstacle[idx] = 1;
            obstacleCount++;
          }
        }
      }
    }
    this.totalPlayableCells = Math.max(1, cellCount - obstacleCount);

    // Initialize competitors (Human slot + solo challengers or remote friends)
    const roster = participantsOverride && participantsOverride.length > 0
      ? participantsOverride
      : [
          {
            id: humanPlayer.id,
            name: humanPlayer.name,
            avatarId: humanPlayer.avatarId,
            isHuman: true,
            isBot: false,
            colorIdx: 0,
          },
          ...SOLO_CHALLENGERS.slice(0, level.botCount).map((b, i) => ({
            id: b.id,
            name: b.name,
            avatarId: b.avatarId,
            isHuman: false,
            isBot: true,
            colorIdx: (i + 1) % SPIRIT_PALETTES.length,
          })),
        ];

    roster.slice(0, 6).forEach((entry, idx) => {
      const slotId = idx + 1;
      const anchor = SPAWN_ANCHORS[idx % SPAWN_ANCHORS.length];
      const spirit: GlowSpirit = {
        slotId,
        id: entry.id,
        name: entry.name,
        avatarId: entry.avatarId,
        isHuman: entry.isHuman && entry.id === humanPlayer.id,
        isBot: entry.isBot,
        isRemoteHuman: entry.isHuman && entry.id !== humanPlayer.id,
        colorIdx: entry.colorIdx % SPIRIT_PALETTES.length,
        colorHex: entry.colorHex,
        accentHex: entry.accentHex,
        isTeammate: entry.isTeammate,
        teamName: entry.teamName,
        x: anchor.x,
        y: anchor.y,
        angle: anchor.angle,
        targetAngle: anchor.angle,
        speed: BASE_SPEED,
        alive: true,
        respawnTimer: 0,
        invulnTimer: 1.0,
        dashTimer: 0,
        dashCooldown: 0,
        speedPadTimer: 0,
        killBoostTimer: 0,
        territoryCells: 0,
        territoryPct: 0,
        trailIndices: [],
        trailSamples: [],
        homeX: anchor.x,
        homeY: anchor.y,
        eliminations: 0,
        aiPhaseTimer: 0.4 + idx * 0.25,
        aiWanderAngle: anchor.angle,
      };
      this.spirits.push(spirit);
      this.paintHomeDisc(spirit, anchor.x, anchor.y, 5.8);
    });

    this.recomputeTerritoryStats();
  }

  public getHumanSpirit(): GlowSpirit {
    return this.spirits.find((s) => s.isHuman) ?? this.spirits[0];
  }

  public setHumanDirection(targetAngle: number): void {
    const human = this.getHumanSpirit();
    if (human && human.alive) {
      human.targetAngle = targetAngle;
    }
  }

  public triggerHumanDash(): boolean {
    const human = this.getHumanSpirit();
    if (!human || !human.alive || human.dashTimer > 0 || human.dashCooldown > 0) {
      return false;
    }
    this.activateDash(human);
    return true;
  }

  private activateDash(spirit: GlowSpirit): void {
    spirit.dashTimer = DASH_DURATION;
    spirit.dashCooldown = this.level.dashCooldownSec ?? DASH_COOLDOWN;
    this.callbacks.onDash?.(spirit.slotId);
    const palette = resolveSpiritPalette(spirit);
    this.spawnBurstSparks(spirit.x, spirit.y, palette.glow, 12);
  }

  public setRoomBotTakeoverState(
    botControlledIds: Set<string>,
    isEffectiveHost: boolean
  ): void {
    this.canSimulateBotTakeover = isEffectiveHost;
    for (const s of this.spirits) {
      s.isBotControlled = botControlledIds.has(s.id);
    }
  }

  public applyRemotePackets(packets: Record<string, GlowSpiritPacket>): void {
    for (const s of this.spirits) {
      if (!s.isRemoteHuman) continue;
      if (s.isBotControlled && this.canSimulateBotTakeover) continue;
      const pkt = packets[s.id];
      if (!pkt) continue;
      s.targetAngle = pkt.angle;
      if (pkt.dashing && s.dashTimer <= 0 && s.dashCooldown <= 0) {
        this.activateDash(s);
      }
      // Gentle reconciliation pull without jarring snapping
      if (pkt.alive && s.alive) {
        const dx = pkt.x - s.x;
        const dy = pkt.y - s.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          s.x = pkt.x;
          s.y = pkt.y;
          s.angle = pkt.angle;
        } else if (dist > 0.8) {
          s.x += dx * 0.25;
          s.y += dy * 0.25;
        }
      }
    }
  }

  public exportSpiritPacket(s: GlowSpirit): GlowSpiritPacket {
    return {
      playerId: s.id,
      name: s.name,
      avatarId: s.avatarId,
      colorIdx: s.colorIdx,
      x: Number(s.x.toFixed(2)),
      y: Number(s.y.toFixed(2)),
      angle: Number(s.angle.toFixed(3)),
      dashing: s.dashTimer > 0,
      territoryPct: s.territoryPct,
      alive: s.alive,
    };
  }

  public exportHumanPacket(): GlowSpiritPacket {
    return this.exportSpiritPacket(this.getHumanSpirit());
  }

  private paintHomeDisc(spirit: GlowSpirit, cx: number, cy: number, radius: number): void {
    const r2 = radius * radius;
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(this.gridW - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(this.gridH - 1, Math.ceil(cy + radius));

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r2) {
          const idx = y * this.gridW + x;
          if (this.isObstacle[idx] === 0) {
            this.territoryOwner[idx] = spirit.slotId;
            if (this.trailOwner[idx] === spirit.slotId) {
              this.trailOwner[idx] = 0;
            }
          }
        }
      }
    }
    this.territoryVersion++;
  }

  public step(dtSec: number): void {
    if (this.ended) {
      this.stepEffects(dtSec);
      return;
    }

    const clampedDt = Math.min(0.05, Math.max(0.001, dtSec));
    this.simTimeSec += clampedDt;
    this.remainingSec = Math.max(0, this.remainingSec - clampedDt);
    this.stepEffects(clampedDt);

    for (const spirit of this.spirits) {
      if (!spirit.alive) {
        if (spirit.respawnTimer > 0) {
          spirit.respawnTimer -= clampedDt;
          if (spirit.respawnTimer <= 0) {
            this.respawnSpirit(spirit);
          }
        }
        continue;
      }

      if (spirit.invulnTimer > 0) spirit.invulnTimer = Math.max(0, spirit.invulnTimer - clampedDt);
      if (spirit.dashTimer > 0) spirit.dashTimer = Math.max(0, spirit.dashTimer - clampedDt);
      if (spirit.dashCooldown > 0) spirit.dashCooldown = Math.max(0, spirit.dashCooldown - clampedDt);
      if (spirit.speedPadTimer > 0) spirit.speedPadTimer = Math.max(0, spirit.speedPadTimer - clampedDt);
      if (spirit.killBoostTimer > 0) spirit.killBoostTimer = Math.max(0, spirit.killBoostTimer - clampedDt);

      if (spirit.isBot || (spirit.isBotControlled && this.canSimulateBotTakeover)) {
        this.updateBotSteering(spirit, clampedDt);
      }

      // Smooth angular turn clamping
      let diff = spirit.targetAngle - spirit.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxDelta = MAX_TURN_RATE * clampedDt;
      if (Math.abs(diff) <= maxDelta) {
        spirit.angle = spirit.targetAngle;
      } else {
        spirit.angle += Math.sign(diff) * maxDelta;
      }

      // Compute current velocity
      let mult = 1;
      if (spirit.dashTimer > 0) mult *= 1.75;
      else if (spirit.speedPadTimer > 0) mult *= 1.42;
      if (spirit.killBoostTimer > 0) mult *= 1.15;
      if (this.level.twist === 'Blitz Capture') mult *= 1.1;

      spirit.speed = BASE_SPEED * mult;
      const totalMove = spirit.speed * clampedDt;
      const subSteps = Math.max(1, Math.ceil(totalMove / 0.42));
      const stepDist = totalMove / subSteps;

      let diedThisTick = false;
      for (let st = 0; st < subSteps; st++) {
        this.stepCounter++;
        const prevGx = Math.max(0, Math.min(this.gridW - 1, Math.floor(spirit.x)));
        const prevGy = Math.max(0, Math.min(this.gridH - 1, Math.floor(spirit.y)));

        const nx = spirit.x + Math.cos(spirit.angle) * stepDist;
        const ny = spirit.y + Math.sin(spirit.angle) * stepDist;

        // Check arena wall collision
        if (nx < 0.7 || nx >= this.gridW - 0.7 || ny < 0.7 || ny >= this.gridH - 0.7) {
          if (spirit.invulnTimer <= 0) {
            this.handleSpiritEliminated(spirit, null);
            diedThisTick = true;
            break;
          } else {
            // Bounce gently inward if invulnerable
            spirit.angle += Math.PI * 0.7;
            spirit.targetAngle = spirit.angle;
            break;
          }
        }

        const gx = Math.max(0, Math.min(this.gridW - 1, Math.floor(nx)));
        const gy = Math.max(0, Math.min(this.gridH - 1, Math.floor(ny)));
        const gIdx = gy * this.gridW + gx;

        // Check stone pillar collision
        if (this.isObstacle[gIdx] === 1) {
          if (spirit.invulnTimer <= 0) {
            this.handleSpiritEliminated(spirit, null);
            diedThisTick = true;
            break;
          } else {
            spirit.angle += Math.PI * 0.65;
            spirit.targetAngle = spirit.angle;
            break;
          }
        }

        spirit.x = nx;
        spirit.y = ny;

        // Golden Temple Lantern Speed Pads
        for (let pIdx = 0; pIdx < this.level.speedPads.length; pIdx++) {
          const pad = this.level.speedPads[pIdx];
          const d = Math.hypot(spirit.x - pad.x, spirit.y - pad.y);
          if (d <= pad.radiusCells * 0.85) {
            const key = spirit.slotId * 10 + pIdx;
            const readyAt = this.padCooldowns.get(key) ?? 0;
            if (this.simTimeSec >= readyAt) {
              this.padCooldowns.set(key, this.simTimeSec + 3.0);
              spirit.speedPadTimer = SPEED_PAD_DURATION;
              this.callbacks.onPadBoost?.(spirit.slotId);
              this.spawnBurstSparks(pad.x, pad.y, '#FDE047', 10);
            }
          }
        }

        // Check crossing ANY exposed trail cell
        const touchedTrailOwner = this.trailOwner[gIdx];
        if (touchedTrailOwner !== 0) {
          if (touchedTrailOwner === spirit.slotId) {
            // Self-trail hit only beyond recent turn grace window
            const age = this.stepCounter - this.trailStep[gIdx];
            if (age > SELF_TRAIL_GRACE_STEPS && spirit.invulnTimer <= 0) {
              this.handleSpiritEliminated(spirit, null);
              diedThisTick = true;
              break;
            }
          } else {
            // Spirit cut a rival's exposed trail!
            const victim = this.spirits.find((s) => s.slotId === touchedTrailOwner && s.alive);
            if (victim && victim.invulnTimer <= 0) {
              this.handleSpiritEliminated(victim, spirit);
            }
          }
        }

        // Paint exposed trail or capture territory upon re-entry
        const currentTer = this.territoryOwner[gIdx];
        if (currentTer === spirit.slotId) {
          if (spirit.trailIndices.length > 0) {
            this.captureEnclosedTerritory(spirit);
          }
          spirit.homeX = spirit.x;
          spirit.homeY = spirit.y;
        } else {
          // Ensure watertight 4-connected diagonal bridge on corner transitions
          if (gx !== prevGx && gy !== prevGy) {
            const bridgeIdx = prevGy * this.gridW + gx;
            if (
              this.isObstacle[bridgeIdx] === 0 &&
              this.territoryOwner[bridgeIdx] !== spirit.slotId &&
              this.trailOwner[bridgeIdx] !== spirit.slotId
            ) {
              this.trailOwner[bridgeIdx] = spirit.slotId;
              this.trailStep[bridgeIdx] = this.stepCounter;
              spirit.trailIndices.push(bridgeIdx);
            }
          }

          if (this.trailOwner[gIdx] !== spirit.slotId) {
            this.trailOwner[gIdx] = spirit.slotId;
            this.trailStep[gIdx] = this.stepCounter;
            spirit.trailIndices.push(gIdx);
          }
        }
      }

      if (diedThisTick) continue;

      // Record smooth sub-pixel visual trail spline sample when outside home territory
      if (spirit.trailIndices.length > 0) {
        const samples = spirit.trailSamples;
        const lastSample = samples[samples.length - 1];
        if (!lastSample || Math.hypot(spirit.x - lastSample.x, spirit.y - lastSample.y) >= 0.55) {
          samples.push({ x: spirit.x, y: spirit.y, age: 0 });
          if (samples.length > 240) samples.shift();
        }
        // Continuously emit subtle drifting gold & spirit ember sparks along active trail
        if (this.rng() > (spirit.dashTimer > 0 ? 0.14 : 0.42)) {
          const palette = resolveSpiritPalette(spirit);
          const samplePick =
            samples.length > 2 && this.rng() > 0.55
              ? samples[Math.floor(this.rng() * samples.length)]
              : { x: spirit.x, y: spirit.y };
          this.sparks.push({
            x: samplePick.x + (this.rng() - 0.5) * 1.15,
            y: samplePick.y + (this.rng() - 0.5) * 1.15,
            vx: (this.rng() - 0.5) * 3.2,
            vy: (this.rng() - 0.5) * 3.2 - 0.6,
            life: 0.48 + this.rng() * 0.25,
            maxLife: 0.72,
            size: spirit.dashTimer > 0 ? 0.52 : 0.36,
            color: this.rng() > 0.42 ? '#FEF08A' : palette.glow,
          });
        }
      } else if (spirit.trailSamples.length > 0) {
        spirit.trailSamples = [];
      }
    }

    // Check round win / loss end states
    this.evaluateEndConditions();
  }

  /**
   * Bug-free iterative BFS flood-fill using 1-cell virtual outside border to enclose & capture loops.
   */
  private captureEnclosedTerritory(spirit: GlowSpirit): void {
    const slotId = spirit.slotId;
    let newlyCaptured = 0;
    const capturedCells: number[] = [];

    // 1. Convert spirit's exposed trail into owned territory
    for (const idx of spirit.trailIndices) {
      if (this.isObstacle[idx] === 0 && this.territoryOwner[idx] !== slotId) {
        this.territoryOwner[idx] = slotId;
        newlyCaptured++;
        capturedCells.push(idx);
      }
      if (this.trailOwner[idx] === slotId) {
        this.trailOwner[idx] = 0;
      }
    }
    spirit.trailIndices.length = 0;
    spirit.trailSamples = [];

    // 2. Iterative BFS on (gridW + 2) x (gridH + 2) padded grid starting from exterior (0,0)
    const pW = this.gridW + 2;
    const pH = this.gridH + 2;
    this.bfsVisited.fill(0);

    let head = 0;
    let tail = 0;
    this.bfsVisited[0] = 1;
    this.bfsQueue[tail++] = 0;

    while (head < tail) {
      const pIdx = this.bfsQueue[head++];
      const px = pIdx % pW;
      const py = (pIdx - px) / pW;

      // 4 orthogonal neighbors
      if (px + 1 < pW) {
        const np = pIdx + 1;
        if (this.bfsVisited[np] === 0) {
          const gx = px + 1 - 1;
          const gy = py - 1;
          const blocked =
            gx >= 0 &&
            gx < this.gridW &&
            gy >= 0 &&
            gy < this.gridH &&
            (this.territoryOwner[gy * this.gridW + gx] === slotId ||
              this.isObstacle[gy * this.gridW + gx] === 1);
          if (!blocked) {
            this.bfsVisited[np] = 1;
            this.bfsQueue[tail++] = np;
          }
        }
      }
      if (px - 1 >= 0) {
        const np = pIdx - 1;
        if (this.bfsVisited[np] === 0) {
          const gx = px - 1 - 1;
          const gy = py - 1;
          const blocked =
            gx >= 0 &&
            gx < this.gridW &&
            gy >= 0 &&
            gy < this.gridH &&
            (this.territoryOwner[gy * this.gridW + gx] === slotId ||
              this.isObstacle[gy * this.gridW + gx] === 1);
          if (!blocked) {
            this.bfsVisited[np] = 1;
            this.bfsQueue[tail++] = np;
          }
        }
      }
      if (py + 1 < pH) {
        const np = pIdx + pW;
        if (this.bfsVisited[np] === 0) {
          const gx = px - 1;
          const gy = py + 1 - 1;
          const blocked =
            gx >= 0 &&
            gx < this.gridW &&
            gy >= 0 &&
            gy < this.gridH &&
            (this.territoryOwner[gy * this.gridW + gx] === slotId ||
              this.isObstacle[gy * this.gridW + gx] === 1);
          if (!blocked) {
            this.bfsVisited[np] = 1;
            this.bfsQueue[tail++] = np;
          }
        }
      }
      if (py - 1 >= 0) {
        const np = pIdx - pW;
        if (this.bfsVisited[np] === 0) {
          const gx = px - 1;
          const gy = py - 1 - 1;
          const blocked =
            gx >= 0 &&
            gx < this.gridW &&
            gy >= 0 &&
            gy < this.gridH &&
            (this.territoryOwner[gy * this.gridW + gx] === slotId ||
              this.isObstacle[gy * this.gridW + gx] === 1);
          if (!blocked) {
            this.bfsVisited[np] = 1;
            this.bfsQueue[tail++] = np;
          }
        }
      }
    }

    // 3. Any unvisited playable interior cell is enclosed inside the captured loop!
    let enclosedSumX = 0;
    let enclosedSumY = 0;
    let enclosedCount = 0;
    for (let gy = 0; gy < this.gridH; gy++) {
      const pRowOffset = (gy + 1) * pW + 1;
      const gRowOffset = gy * this.gridW;
      for (let gx = 0; gx < this.gridW; gx++) {
        if (this.bfsVisited[pRowOffset + gx] === 0) {
          const gIdx = gRowOffset + gx;
          if (this.isObstacle[gIdx] === 0 && this.territoryOwner[gIdx] !== slotId) {
            this.territoryOwner[gIdx] = slotId;
            newlyCaptured++;
            enclosedCount++;
            enclosedSumX += gx;
            enclosedSumY += gy;
            if (capturedCells.length < 2400) {
              capturedCells.push(gIdx);
            }
          }
        }
      }
    }

    this.territoryVersion++;
    this.recomputeTerritoryStats();

    const addedPct = Number(((newlyCaptured / this.totalPlayableCells) * 100).toFixed(1));
    const fx = enclosedCount > 0 ? enclosedSumX / enclosedCount : spirit.x;
    const fy = enclosedCount > 0 ? enclosedSumY / enclosedCount : spirit.y;
    const palette = resolveSpiritPalette(spirit);

    if (addedPct >= 0.4) {
      this.pulses.push({
        x: fx,
        y: fy,
        radius: 2,
        maxRadius: Math.min(26, 7 + Math.sqrt(newlyCaptured) * 0.72),
        alpha: 0.95,
        color: '#FEF3C7',
      });
      if (capturedCells.length > 0) {
        this.captureFlashes.push({
          cells: capturedCells,
          color: palette.edgeBright,
          life: 0.45,
          maxLife: 0.45,
        });
      }
      // Emit white-gold sparks across the newly enclosed capture
      const sparkTargetCount = Math.min(24, Math.max(8, Math.round(addedPct * 2.5)));
      for (let i = 0; i < sparkTargetCount; i++) {
        const pickIdx = capturedCells[Math.floor(this.rng() * capturedCells.length)] ?? 0;
        const sx = pickIdx % this.gridW;
        const sy = Math.floor(pickIdx / this.gridW);
        this.sparks.push({
          x: sx + 0.5,
          y: sy + 0.5,
          vx: (this.rng() - 0.5) * 9,
          vy: (this.rng() - 0.5) * 9 - 1.5,
          life: 0.45 + this.rng() * 0.3,
          maxLife: 0.75,
          size: 0.52 + this.rng() * 0.4,
          color: i % 2 === 0 ? '#FFFBEB' : palette.edgeBright,
        });
      }
      if (spirit.isHuman) {
        this.popups.push({
          x: fx,
          y: fy - 2,
          text: `+${addedPct.toFixed(1)}%`,
          color: palette.edgeBright,
          life: 1.05,
          maxLife: 1.05,
        });
      }
    }

    this.callbacks.onCapture?.(slotId, addedPct, spirit.territoryPct, fx, fy);
  }

  private handleSpiritEliminated(victim: GlowSpirit, killer: GlowSpirit | null): void {
    const palette = resolveSpiritPalette(victim);
    this.spawnBurstSparks(victim.x, victim.y, palette.glow, 24);
    victim.alive = false;
    victim.dashTimer = 0;
    victim.speedPadTimer = 0;

    // Clear exposed trail cells immediately
    for (const idx of victim.trailIndices) {
      if (this.trailOwner[idx] === victim.slotId) {
        this.trailOwner[idx] = 0;
      }
    }
    victim.trailIndices.length = 0;
    victim.trailSamples = [];

    if (killer && killer.slotId !== victim.slotId) {
      killer.eliminations++;
      killer.killBoostTimer = 1.6;
      if (killer.isHuman) {
        this.totalEliminations++;
        this.popups.push({
          x: victim.x,
          y: victim.y - 3,
          text: 'TRAIL CUT!',
          color: '#FDE047',
          life: 1.1,
          maxLife: 1.1,
        });
      }
      this.callbacks.onElimination?.(killer.slotId, victim.slotId, victim.x, victim.y);
    } else {
      this.callbacks.onElimination?.(0, victim.slotId, victim.x, victim.y);
    }

    if (victim.isHuman) {
      // Trim only part of territory cleanly & dock 1 life so respawn stays fair
      this.livesRemaining = Math.max(0, this.livesRemaining - 1);
      this.trimTerritoryFraction(victim.slotId, 0.38);
      if (this.livesRemaining > 0) {
        victim.respawnTimer = 0.85;
      } else {
        this.recomputeTerritoryStats();
      }
    } else {
      // Clear bot/remote territory cleanly; respawn after 3.5s unless Hunter Swarm final elimination
      this.clearAllTerritory(victim.slotId);
      const isDomination = this.level.twist === 'Hunter Swarm' && !this.isRoomMode && this.level.level >= 15;
      victim.respawnTimer = isDomination ? -1 : BOT_RESPAWN_SEC;
    }

    this.territoryVersion++;
    this.recomputeTerritoryStats();
  }

  private trimTerritoryFraction(slotId: number, keepRatio: number): void {
    let counter = 0;
    const mod = Math.max(2, Math.round(1 / Math.max(0.1, 1 - keepRatio)));
    for (let i = 0; i < this.territoryOwner.length; i++) {
      if (this.territoryOwner[i] === slotId) {
        counter++;
        if (counter % mod === 0) {
          this.territoryOwner[i] = 0;
        }
      }
    }
  }

  private clearAllTerritory(slotId: number): void {
    for (let i = 0; i < this.territoryOwner.length; i++) {
      if (this.territoryOwner[i] === slotId) {
        this.territoryOwner[i] = 0;
      }
    }
  }

  private respawnSpirit(spirit: GlowSpirit): void {
    // Pick clearest anchor farthest from live enemies
    let bestAnchor = SPAWN_ANCHORS[Math.floor(this.rng() * SPAWN_ANCHORS.length)];
    let bestMinDist = -1;
    for (const candidate of SPAWN_ANCHORS) {
      let minDist = 999;
      for (const other of this.spirits) {
        if (other.slotId !== spirit.slotId && other.alive) {
          const d = Math.hypot(other.x - candidate.x, other.y - candidate.y);
          if (d < minDist) minDist = d;
        }
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestAnchor = candidate;
      }
    }

    // If human still has existing territory near home, prefer returning home if safe
    let spawnX = bestAnchor.x;
    let spawnY = bestAnchor.y;
    if (spirit.isHuman && spirit.territoryCells > 30) {
      spawnX = Math.max(8, Math.min(this.gridW - 8, spirit.homeX));
      spawnY = Math.max(8, Math.min(this.gridH - 8, spirit.homeY));
    }

    spirit.x = spawnX;
    spirit.y = spawnY;
    spirit.angle = bestAnchor.angle;
    spirit.targetAngle = bestAnchor.angle;
    spirit.alive = true;
    spirit.invulnTimer = 1.5;
    spirit.trailIndices.length = 0;
    spirit.trailSamples = [];
    this.paintHomeDisc(spirit, spawnX, spawnY, 4.0);
    this.recomputeTerritoryStats();
  }

  private recomputeTerritoryStats(): void {
    const counts = new Int32Array(8);
    for (let i = 0; i < this.territoryOwner.length; i++) {
      const owner = this.territoryOwner[i];
      if (owner > 0 && owner < 8) counts[owner]++;
    }
    for (const s of this.spirits) {
      s.territoryCells = counts[s.slotId] ?? 0;
      s.territoryPct = Number(((s.territoryCells / this.totalPlayableCells) * 100).toFixed(1));
      if (s.isHuman && s.territoryPct > this.bestTerritoryPct) {
        this.bestTerritoryPct = s.territoryPct;
      }
    }
  }

  private evaluateEndConditions(): void {
    const human = this.getHumanSpirit();

    if (this.livesRemaining <= 0) {
      this.ended = true;
      this.victory = false;
      this.endReason = 'no_lives';
      return;
    }

    if (human.territoryPct >= this.level.targetPercent) {
      this.ended = true;
      this.victory = true;
      this.endReason = 'target';
      return;
    }

    // Check if all rivals permanently eliminated
    const anyRivalAliveOrRespawning = this.spirits.some(
      (s) => !s.isHuman && (s.alive || s.respawnTimer > 0)
    );
    if (!anyRivalAliveOrRespawning) {
      this.ended = true;
      this.victory = true;
      this.endReason = 'eliminated_rivals';
      return;
    }

    if (this.remainingSec <= 0) {
      const sorted = [...this.spirits].sort((a, b) => b.territoryPct - a.territoryPct);
      const isLeader = sorted[0]?.slotId === human.slotId;
      this.ended = true;
      this.victory = isLeader;
      this.endReason = isLeader ? 'timer_win' : 'timer_loss';
    }
  }

  /**
   * Tactical Courtyard Steering: navigates safely around pillars/walls, loops out, retreats home when exposed,
   * and hunts adjacent exposed enemy trails based on level botAggression.
   */
  private updateBotSteering(bot: GlowSpirit, dt: number): void {
    bot.aiPhaseTimer -= dt;

    // 1. Immediate danger check: arena borders or stone pillars ahead
    const margin = 8.5;
    if (
      bot.x < margin ||
      bot.x > this.gridW - margin ||
      bot.y < margin ||
      bot.y > this.gridH - margin
    ) {
      const centerAngle = Math.atan2(this.gridH * 0.5 - bot.y, this.gridW * 0.5 - bot.x);
      bot.targetAngle = centerAngle;
      return;
    }

    const lookDist = 6.5;
    const lx = Math.floor(bot.x + Math.cos(bot.angle) * lookDist);
    const ly = Math.floor(bot.y + Math.sin(bot.angle) * lookDist);
    if (
      lx >= 0 &&
      lx < this.gridW &&
      ly >= 0 &&
      ly < this.gridH &&
      this.isObstacle[ly * this.gridW + lx] === 1
    ) {
      bot.targetAngle = bot.angle + (bot.slotId % 2 === 0 ? 1.15 : -1.15);
      return;
    }

    // Avoid crossing own exposed trail when returning
    const selfCheckDist = 3.6;
    const sx = Math.floor(bot.x + Math.cos(bot.angle) * selfCheckDist);
    const sy = Math.floor(bot.y + Math.sin(bot.angle) * selfCheckDist);
    if (
      sx >= 0 &&
      sx < this.gridW &&
      sy >= 0 &&
      sy < this.gridH &&
      this.trailOwner[sy * this.gridW + sx] === bot.slotId &&
      this.stepCounter - this.trailStep[sy * this.gridW + sx] > SELF_TRAIL_GRACE_STEPS + 4
    ) {
      bot.targetAngle = bot.angle + 1.05;
      return;
    }

    // 2. Priority Hunt: slice rival's exposed trail if within aggression sightline
    const skill = this.botSkillFactor;
    if (this.rng() < skill * 0.92) {
      let nearestEnemyTrailX = -1;
      let nearestEnemyTrailY = -1;
      let minDist = 12 + skill * 16;
      for (const other of this.spirits) {
        if (other.slotId === bot.slotId || !other.alive || other.trailIndices.length === 0) continue;
        // Sample midpoint & head of enemy trail for O(1) scan
        const samplePos = other.trailSamples[Math.floor(other.trailSamples.length * 0.6)] ?? {
          x: other.x,
          y: other.y,
        };
        const d = Math.hypot(samplePos.x - bot.x, samplePos.y - bot.y);
        if (d < minDist && bot.trailIndices.length < 24) {
          minDist = d;
          nearestEnemyTrailX = samplePos.x;
          nearestEnemyTrailY = samplePos.y;
        }
      }
      if (nearestEnemyTrailX >= 0) {
        bot.targetAngle = Math.atan2(nearestEnemyTrailY - bot.y, nearestEnemyTrailX - bot.x);
        if (minDist < 12 && bot.dashTimer <= 0 && bot.dashCooldown <= 0 && this.rng() < (0.04 + skill * 0.12)) {
          this.activateDash(bot);
        }
        return;
      }
    }

    // 3. Return Home if exposed trail grows long or enemy gets close
    const maxSafeTrail = 16 + Math.round((1 - skill) * 18);
    let enemyThreatNear = false;
    if (bot.trailIndices.length > 8) {
      for (const other of this.spirits) {
        if (other.slotId === bot.slotId || !other.alive) continue;
        if (Math.hypot(other.x - bot.x, other.y - bot.y) < 16) {
          enemyThreatNear = true;
          break;
        }
      }
    }

    if (bot.trailIndices.length > maxSafeTrail || enemyThreatNear) {
      bot.targetAngle = Math.atan2(bot.homeY - bot.y, bot.homeX - bot.x);
      if (enemyThreatNear && bot.dashCooldown <= 0 && this.rng() < 0.12) {
        this.activateDash(bot);
      }
      return;
    }

    // 4. Organic smooth loop carving
    if (bot.aiPhaseTimer <= 0) {
      bot.aiPhaseTimer = 0.45 + this.rng() * 0.75;
      const curveTurn = (this.rng() - 0.38) * 1.35;
      bot.aiWanderAngle = bot.angle + curveTurn;
    }
    bot.targetAngle = bot.aiWanderAngle;
  }

  private spawnBurstSparks(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const spd = 4 + this.rng() * 14;
      const maxLife = 0.35 + this.rng() * 0.35;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: maxLife,
        maxLife,
        size: 0.42 + this.rng() * 0.45,
        color,
      });
    }
  }

  private stepEffects(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.life -= dt;
      if (p.life <= 0) this.sparks.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y -= 4.2 * dt;
      pop.life -= dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }

    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const pulse = this.pulses[i];
      pulse.radius += (pulse.maxRadius - pulse.radius) * Math.min(1, dt * 6.5);
      pulse.alpha -= dt * 1.4;
      if (pulse.alpha <= 0.02) this.pulses.splice(i, 1);
    }

    for (let i = this.captureFlashes.length - 1; i >= 0; i--) {
      const fl = this.captureFlashes[i];
      fl.life -= dt;
      if (fl.life <= 0) this.captureFlashes.splice(i, 1);
    }
  }
}
