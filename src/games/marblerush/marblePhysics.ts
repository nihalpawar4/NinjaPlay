import {
  AvatarId,
  MarbleObstacleSpec,
  MarblePlayerPacket,
  MarbleRushLevel,
} from '../../types/game';

export function getDynamicObstacleD(
  ob: MarbleObstacleSpec,
  idx: number,
  slalomAmp: number,
  elapsedSec: number
): number {
  if (slalomAmp <= 0) return ob.d;
  const shifted = ob.d + Math.sin(elapsedSec * 2.1 + idx * 1.35) * slalomAmp;
  return Math.max(-0.82, Math.min(0.82, shifted));
}
import {
  MarbleTrackSampler,
  ShortcutGeometry,
} from './marbleTrack';

export const MARBLE_RADIUS_M = 0.56;
const STEP_DT = 1 / 60;
const BASE_TARGET_SPEED = 24.5;
const BOOST_MULT = 1.46;
const VORTEX_MULT = 1.44;
const MAX_TRACK_GEM_BONUS = 3;

export interface MarbleEntity {
  id: string;
  name: string;
  avatarId: AvatarId;
  colorIdx: number;
  colorHex?: string;
  accentHex?: string;
  isTeammate?: boolean;
  teamName?: 'GOLD' | 'EMERALD' | null;
  isHuman: boolean;
  isBot: boolean;
  isBotControlled?: boolean;
  totalS: number;
  s: number;
  d: number;
  yOffset: number;
  speed: number;
  vd: number;
  vy: number;
  lap: number;
  boostCharge: number; // 0..100
  boostActiveTimer: number;
  vortexTimer: number;
  splashTimer: number;
  invulnTimer: number;
  activeShortcutIdx: number; // -1 when on main track
  shortcutProgress: number; // 0..1
  aiTargetD: number;
  aiSkill: number;
  finished: boolean;
  finishTimeSec: number | null;
  worldX: number;
  worldY: number;
  worldZ: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  isRemoteGhost?: boolean;
}

export interface MarbleGemRuntime {
  id: string;
  s: number;
  d: number;
  collected: boolean;
  respawnLap: number;
  x: number;
  y: number;
  z: number;
}

export interface MarbleSparkParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: number;
  size: number;
}

export interface MarblePhysicsCallbacks {
  onCountdownTick: (step: 3 | 2 | 1 | 0) => void;
  onClack: (intensity: number) => void;
  onBoostWhoosh: () => void;
  onGemCollect: () => void;
  onWaterSplash: () => void;
  onLapChime: (lap: number) => void;
  onFinish: (place: number, elapsedSec: number) => void;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function wrapDeltaS(a: number, b: number, totalLength: number): number {
  let d = a - b;
  const half = totalLength * 0.5;
  if (d > half) d -= totalLength;
  if (d < -half) d += totalLength;
  return d;
}

/**
 * Multiplies small axis-angle delta quaternion smoothly on the left of marble quaternion:
 * q' = deltaQ * q, re-normalized to unit length for rock-solid tumbling rolls.
 */
function rotateQuatByAxisAngle(
  m: MarbleEntity,
  ax: number,
  ay: number,
  az: number,
  angle: number
): void {
  const half = angle * 0.5;
  const s = Math.sin(half);
  const dqW = Math.cos(half);
  const dqX = ax * s;
  const dqY = ay * s;
  const dqZ = az * s;

  const nx = dqW * m.qx + dqX * m.qw + dqY * m.qz - dqZ * m.qy;
  const ny = dqW * m.qy - dqX * m.qz + dqY * m.qw + dqZ * m.qx;
  const nz = dqW * m.qz + dqX * m.qy - dqY * m.qx + dqZ * m.qw;
  const nw = dqW * m.qw - dqX * m.qx - dqY * m.qy - dqZ * m.qz;
  const len = Math.max(0.0001, Math.hypot(nx, ny, nz, nw));
  m.qx = nx / len;
  m.qy = ny / len;
  m.qz = nz / len;
  m.qw = nw / len;
}

export class MarbleRushPhysics {
  public readonly level: MarbleRushLevel;
  public readonly sampler: MarbleTrackSampler;
  private readonly callbacks: MarblePhysicsCallbacks;

  public marbles: MarbleEntity[] = [];
  public gems: MarbleGemRuntime[] = [];
  public sparks: MarbleSparkParticle[] = [];

  public countdownSec = 1.8;
  public phase: 'COUNTDOWN' | 'RACING' | 'FINISHED' = 'COUNTDOWN';
  public raceElapsedSec = 0;
  public humanBonusGemsEarned = 0;
  public ended = false;
  public humanPlace = 1;

  private steerInput = 0; // continuous [-1..+1]
  private accumulator = 0;
  private lastCountdownShown = 4;
  private finishedOrderCount = 0;
  public canSimulateBotTakeover = false;

  constructor(
    level: MarbleRushLevel,
    roster: Array<{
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
      aiSkill?: number;
    }>,
    callbacks: MarblePhysicsCallbacks
  ) {
    this.level = level;
    this.sampler = new MarbleTrackSampler(level);
    this.callbacks = callbacks;

    // Grid formation at start arch (clean stagger up to 6 lanes)
    const startOffsets = [
      { s: -1.8, d: -0.32 },
      { s: -1.8, d: 0.32 },
      { s: -4.2, d: -0.32 },
      { s: -4.2, d: 0.32 },
      { s: -6.6, d: -0.32 },
      { s: -6.6, d: 0.32 },
    ];

    roster.slice(0, 6).forEach((p, idx) => {
      const grid = startOffsets[idx % startOffsets.length];
      const startTotalS = grid.s;
      const wrappedS = this.sampler.wrapS(startTotalS);
      const wp = this.sampler.toWorldPoint(wrappedS, grid.d, MARBLE_RADIUS_M);

      this.marbles.push({
        id: p.id,
        name: p.name,
        avatarId: p.avatarId,
        colorIdx: p.colorIdx,
        colorHex: p.colorHex,
        accentHex: p.accentHex,
        isTeammate: p.isTeammate,
        teamName: p.teamName,
        isHuman: p.isHuman,
        isBot: p.isBot,
        totalS: startTotalS,
        s: wrappedS,
        d: grid.d,
        yOffset: 0,
        speed: 0,
        vd: 0,
        vy: 0,
        lap: 1,
        boostCharge: 35, // starter partial charge so first boost arrives fast
        boostActiveTimer: 0,
        vortexTimer: 0,
        splashTimer: 0,
        invulnTimer: 0,
        activeShortcutIdx: -1,
        shortcutProgress: 0,
        aiTargetD: grid.d,
        aiSkill: p.aiSkill ?? Math.max(0.45, Math.min(0.95, level.aiSkill + (idx % 3 - 1) * 0.04)),
        finished: false,
        finishTimeSec: null,
        worldX: wp.x,
        worldY: wp.y,
        worldZ: wp.z,
        qx: 0,
        qy: 0,
        qz: 0,
        qw: 1,
        isRemoteGhost: !p.isHuman && !p.isBot,
      });
    });

    // Place runtime gems cleanly along track surface
    for (const g of level.gems) {
      const s = g.sNorm * this.sampler.totalLength;
      const wp = this.sampler.toWorldPoint(s, g.d, MARBLE_RADIUS_M + 0.35);
      this.gems.push({
        id: g.id,
        s,
        d: g.d,
        collected: false,
        respawnLap: 1,
        x: wp.x,
        y: wp.y,
        z: wp.z,
      });
    }
  }

  public getHumanMarble(): MarbleEntity {
    return this.marbles.find((m) => m.isHuman) ?? this.marbles[0];
  }

  public setSteer(val: number): void {
    this.steerInput = clamp(val, -1, 1);
  }

  public applyTouchSteerDelta(deltaNormD: number, velocityHintPx = 0): void {
    if (this.phase !== 'RACING') return;
    const h = this.getHumanMarble();
    if (h.splashTimer > 0) return;
    const frame = this.sampler.sampleAtS(h.s);
    const limit = h.activeShortcutIdx >= 0 ? 1.04 : frame.unguarded ? 1.08 : 0.9;
    h.d = clamp(h.d + deltaNormD, -limit, limit);
    if (Math.abs(velocityHintPx) > 0.4) {
      h.vd = clamp(velocityHintPx * 0.08, -2.2, 2.2);
    }
  }

  public triggerHumanBoost(): boolean {
    if (this.phase !== 'RACING') return false;
    const h = this.getHumanMarble();
    if (h.splashTimer > 0 || h.boostActiveTimer > 0 || h.boostCharge < 50) return false;
    const duration = h.boostCharge >= 95 ? 1.9 : 1.45;
    h.boostActiveTimer = duration;
    h.boostCharge = 0;
    this.callbacks.onBoostWhoosh();
    this.spawnSparks(h.worldX, h.worldY, h.worldZ, 0xfde047, 16);
    return true;
  }

  public getSortedStandings(): MarbleEntity[] {
    return [...this.marbles].sort((a, b) => {
      if (a.finished && b.finished) {
        return (a.finishTimeSec ?? 999) - (b.finishTimeSec ?? 999);
      }
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalS - a.totalS;
    });
  }

  public getHumanRank(): number {
    const human = this.getHumanMarble();
    const idx = this.getSortedStandings().findIndex((m) => m.id === human.id);
    return idx >= 0 ? idx + 1 : 1;
  }

  public setRoomBotTakeoverState(
    botControlledIds: Set<string>,
    isEffectiveHost: boolean
  ): void {
    this.canSimulateBotTakeover = isEffectiveHost;
    for (const m of this.marbles) {
      if (m.isHuman || m.isBot) continue;
      const isTakeover = botControlledIds.has(m.id);
      m.isBotControlled = isTakeover;
      m.isRemoteGhost = !(isTakeover && isEffectiveHost);
      if (isTakeover) {
        m.aiSkill = 0.68;
      }
    }
  }

  public applyRemotePackets(packets: Record<string, MarblePlayerPacket>, selfId: string): void {
    for (const pkt of Object.values(packets)) {
      if (pkt.playerId === selfId) continue;
      const m = this.marbles.find((x) => x.id === pkt.playerId);
      if (!m) continue;
      if (m.isBotControlled && this.canSimulateBotTakeover) continue;
      m.isRemoteGhost = true;
      m.totalS = pkt.lap * this.sampler.totalLength + pkt.s - this.sampler.totalLength;
      m.s = pkt.s;
      m.d = pkt.d;
      m.yOffset = pkt.y;
      m.speed = pkt.speed;
      m.lap = pkt.lap;
      m.boostActiveTimer = pkt.boosting ? 0.25 : 0;
      if (pkt.finished && !m.finished) {
        m.finished = true;
        m.finishTimeSec = pkt.finishTimeSec ?? this.raceElapsedSec;
      }
    }
  }

  public exportMarblePacket(m: MarbleEntity): MarblePlayerPacket {
    return {
      playerId: m.id,
      name: m.name,
      avatarId: m.avatarId,
      colorIdx: m.colorIdx,
      s: m.s,
      d: m.d,
      y: m.yOffset,
      speed: m.speed,
      boosting: m.boostActiveTimer > 0,
      lap: m.lap,
      finished: m.finished,
      finishTimeSec: m.finishTimeSec ?? undefined,
      updatedAt: Date.now(),
    };
  }

  public exportHumanPacket(): MarblePlayerPacket {
    return this.exportMarblePacket(this.getHumanMarble());
  }

  public step(rawDtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.001, rawDtSec));
    this.accumulator += dt;
    while (this.accumulator >= STEP_DT) {
      this.fixedStep(STEP_DT);
      this.accumulator -= STEP_DT;
    }
  }

  private fixedStep(dt: number): void {
    // 1. Update Sparks continuously
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.vy -= 9.5 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;
      sp.life -= dt;
      if (sp.life <= 0) this.sparks.splice(i, 1);
    }

    if (this.phase === 'COUNTDOWN') {
      this.countdownSec = Math.max(0, this.countdownSec - dt);
      const bucket = this.countdownSec > 1.2 ? 3 : this.countdownSec > 0.6 ? 2 : this.countdownSec > 0.02 ? 1 : 0;
      if (bucket !== this.lastCountdownShown && bucket <= 3) {
        this.lastCountdownShown = bucket;
        this.callbacks.onCountdownTick(bucket as 3 | 2 | 1 | 0);
      }
      if (this.countdownSec <= 0) {
        this.phase = 'RACING';
      }
      return;
    }

    if (this.phase !== 'RACING') return;

    this.raceElapsedSec += dt;
    const totalLen = this.sampler.totalLength;
    const raceFinishS = totalLen * this.level.laps;
    const halfW = this.level.trackWidthM * 0.5;
    const human = this.getHumanMarble();

    // 2. Step each marble along spline / bamboo shortcut chord
    for (const m of this.marbles) {
      if (m.invulnTimer > 0) m.invulnTimer = Math.max(0, m.invulnTimer - dt);
      if (m.boostActiveTimer > 0) m.boostActiveTimer = Math.max(0, m.boostActiveTimer - dt);
      if (m.vortexTimer > 0) m.vortexTimer = Math.max(0, m.vortexTimer - dt);

      // Remote network friend marbles interpolate position smoothly
      if (m.isRemoteGhost) {
        const wp = this.sampler.toWorldPoint(m.s, m.d, MARBLE_RADIUS_M + m.yOffset);
        m.worldX += (wp.x - m.worldX) * 0.35;
        m.worldY += (wp.y - m.worldY) * 0.35;
        m.worldZ += (wp.z - m.worldZ) * 0.35;
        rotateQuatByAxisAngle(m, wp.frame.rx, wp.frame.ry, wp.frame.rz, (m.speed * dt) / MARBLE_RADIUS_M);
        continue;
      }

      // Splash water recovery pause
      if (m.splashTimer > 0) {
        m.splashTimer = Math.max(0, m.splashTimer - dt);
        m.yOffset -= 9 * dt;
        if (m.splashTimer <= 0) {
          m.d = 0;
          m.vd = 0;
          m.yOffset = 0.2;
          m.vy = 0;
          m.speed = 15;
          m.invulnTimer = 1.25;
          m.activeShortcutIdx = -1;
        }
        const wp = this.sampler.toWorldPoint(m.s, m.d, MARBLE_RADIUS_M + m.yOffset);
        m.worldX = wp.x;
        m.worldY = wp.y;
        m.worldZ = wp.z;
        continue;
      }

      if (m.finished) {
        // Gentle coast past finish arch
        m.speed = Math.max(10, m.speed * Math.pow(0.55, dt));
        m.totalS += m.speed * dt;
        m.s = this.sampler.wrapS(m.totalS);
        const wp = this.sampler.toWorldPoint(m.s, m.d, MARBLE_RADIUS_M);
        m.worldX = wp.x;
        m.worldY = wp.y;
        m.worldZ = wp.z;
        rotateQuatByAxisAngle(m, wp.frame.rx, wp.frame.ry, wp.frame.rz, (m.speed * dt) / MARBLE_RADIUS_M);
        continue;
      }

      // Determine steering input [-1..+1] (Human vs Courtyard Challenger)
      let steer = 0;
      if (m.isHuman) {
        steer = this.steerInput;
      } else {
        steer = this.computeBotSteer(m);
      }

      // Passive Boost Charge Gain when rolling cleanly
      if (m.boostActiveTimer <= 0) {
        m.boostCharge = Math.min(100, m.boostCharge + 7.5 * dt);
      }

      // Check Bamboo Shortcut Bridge traversal
      if (m.activeShortcutIdx >= 0) {
        const sc = this.sampler.shortcuts[m.activeShortcutIdx];
        if (sc) {
          this.stepOnShortcut(m, sc, steer, dt);
          continue;
        } else {
          m.activeShortcutIdx = -1;
        }
      }

      const frame = this.sampler.sampleAtS(m.s);

      // Compute target cruise speed with downhill gravity & balanced rubber-banding
      let targetSpeed = BASE_TARGET_SPEED + Math.min(5, this.level.level * 0.045);
      if (m.isBot || m.isBotControlled) {
        const gapToHuman = human.totalS - m.totalS;
        const rubberBand = clamp(gapToHuman * 0.09, -2.8, 3.2);
        targetSpeed = targetSpeed * (0.85 + (m.aiSkill - 0.5) * 0.28) + rubberBand;
        if (m.boostCharge >= 95 && m.s > 20 && Math.random() < (0.015 + m.aiSkill * 0.05)) {
          m.boostActiveTimer = 1.45;
          m.boostCharge = 0;
        }
      }
      if (m.vortexTimer > 0) targetSpeed *= VORTEX_MULT;
      if (m.boostActiveTimer > 0) targetSpeed = Math.max(targetSpeed * BOOST_MULT, 36.5);

      const accelRate = m.boostActiveTimer > 0 || m.vortexTimer > 0 ? 34 : 18;
      if (m.speed < targetSpeed) {
        m.speed = Math.min(targetSpeed, m.speed + accelRate * dt);
      } else {
        m.speed = Math.max(targetSpeed, m.speed - 11 * dt);
      }

      // Realistic elevation slope acceleration/pull (-tangent.y * g_proj)
      const slopeBoost = -frame.ty * 19.5;
      m.speed = clamp(m.speed + slopeBoost * dt, 10, 44);

      // Lateral acceleration: steering + outward centrifugal curve drift + banking pull
      const centrifugal = frame.curvature * m.speed * m.speed * 0.011;
      const lateralAccel = steer * 4.4 + centrifugal - Math.sin(frame.bankingRad) * 1.65;
      m.vd = clamp(m.vd * Math.pow(0.06, dt) + lateralAccel * dt * 2.4, -2.5, 2.5);
      m.d += m.vd * dt;

      // Advance longitudinal distance along closed track
      const ds = m.speed * dt;
      m.totalS += ds;
      m.s = this.sampler.wrapS(m.totalS);

      // Check Shortcut Bridge Entry on unguarded inner bends
      for (let idx = 0; idx < this.sampler.shortcuts.length; idx++) {
        const sc = this.sampler.shortcuts[idx];
        const sDist = wrapDeltaS(m.s, sc.startS, totalLen);
        if (
          Math.abs(sDist) < 3.4 &&
          m.d * sc.spec.side > 0.65 &&
          m.d * sc.spec.side <= 1.15
        ) {
          m.activeShortcutIdx = idx;
          m.shortcutProgress = 0;
          break;
        }
      }

      // Guardrail collision vs Unguarded Fall into garden water mist
      if (m.activeShortcutIdx < 0) {
        if (!frame.unguarded) {
          if (m.d < -0.9) {
            m.d = -0.9;
            m.vd = Math.abs(m.vd) * 0.52;
            if (m.isHuman) this.callbacks.onClack(0.35);
          } else if (m.d > 0.9) {
            m.d = 0.9;
            m.vd = -Math.abs(m.vd) * 0.52;
            if (m.isHuman) this.callbacks.onClack(0.35);
          }
        } else if (Math.abs(m.d) > 1.06 && m.invulnTimer <= 0) {
          m.splashTimer = 0.65;
          m.vy = -2;
          if (m.isHuman) this.callbacks.onWaterSplash();
          this.spawnSparks(m.worldX, m.worldY, m.worldZ, 0x7dd3fc, 16);
          continue;
        } else {
          m.d = clamp(m.d, -1.04, 1.04);
        }
      }

      // Water Boost Vortex Check
      for (const v of this.level.vortexes) {
        const vs = v.sNorm * totalLen;
        if (Math.abs(wrapDeltaS(m.s, vs, totalLen)) < 2.6 && Math.abs(m.d - v.dCenter) < v.radiusNorm + 0.16) {
          if (m.vortexTimer <= 1.2) {
            m.vortexTimer = 1.65;
            m.speed = Math.max(m.speed + 8, 34);
            m.boostCharge = Math.min(100, m.boostCharge + 22);
            if (m.isHuman) this.callbacks.onBoostWhoosh();
            this.spawnSparks(m.worldX, m.worldY, m.worldZ, 0x2dd4bf, 18);
          }
        }
      }

      // Carved Sandstone Pillar Bollard Collision (supports dynamic bollard_slalom weaving)
      for (let oi = 0; oi < this.level.obstacles.length; oi++) {
        const ob = this.level.obstacles[oi];
        const dynD = getDynamicObstacleD(
          ob,
          oi,
          this.level.bollardSlalomAmp ?? 0,
          this.raceElapsedSec
        );
        const os = ob.sNorm * totalLen;
        const dS = wrapDeltaS(m.s, os, totalLen);
        const dLat = (m.d - dynD) * halfW;
        const dist = Math.hypot(dS, dLat);
        const minDist = ob.radiusM + MARBLE_RADIUS_M;
        if (dist < minDist && dist > 0.001) {
          const nx = dS / dist;
          const nz = dLat / dist;
          m.totalS += nx * (minDist - dist);
          m.s = this.sampler.wrapS(m.totalS);
          m.d += (nz * (minDist - dist)) / halfW;
          m.speed *= 0.86;
          m.vd += nz * 1.4;
          if (m.isHuman) this.callbacks.onClack(0.75);
          this.spawnSparks(m.worldX, m.worldY, m.worldZ, 0xfef08a, 10);
        }
      }

      // Collect Floating 3D Emerald Track Gems
      for (const g of this.gems) {
        if (g.collected && g.respawnLap <= m.lap) {
          // Gems regenerate once per lap for sustained racing reward
        }
        if (!g.collected) {
          const dS = Math.abs(wrapDeltaS(m.s, g.s, totalLen));
          const dLat = Math.abs(m.d - g.d) * halfW;
          if (dS < 2.0 && dLat < 1.35) {
            g.collected = true;
            g.respawnLap = m.lap + 1;
            m.boostCharge = Math.min(100, m.boostCharge + 12);
            if (m.isHuman) {
              this.humanBonusGemsEarned = Math.min(
                MAX_TRACK_GEM_BONUS,
                this.humanBonusGemsEarned + 1
              );
              this.callbacks.onGemCollect();
              this.spawnSparks(g.x, g.y, g.z, 0x34d399, 12);
            }
          }
        }
      }

      // Update world coordinates & real 3D rolling quaternion
      const wp = this.sampler.toWorldPoint(m.s, m.d, MARBLE_RADIUS_M + m.yOffset);
      m.worldX = wp.x;
      m.worldY = wp.y;
      m.worldZ = wp.z;

      const rollAngle = ds / MARBLE_RADIUS_M;
      rotateQuatByAxisAngle(m, wp.frame.rx, wp.frame.ry, wp.frame.rz, rollAngle);
      const bankTilt = (m.vd * halfW * dt) / MARBLE_RADIUS_M;
      rotateQuatByAxisAngle(m, wp.frame.tx, wp.frame.ty, wp.frame.tz, -bankTilt);

      // Emit golden molten trail sparks when boosting
      if ((m.boostActiveTimer > 0 || m.vortexTimer > 0) && Math.random() < 0.72) {
        this.spawnSparks(
          m.worldX - wp.frame.tx * 0.4,
          m.worldY - 0.2,
          m.worldZ - wp.frame.tz * 0.4,
          m.vortexTimer > 0 ? 0x2dd4bf : 0xfde047,
          2
        );
      }

      // Check Lap Progression & Regenerate Collectibles cleanly
      const newLap = Math.max(1, 1 + Math.floor(Math.max(0, m.totalS) / totalLen));
      if (newLap > m.lap && m.totalS < raceFinishS) {
        m.lap = newLap;
        if (m.isHuman) {
          this.callbacks.onLapChime(newLap);
          for (const g of this.gems) {
            if (g.collected && g.respawnLap <= newLap) g.collected = false;
          }
        }
      }

      // Check Race Finish
      if (m.totalS >= raceFinishS && !m.finished) {
        m.finished = true;
        m.finishTimeSec = this.raceElapsedSec;
        this.finishedOrderCount += 1;
        if (m.isHuman && !this.ended) {
          this.ended = true;
          this.phase = 'FINISHED';
          this.humanPlace = this.finishedOrderCount;
          this.callbacks.onFinish(this.humanPlace, this.raceElapsedSec);
        }
      }
    }

    // 3. Real Glass-on-Glass Marble Elastic Collisions
    for (let i = 0; i < this.marbles.length; i++) {
      const a = this.marbles[i];
      if (a.splashTimer > 0 || a.activeShortcutIdx >= 0) continue;
      for (let j = i + 1; j < this.marbles.length; j++) {
        const b = this.marbles[j];
        if (b.splashTimer > 0 || b.activeShortcutIdx >= 0) continue;
        const dx = b.worldX - a.worldX;
        const dy = b.worldY - a.worldY;
        const dz = b.worldZ - a.worldZ;
        const dist = Math.hypot(dx, dy, dz);
        const minDist = MARBLE_RADIUS_M * 2;
        if (dist < minDist && dist > 0.001) {
          const frame = this.sampler.sampleAtS(a.s);
          const sep = (minDist - dist) * 0.55;
          const nx = dx / dist;
          const nz = dz / dist;
          const latDot = nx * frame.rx + nz * frame.rz;
          const longDot = nx * frame.tx + nz * frame.tz;

          a.d -= (latDot * sep) / halfW;
          b.d += (latDot * sep) / halfW;
          a.totalS -= longDot * sep;
          b.totalS += longDot * sep;
          a.s = this.sampler.wrapS(a.totalS);
          b.s = this.sampler.wrapS(b.totalS);

          const speedDiff = a.speed - b.speed;
          a.speed -= speedDiff * 0.35;
          b.speed += speedDiff * 0.35;
          a.vd -= latDot * 1.1;
          b.vd += latDot * 1.1;

          if (a.isHuman || b.isHuman) {
            this.callbacks.onClack(Math.min(1, Math.abs(speedDiff) * 0.12 + 0.45));
            this.spawnSparks(
              (a.worldX + b.worldX) * 0.5,
              (a.worldY + b.worldY) * 0.5,
              (a.worldZ + b.worldZ) * 0.5,
              0xffffff,
              8
            );
          }
        }
      }
    }
  }

  private stepOnShortcut(
    m: MarbleEntity,
    sc: ShortcutGeometry,
    steer: number,
    dt: number
  ): void {
    m.speed = Math.max(m.speed, 26);
    if (m.boostActiveTimer > 0) m.speed = 36;
    const ds = m.speed * dt;
    m.shortcutProgress += ds / sc.chordLengthM;

    const dx = sc.bx - sc.ax;
    const dy = sc.by - sc.ay;
    const dz = sc.bz - sc.az;
    const len = Math.max(0.01, sc.chordLengthM);
    const tx = dx / len;
    const tz = dz / len;
    const rx = -tz;
    const rz = tx;
    const rLen = Math.max(0.001, Math.hypot(rx, rz));

    m.vd = clamp(m.vd * 0.92 + steer * dt * 2.2, -1.6, 1.6);
    m.d += m.vd * dt * 0.45;
    if (Math.abs(m.d - sc.spec.side * 0.85) > 0.42 && m.invulnTimer <= 0) {
      m.activeShortcutIdx = -1;
      m.splashTimer = 0.65;
      if (m.isHuman) this.callbacks.onWaterSplash();
      return;
    }

    const p = clamp(m.shortcutProgress, 0, 1);
    const latOffset = (m.d - sc.spec.side * 0.85) * 1.8;
    m.worldX = sc.ax + dx * p + (rx / rLen) * latOffset;
    m.worldY = sc.ay + dy * p + MARBLE_RADIUS_M;
    m.worldZ = sc.az + dz * p + (rz / rLen) * latOffset;
    rotateQuatByAxisAngle(m, rx / rLen, 0, rz / rLen, ds / MARBLE_RADIUS_M);

    if (m.shortcutProgress >= 1) {
      // Rejoin main track at endS skipping the outer curve arc length!
      const mainArcSkipped = wrapDeltaS(sc.endS, sc.startS, this.sampler.totalLength);
      m.totalS += Math.max(sc.chordLengthM, mainArcSkipped);
      m.s = this.sampler.wrapS(m.totalS);
      m.d = sc.spec.side * 0.72;
      m.activeShortcutIdx = -1;
      if (m.isHuman) {
        m.boostCharge = Math.min(100, m.boostCharge + 15);
        this.callbacks.onGemCollect();
      }
    }
  }

  private computeBotSteer(m: MarbleEntity): number {
    const totalLen = this.sampler.totalLength;
    let desiredD = 0;

    // Look 18m ahead for closest boost vortex
    let foundTarget = false;
    for (const v of this.level.vortexes) {
      const vs = v.sNorm * totalLen;
      const ahead = wrapDeltaS(vs, m.s, totalLen);
      if (ahead > 2 && ahead < 24 && m.aiSkill > 0.56) {
        desiredD = v.dCenter;
        foundTarget = true;
        break;
      }
    }

    if (!foundTarget) {
      desiredD = Math.sin(m.s * 0.045 + m.colorIdx * 2.1) * 0.35;
    }

    // Dodge sandstone pillars cleanly
    for (let oi = 0; oi < this.level.obstacles.length; oi++) {
      const ob = this.level.obstacles[oi];
      const dynD = getDynamicObstacleD(
        ob,
        oi,
        this.level.bollardSlalomAmp ?? 0,
        this.raceElapsedSec
      );
      const os = ob.sNorm * totalLen;
      const ahead = wrapDeltaS(os, m.s, totalLen);
      if (ahead > 0 && ahead < 18 && Math.abs(dynD - desiredD) < 0.45) {
        desiredD = dynD >= 0 ? -0.58 : 0.58;
      }
    }

    return clamp((desiredD - m.d) * 2.4 * m.aiSkill, -0.95, 0.95);
  }

  private spawnSparks(
    x: number,
    y: number,
    z: number,
    color: number,
    count: number
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 5.5;
      this.sparks.push({
        x,
        y: y + 0.1,
        z,
        vx: Math.cos(ang) * spd,
        vy: 1.5 + Math.random() * 4.2,
        vz: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.55,
        color,
        size: 0.11 + Math.random() * 0.08,
      });
    }
  }
}
