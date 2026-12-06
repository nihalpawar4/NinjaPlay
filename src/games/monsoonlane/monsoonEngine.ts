import {
  AvatarId,
  HeroId,
  MonsoonBoatSpec,
  MonsoonCoinSpec,
  MonsoonKiteSpec,
  MonsoonLaneLevel,
  MonsoonPlatformSpec,
  MonsoonPlayerPacket,
  MonsoonPuddleSpec,
  MonsoonSeesawSpec,
  RivalModeConfig,
} from '../../types/game';
import { getRivalMeta } from '../../data/rivals';

export const MONSOON_GRAVITY = 1580;
export const MONSOON_RUN_SPEED = 252;
export const MONSOON_JUMP_VY = -562;
export const MONSOON_DOUBLE_JUMP_VY = -518;
export const MONSOON_SEESAW_VY = -812; // 1.445x standard jump
const COYOTE_SEC = 0.115;
const JUMP_BUFFER_SEC = 0.125;
const STEP_DT = 1 / 60;

export interface MonsoonPlatformRuntime extends MonsoonPlatformSpec {
  state: 'solid' | 'wobble' | 'fallen';
  stateTimer: number;
  shakeOffsetY: number;
}

export interface MonsoonBoatRuntime extends MonsoonBoatSpec {
  x: number;
  prevX: number;
  dir: 1 | -1;
  dipOffset: number;
  bobPhase: number;
}

export interface MonsoonSeesawRuntime extends MonsoonSeesawSpec {
  tiltRad: number;
  targetTiltRad: number;
  cooldownSec: number;
}

export interface MonsoonCoinRuntime extends MonsoonCoinSpec {
  collected: boolean;
  phase: number;
}

export interface MonsoonKiteRuntime extends MonsoonKiteSpec {
  rescued: boolean;
  releaseElapsed: number;
  flyX: number;
  flyY: number;
  flutterPhase: number;
}

export interface MonsoonRaindrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

export interface MonsoonPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  size: number;
  shade: string;
}

export interface MonsoonParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

export interface MonsoonRingEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  color: string;
}

export interface MonsoonGhostRival {
  playerId: string;
  name: string;
  heroId: HeroId;
  avatarId: AvatarId;
  spriteSrc?: string;
  colorHex?: string;
  accentHex?: string;
  isTeammate?: boolean;
  teamName?: 'GOLD' | 'EMERALD' | null;
  isBotControlled?: boolean;
  botClimbProgress?: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: 1 | -1;
  kitesRescued: number;
  progressPct: number;
  finished: boolean;
}

export interface HeroBreadcrumb {
  t: number;
  x: number;
  y: number;
  facing: 1 | -1;
  grounded: boolean;
}

export interface MonsoonHeroState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpsUsed: number;
  canCutJump: boolean;
  runPhase: number;
  lastStepSign: number;
  scaleX: number;
  scaleY: number;
  anticipationTimer: number;
  leanRad: number;
  invulnTimer: number;
  ridingBoatId: string | null;
  lastSafeX: number;
  lastSafeY: number;
  highestY: number;
}

export interface MonsoonPetState {
  x: number;
  y: number;
  facing: 1 | -1;
  hopTimer: number;
  hopHeight: number;
  celebrationTimer: number;
  idlePhase: number;
}

export interface MonsoonEngineCallbacks {
  onJump: (x: number, y: number) => void;
  onDoubleJump: (x: number, y: number) => void;
  onSeesawBounce: (x: number, y: number) => void;
  onCoinCollect: (x: number, y: number, value: number) => void;
  onKiteRescue: (x: number, y: number, isFinal: boolean) => void;
  onWaterSplash: (x: number, y: number) => void;
  onFinish: (victory: boolean) => void;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function approach(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

export class MonsoonLaneEngine {
  public readonly level: MonsoonLaneLevel;
  private readonly callbacks: MonsoonEngineCallbacks;

  public hero: MonsoonHeroState;
  public pet: MonsoonPetState;
  public platforms: MonsoonPlatformRuntime[] = [];
  public seesaws: MonsoonSeesawRuntime[] = [];
  public puddles: MonsoonPuddleSpec[] = [];
  public boats: MonsoonBoatRuntime[] = [];
  public coins: MonsoonCoinRuntime[] = [];
  public kites: MonsoonKiteRuntime[] = [];
  public ghosts: Map<string, MonsoonGhostRival> = new Map();

  public particles: MonsoonParticle[] = [];
  public rings: MonsoonRingEffect[] = [];
  public raindrops: MonsoonRaindrop[] = [];
  public petals: MonsoonPetal[] = [];

  public cameraX: number;
  public cameraY: number;
  public elapsedSec = 0;
  public remainingSec: number;
  public livesRemaining = 3;
  public coinsCollected = 0;
  public kitesRescued = 0;
  public victory = false;
  public ended = false;
  public endReason: 'all_kites' | 'time_up' | 'no_lives' | 'rival_won' | null = null;
  public isRoomMode = false;
  public selfIdentity: {
    colorHex: string;
    accentHex: string;
    label: string;
    teamName?: 'GOLD' | 'EMERALD' | null;
  } | null = null;

  private winCinematicTimer = -1;
  private accumulator = 0;
  private moveDirInput: -1 | 0 | 1 = 0;
  private jumpHeld = false;
  private trailHistory: HeroBreadcrumb[] = [];
  private viewW = 390;
  private viewH = 780;
  private summitY: number;
  private rivalConfig: RivalModeConfig | null = null;
  private rivalProgress = 0;
  private rivalPath: Array<{ x: number; y: number }> = [];
  private climbPath: Array<{ x: number; y: number }> = [];
  public canSimulateBotTakeover = false;
  private allowedRoomPlayerIds: Set<string> | null = null;

  constructor(
    level: MonsoonLaneLevel,
    callbacks: MonsoonEngineCallbacks,
    rivalMode?: RivalModeConfig | null
  ) {
    this.level = level;
    this.callbacks = callbacks;
    this.remainingSec = level.timeLimitSec;
    this.rivalConfig = rivalMode ?? null;

    this.hero = {
      x: level.spawnX,
      y: level.spawnY,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: true,
      coyoteTimer: COYOTE_SEC,
      jumpBufferTimer: 0,
      jumpsUsed: 0,
      canCutJump: false,
      runPhase: 0,
      lastStepSign: 1,
      scaleX: 1,
      scaleY: 1,
      anticipationTimer: 0,
      leanRad: 0,
      invulnTimer: 0,
      ridingBoatId: null,
      lastSafeX: level.spawnX,
      lastSafeY: level.spawnY,
      highestY: level.spawnY,
    };

    this.pet = {
      x: Math.max(28, level.spawnX - 38),
      y: level.spawnY,
      facing: 1,
      hopTimer: 0,
      hopHeight: 0,
      celebrationTimer: 0,
      idlePhase: 0,
    };

    for (let i = 0; i < 12; i++) {
      this.trailHistory.push({
        t: -i * 0.03,
        x: level.spawnX,
        y: level.spawnY,
        facing: 1,
        grounded: true,
      });
    }

    this.platforms = level.platforms.map((p) => ({
      ...p,
      state: 'solid',
      stateTimer: 0,
      shakeOffsetY: 0,
    }));

    this.seesaws = level.seesaws.map((s) => ({
      ...s,
      tiltRad: -0.18,
      targetTiltRad: -0.18,
      cooldownSec: 0,
    }));

    this.puddles = level.puddles.map((p) => ({ ...p }));

    this.boats = level.boats.map((b, idx) => ({
      ...b,
      x: b.startX,
      prevX: b.startX,
      dir: idx % 2 === 0 ? 1 : -1,
      dipOffset: 0,
      bobPhase: idx * 1.4,
    }));

    this.coins = level.coins.map((c, idx) => ({
      ...c,
      collected: false,
      phase: idx * 0.55,
    }));

    this.kites = level.kites.map((k, idx) => ({
      ...k,
      rescued: false,
      releaseElapsed: 0,
      flyX: k.x,
      flyY: k.y,
      flutterPhase: idx * 1.1,
    }));

    this.summitY =
      this.kites.length > 0
        ? Math.min(...this.kites.map((k) => k.y))
        : level.courseTopY + 180;

    const sortedSteps = [...level.platforms]
      .sort((a, b) => b.y - a.y)
      .filter((p) => p.y < level.groundY - 12);
    const topKite =
      level.kites.length > 0
        ? [...level.kites].sort((a, b) => a.y - b.y)[0]
        : { x: level.spawnX, y: this.summitY };
    this.climbPath = [
      { x: level.spawnX + 18, y: level.spawnY },
      ...sortedSteps.map((p) => ({ x: p.x + p.w * 0.5, y: p.y })),
      { x: topKite.x, y: topKite.y + 18 },
    ];

    if (this.rivalConfig) {
      this.rivalPath = this.climbPath;
      const meta = getRivalMeta(this.rivalConfig.rivalId);
      this.ghosts.set(`rival_${this.rivalConfig.rivalId}`, {
        playerId: `rival_${this.rivalConfig.rivalId}`,
        name: this.rivalConfig.name,
        heroId: 'kaze',
        avatarId: meta.avatarId,
        spriteSrc: this.rivalConfig.portrait,
        x: level.spawnX + 18,
        y: level.spawnY,
        targetX: level.spawnX + 18,
        targetY: level.spawnY,
        facing: 1,
        kitesRescued: 0,
        progressPct: 0,
        finished: false,
      });
    }

    this.cameraX = clamp(level.spawnX - 195, 0, Math.max(0, level.courseWidth - 390));
    this.cameraY = level.spawnY - 520;

    // Seed atmospheric rain & bougainvillea petals across viewport
    for (let i = 0; i < 58; i++) {
      this.raindrops.push({
        x: Math.random() * 480,
        y: Math.random() * 900,
        len: 14 + Math.random() * 14,
        speed: 520 + Math.random() * 240,
        alpha: 0.18 + Math.random() * 0.28,
      });
    }

    const petalShades = ['#F472B6', '#EC4899', '#FB7185', '#FBCFE8'];
    for (let i = 0; i < 12; i++) {
      this.petals.push({
        x: Math.random() * 460,
        y: Math.random() * 900,
        vx: 14 + Math.random() * 24,
        vy: 38 + Math.random() * 28,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 3.5,
        size: 3.5 + Math.random() * 3.5,
        shade: petalShades[i % petalShades.length],
      });
    }
  }

  public setViewportSize(w: number, h: number): void {
    this.viewW = Math.max(280, w);
    this.viewH = Math.max(420, h);
  }

  public setMoveDirection(dir: -1 | 0 | 1): void {
    this.moveDirInput = dir;
  }

  public pressJump(): void {
    if (this.ended || this.winCinematicTimer >= 0) return;
    this.jumpHeld = true;
    this.hero.jumpBufferTimer = JUMP_BUFFER_SEC;
  }

  public releaseJump(): void {
    this.jumpHeld = false;
    if (this.hero.canCutJump && this.hero.vy < -185) {
      this.hero.vy = Math.max(this.hero.vy * 0.55, -240);
      this.hero.canCutJump = false;
    }
  }

  public getProgressPct(): number {
    if (this.kites.length > 0 && this.kitesRescued >= this.kites.length) return 100;
    const span = Math.max(120, this.level.groundY - this.summitY);
    const heightProgress = clamp(((this.level.groundY - this.hero.highestY) / span) * 100, 0, 96);
    const kiteBonus = this.kites.length > 0 ? (this.kitesRescued / this.kites.length) * 100 : 0;
    return Math.round(Math.max(heightProgress, kiteBonus));
  }

  public getRivalProgressPct(): number {
    return Math.round(clamp(this.rivalProgress * 100, 0, 100));
  }

  private samplePathPosition(
    path: Array<{ x: number; y: number }>,
    progress01: number
  ): { x: number; y: number; facing: 1 | -1 } | null {
    if (path.length < 2) return null;
    const segCount = path.length - 1;
    const scaled = clamp(progress01, 0, 1) * segCount;
    const idx = Math.min(segCount - 1, Math.floor(scaled));
    const localT = scaled - idx;
    const pA = path[idx];
    const pB = path[idx + 1];
    const hopArc = Math.sin(localT * Math.PI) * 28;
    return {
      x: pA.x + (pB.x - pA.x) * localT,
      y: pA.y + (pB.y - pA.y) * localT - hopArc,
      facing: pB.x >= pA.x ? 1 : -1,
    };
  }

  private stepRivalGhost(dt: number): void {
    if (!this.rivalConfig || this.rivalPath.length < 2) return;
    const courseSec = Math.max(
      14,
      this.level.timeLimitSec * (1.22 - this.rivalConfig.skillFactor * 0.58)
    );
    this.rivalProgress = Math.min(1, this.rivalProgress + dt / courseSec);
    const pos = this.samplePathPosition(this.rivalPath, this.rivalProgress);
    const gid = `rival_${this.rivalConfig.rivalId}`;
    const ghost = this.ghosts.get(gid);
    if (ghost && pos) {
      ghost.facing = pos.facing;
      ghost.targetX = pos.x;
      ghost.targetY = pos.y;
      ghost.x = pos.x;
      ghost.y = pos.y;
      ghost.progressPct = Math.round(this.rivalProgress * 100);
      ghost.finished = this.rivalProgress >= 1;
    }
    if (this.rivalProgress >= 1 && !this.ended && this.winCinematicTimer < 0) {
      this.forceExternalFinish(false);
    }
  }

  private stepRoomBotTakeovers(dt: number): void {
    if (!this.isRoomMode || !this.canSimulateBotTakeover || this.climbPath.length < 2) return;
    const courseSec = Math.max(16, this.level.timeLimitSec * 0.85);
    this.ghosts.forEach((g) => {
      if (!g.isBotControlled || g.finished) return;
      const curProg = g.botClimbProgress ?? clamp(g.progressPct / 100, 0, 1);
      const nextProg = Math.min(1, curProg + dt / courseSec);
      g.botClimbProgress = nextProg;
      const pos = this.samplePathPosition(this.climbPath, nextProg);
      if (pos) {
        g.facing = pos.facing;
        g.targetX = pos.x;
        g.targetY = pos.y;
        g.x = pos.x;
        g.y = pos.y;
      }
      g.progressPct = Math.round(nextProg * 100);
      g.kitesRescued =
        nextProg >= 1
          ? this.kites.length
          : Math.min(this.kites.length, Math.floor(nextProg * this.kites.length));
      g.finished = nextProg >= 1;
    });
  }

  public exportGhostPacket(g: MonsoonGhostRival): MonsoonPlayerPacket {
    return {
      playerId: g.playerId,
      name: g.name,
      heroId: g.heroId,
      avatarId: g.avatarId,
      x: Math.round(g.x),
      y: Math.round(g.y),
      vx: 0,
      vy: 0,
      facing: g.facing,
      kitesRescued: g.kitesRescued,
      totalKites: this.kites.length,
      coinsCollected: 0,
      progressPct: g.progressPct,
      finished: g.finished,
      updatedAt: Date.now(),
    };
  }

  public exportPacket(playerId: string, name: string, heroId: HeroId, avatarId: AvatarId): MonsoonPlayerPacket {
    return {
      playerId,
      name,
      heroId,
      avatarId,
      x: Math.round(this.hero.x),
      y: Math.round(this.hero.y),
      vx: Math.round(this.hero.vx),
      vy: Math.round(this.hero.vy),
      facing: this.hero.facing,
      kitesRescued: this.kitesRescued,
      totalKites: this.kites.length,
      coinsCollected: this.coinsCollected,
      progressPct: this.getProgressPct(),
      finished: this.victory,
      updatedAt: Date.now(),
    };
  }

  /**
   * Registers the exact deterministic room participants so ONLY real joined
   * friends appear with distinct assigned colors/teams (zero filler/rival bots).
   */
  public setRoomRoster(
    participants: Array<{
      playerId: string;
      name: string;
      heroId: HeroId;
      avatarId: AvatarId;
      colorHex: string;
      accentHex: string;
      isTeammate?: boolean;
      teamName?: 'GOLD' | 'EMERALD' | null;
      isBotControlled?: boolean;
    }>,
    selfId: string,
    selfMeta?: {
      colorHex: string;
      accentHex: string;
      label: string;
      teamName?: 'GOLD' | 'EMERALD' | null;
    } | null,
    isEffectiveHost = false
  ): void {
    this.isRoomMode = true;
    this.rivalConfig = null;
    this.rivalPath = [];
    this.selfIdentity = selfMeta ?? null;
    this.canSimulateBotTakeover = isEffectiveHost;
    this.allowedRoomPlayerIds = new Set(participants.map((p) => p.playerId));

    for (const existingId of Array.from(this.ghosts.keys())) {
      if (existingId === selfId || !this.allowedRoomPlayerIds.has(existingId)) {
        this.ghosts.delete(existingId);
      }
    }

    let remoteSlot = 0;
    for (const p of participants) {
      if (p.playerId === selfId) continue;
      remoteSlot += 1;
      const offsetSign = remoteSlot % 2 === 1 ? 1 : -1;
      const laneOffset = offsetSign * (20 + Math.ceil(remoteSlot / 2) * 14);
      const spawnX = clamp(this.level.spawnX + laneOffset, 28, this.level.courseWidth - 28);
      const existing = this.ghosts.get(p.playerId);
      if (existing) {
        const flippedToBot = !existing.isBotControlled && Boolean(p.isBotControlled);
        existing.name = p.name;
        existing.heroId = p.heroId;
        existing.avatarId = p.avatarId;
        existing.colorHex = p.colorHex;
        existing.accentHex = p.accentHex;
        existing.isTeammate = p.isTeammate;
        existing.teamName = p.teamName ?? null;
        existing.isBotControlled = Boolean(p.isBotControlled);
        if (flippedToBot) {
          existing.botClimbProgress = clamp(existing.progressPct / 100, 0, 0.99);
        } else if (!p.isBotControlled) {
          existing.botClimbProgress = undefined;
        }
      } else {
        this.ghosts.set(p.playerId, {
          playerId: p.playerId,
          name: p.name,
          heroId: p.heroId,
          avatarId: p.avatarId,
          colorHex: p.colorHex,
          accentHex: p.accentHex,
          isTeammate: p.isTeammate,
          teamName: p.teamName ?? null,
          isBotControlled: Boolean(p.isBotControlled),
          x: spawnX,
          y: this.level.spawnY,
          targetX: spawnX,
          targetY: this.level.spawnY,
          facing: 1,
          kitesRescued: 0,
          progressPct: 0,
          finished: false,
        });
      }
    }
  }

  public applyRemotePackets(packets: Record<string, MonsoonPlayerPacket>, selfId: string): void {
    for (const [pid, pkt] of Object.entries(packets)) {
      if (pid === selfId) continue;
      if (this.allowedRoomPlayerIds && !this.allowedRoomPlayerIds.has(pid)) continue;
      const existing = this.ghosts.get(pid);
      if (existing) {
        if (existing.isBotControlled && this.canSimulateBotTakeover) continue;
        existing.targetX = pkt.x;
        existing.targetY = pkt.y;
        existing.facing = pkt.facing;
        existing.kitesRescued = pkt.kitesRescued;
        existing.progressPct = pkt.progressPct;
        existing.finished = pkt.finished;
        existing.heroId = pkt.heroId;
      } else {
        this.ghosts.set(pid, {
          playerId: pid,
          name: pkt.name,
          heroId: pkt.heroId,
          avatarId: pkt.avatarId,
          x: pkt.x,
          y: pkt.y,
          targetX: pkt.x,
          targetY: pkt.y,
          facing: pkt.facing,
          kitesRescued: pkt.kitesRescued,
          progressPct: pkt.progressPct,
          finished: pkt.finished,
        });
      }
    }
  }

  public forceExternalFinish(wonBySelf: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.victory = wonBySelf;
    this.endReason = wonBySelf ? 'all_kites' : 'rival_won';
    this.callbacks.onFinish(wonBySelf);
  }

  public step(rawDtSec: number): void {
    if (this.ended) return;

    const clampedDt = Math.min(0.05, Math.max(0.001, rawDtSec));
    const timeScale = this.winCinematicTimer >= 0 ? 0.38 : 1;
    const scaledDt = clampedDt * timeScale;

    this.accumulator += scaledDt;
    while (this.accumulator >= STEP_DT) {
      this.fixedStep(STEP_DT);
      this.accumulator -= STEP_DT;
    }

    // Update ghost interpolation smoothly on display frame
    const ghostAlpha = 1 - Math.exp(-14 * clampedDt);
    this.ghosts.forEach((g) => {
      g.x += (g.targetX - g.x) * ghostAlpha;
      g.y += (g.targetY - g.y) * ghostAlpha;
    });

    // Camera follow with velocity look-ahead and safe course clamping
    const lookAheadX = clamp(this.hero.vx * 0.14, -42, 42);
    const maxCamX = Math.max(0, this.level.courseWidth - this.viewW);
    const targetCamX = clamp(this.hero.x + lookAheadX - this.viewW * 0.5, 0, maxCamX);
    const targetCamY = clamp(
      this.hero.y - this.viewH * 0.58,
      this.level.courseTopY,
      this.level.groundY + 125 - this.viewH
    );

    const camLerp = 1 - Math.exp(-8.5 * clampedDt);
    this.cameraX += (targetCamX - this.cameraX) * camLerp;
    this.cameraY += (targetCamY - this.cameraY) * camLerp;

    // Celebration slow-motion watch timer after rescuing final kite
    if (this.winCinematicTimer >= 0) {
      this.winCinematicTimer -= clampedDt;
      if (this.winCinematicTimer <= 0 && !this.ended) {
        this.ended = true;
        this.victory = true;
        this.endReason = 'all_kites';
        this.callbacks.onFinish(true);
      }
    }
  }

  private fixedStep(dt: number): void {
    this.elapsedSec += dt;

    if (this.winCinematicTimer < 0 && !this.ended) {
      this.remainingSec = Math.max(0, this.remainingSec - dt);
      if (this.remainingSec <= 0) {
        this.ended = true;
        this.victory = false;
        this.endReason = 'time_up';
        this.callbacks.onFinish(false);
        return;
      }
      if (this.rivalConfig) {
        this.stepRivalGhost(dt);
        if (this.ended) return;
      } else if (this.isRoomMode) {
        this.stepRoomBotTakeovers(dt);
      }
    }

    // 1. Update crumbling tiles, seesaws, and paper boats
    for (const plat of this.platforms) {
      if (plat.kind !== 'crumble') continue;
      if (plat.state === 'wobble') {
        plat.stateTimer -= dt;
        plat.shakeOffsetY = Math.sin(this.elapsedSec * 42) * 2.2;
        if (Math.random() < 0.25) {
          this.spawnParticle(
            plat.x + Math.random() * plat.w,
            plat.y + plat.h - 2,
            (Math.random() - 0.5) * 24,
            30 + Math.random() * 40,
            0.35,
            3,
            '#65A30D',
            260
          );
        }
        if (plat.stateTimer <= 0) {
          plat.state = 'fallen';
          plat.stateTimer = this.level.crumbleRespawnSec ?? 3.0;
          plat.shakeOffsetY = 0;
        }
      } else if (plat.state === 'fallen') {
        plat.stateTimer -= dt;
        if (plat.stateTimer <= 0) {
          plat.state = 'solid';
        }
      }
    }

    for (const s of this.seesaws) {
      if (s.cooldownSec > 0) s.cooldownSec = Math.max(0, s.cooldownSec - dt);
      const restTilt = -0.16;
      s.targetTiltRad += (restTilt - s.targetTiltRad) * Math.min(1, dt * 3.5);
      s.tiltRad += (s.targetTiltRad - s.tiltRad) * Math.min(1, dt * 15);
    }

    for (const b of this.boats) {
      b.prevX = b.x;
      b.x += b.dir * b.speed * dt;
      if (b.x - b.w * 0.5 <= b.puddleLeft) {
        b.x = b.puddleLeft + b.w * 0.5;
        b.dir = 1;
      } else if (b.x + b.w * 0.5 >= b.puddleRight) {
        b.x = b.puddleRight - b.w * 0.5;
        b.dir = -1;
      }
      b.bobPhase += dt * 3.2;
      b.dipOffset *= Math.pow(0.02, dt);
    }

    // 2. Hero horizontal motion + gentle monsoon breeze
    const h = this.hero;
    if (h.invulnTimer > 0) h.invulnTimer = Math.max(0, h.invulnTimer - dt);
    if (h.coyoteTimer > 0) h.coyoteTimer = Math.max(0, h.coyoteTimer - dt);
    if (h.jumpBufferTimer > 0) h.jumpBufferTimer = Math.max(0, h.jumpBufferTimer - dt);
    if (h.anticipationTimer > 0) h.anticipationTimer = Math.max(0, h.anticipationTimer - dt);

    const targetVx = this.moveDirInput * MONSOON_RUN_SPEED;
    const accelRate = h.grounded ? 2400 : 1650;
    h.vx = approach(h.vx, targetVx, accelRate * dt);

    if (this.moveDirInput !== 0) {
      h.facing = this.moveDirInput;
    }

    // Carry horizontal delta if standing on a moving Paper Boat
    if (h.grounded && h.ridingBoatId) {
      const boat = this.boats.find((b) => b.id === h.ridingBoatId);
      if (boat) {
        h.x += boat.x - boat.prevX;
        boat.dipOffset = approach(boat.dipOffset, 4.2, 40 * dt);
        if (Math.random() < 0.14) {
          this.rings.push({
            x: boat.x + (Math.random() - 0.5) * 32,
            y: boat.y + 8,
            radius: 10,
            maxRadius: 34,
            life: 1,
            color: 'rgba(224, 242, 254, 0.65)',
          });
        }
      }
    }

    // 3. Process Jump Buffer & Coyote / Double-Jump Air Vault
    if (!this.jumpHeld && h.canCutJump && h.vy < -185) {
      h.vy = Math.max(h.vy * 0.55, -240);
      h.canCutJump = false;
    }

    if (h.jumpBufferTimer > 0 && this.winCinematicTimer < 0) {
      if (h.coyoteTimer > 0) {
        // Primary grounded/coyote jump
        h.vy = MONSOON_JUMP_VY;
        h.grounded = false;
        h.coyoteTimer = 0;
        h.jumpBufferTimer = 0;
        h.jumpsUsed = 1;
        h.canCutJump = true;
        h.ridingBoatId = null;
        h.anticipationTimer = 0.055; // Brief squash-to-stretch kinetic spring
        h.scaleX = 1.12;
        h.scaleY = 0.88;
        this.spawnJumpSparks(h.x, h.y, '#FDE047', 10);
        this.callbacks.onJump(h.x, h.y);
      } else if (h.jumpsUsed < 2) {
        // Air Vault Double-Jump with glowing golden boot ring
        h.vy = MONSOON_DOUBLE_JUMP_VY;
        h.jumpBufferTimer = 0;
        h.jumpsUsed = 2;
        h.canCutJump = true;
        h.scaleX = 0.9;
        h.scaleY = 1.14;
        this.rings.push({
          x: h.x,
          y: h.y - 4,
          radius: 8,
          maxRadius: 36,
          life: 1,
          color: '#FACC15',
        });
        this.spawnJumpSparks(h.x, h.y, '#FEF08A', 12);
        this.callbacks.onDoubleJump(h.x, h.y);
      }
    }

    // Gentle monsoon crosswind breeze on airborne leaps on Lv.10+
    if (!h.grounded && this.level.windGustStrength > 0) {
      const gustSign = Math.sin(this.elapsedSec * 0.7) >= 0 ? 1 : -1;
      const windAx = gustSign * this.level.windGustStrength * 0.62;
      h.vx += windAx * dt;
    }

    const prevY = h.y;
    h.vy = Math.min(920, h.vy + MONSOON_GRAVITY * dt);
    h.x = clamp(h.x + h.vx * dt, 18, this.level.courseWidth - 18);
    h.y += h.vy * dt;

    // 4. One-Way Platform, Boat & Seesaw Support Resolution
    const wasGrounded = h.grounded;
    let landedOnY: number | null = null;
    let landedSafePlat: { x: number; y: number } | null = null;
    let landedBoatId: string | null = null;

    if (h.vy >= 0) {
      // Check seesaws first so landing tilts plank and catapults upward
      for (const s of this.seesaws) {
        if (s.cooldownSec > 0) continue;
        const halfW = s.width * 0.54;
        if (h.x >= s.cx - halfW && h.x <= s.cx + halfW) {
          const relX = h.x - s.cx;
          const surfaceY = s.cy + Math.tan(s.tiltRad) * relX;
          if (prevY <= surfaceY + 12 && h.y >= surfaceY - 2) {
            h.y = surfaceY;
            h.vy = MONSOON_SEESAW_VY;
            h.grounded = false;
            h.jumpsUsed = 1; // keep 1 mid-air jump after launch!
            h.canCutJump = false;
            h.ridingBoatId = null;
            h.scaleX = 0.88;
            h.scaleY = 1.16;
            s.tiltRad = relX >= 0 ? 0.3 : -0.3;
            s.targetTiltRad = relX >= 0 ? -0.26 : 0.26;
            s.cooldownSec = 0.28;
            this.rings.push({
              x: h.x,
              y: surfaceY,
              radius: 10,
              maxRadius: 46,
              life: 1,
              color: '#FBBF24',
            });
            this.spawnJumpSparks(h.x, surfaceY, '#FDE047', 16);
            this.callbacks.onSeesawBounce(h.x, surfaceY);
            landedOnY = null;
            break;
          }
        }
      }

      // Check floating Paper Boats
      if (h.vy >= 0) {
        for (const b of this.boats) {
          const halfB = b.w * 0.5 + 8;
          const topY = b.y + Math.sin(b.bobPhase) * 2.4 + b.dipOffset;
          if (h.x >= b.x - halfB && h.x <= b.x + halfB && prevY <= topY + 11 && h.y >= topY) {
            if (landedOnY === null || topY < landedOnY) {
              landedOnY = topY;
              landedBoatId = b.id;
            }
          }
        }
      }

      // Check carved stone / terracotta / crumble / summit steps
      if (h.vy >= 0) {
        for (const plat of this.platforms) {
          if (plat.state === 'fallen') continue;
          const topY = plat.y + plat.shakeOffsetY;
          if (h.x >= plat.x - 10 && h.x <= plat.x + plat.w + 10) {
            if (prevY <= topY + 10 && h.y >= topY) {
              if (landedOnY === null || topY < landedOnY) {
                landedOnY = topY;
                landedBoatId = null;
                if (plat.kind !== 'crumble') {
                  landedSafePlat = {
                    x: clamp(h.x, plat.x + 22, plat.x + plat.w - 22),
                    y: topY,
                  };
                }
                if (plat.kind === 'crumble' && plat.state === 'solid') {
                  plat.state = 'wobble';
                  plat.stateTimer = this.level.crumbleDelaySec ?? 1.4;
                }
              }
            }
          }
        }
      }
    }

    if (landedOnY !== null) {
      const impactVy = h.vy;
      h.y = landedOnY;
      h.vy = 0;
      h.grounded = true;
      h.coyoteTimer = COYOTE_SEC;
      h.jumpsUsed = 0;
      h.canCutJump = false;
      h.ridingBoatId = landedBoatId;
      if (landedSafePlat) {
        h.lastSafeX = landedSafePlat.x;
        h.lastSafeY = landedSafePlat.y;
      }

      if (!wasGrounded && impactVy > 135) {
        h.scaleX = 1.1;
        h.scaleY = 0.9;
        this.spawnLandingDust(h.x, landedOnY, landedBoatId ? '#BAE6FD' : '#D9F99D');
      }
    } else if (h.vy !== MONSOON_SEESAW_VY) {
      h.grounded = false;
      h.ridingBoatId = null;
    }

    if (h.y < h.highestY) {
      h.highestY = h.y;
    }

    // 5. Kinetic Sprite Scale, Stride Bob & Pitch
    if (h.anticipationTimer > 0.028) {
      // Initial 27ms spring anticipation compression -> upward launch stretch
      h.scaleX += (1.12 - h.scaleX) * 0.45;
      h.scaleY += (0.88 - h.scaleY) * 0.45;
    } else if (!h.grounded && h.vy < -180) {
      h.scaleX += (0.91 - h.scaleX) * Math.min(1, dt * 16);
      h.scaleY += (1.12 - h.scaleY) * Math.min(1, dt * 16);
    } else {
      h.scaleX += (1.0 - h.scaleX) * Math.min(1, dt * 14);
      h.scaleY += (1.0 - h.scaleY) * Math.min(1, dt * 14);
    }

    if (h.grounded && Math.abs(h.vx) > 22) {
      h.runPhase += Math.abs(h.vx) * dt * 0.068;
      const stepSign = Math.sin(h.runPhase) >= 0 ? 1 : -1;
      if (stepSign !== h.lastStepSign) {
        h.lastStepSign = stepSign;
        // Micro wet-cobblestone splash droplets on stride step
        this.spawnParticle(
          h.x - h.facing * 4,
          h.y,
          -h.facing * (25 + Math.random() * 25),
          -55 - Math.random() * 35,
          0.28,
          2.2,
          '#E0F2FE',
          420
        );
      }
    }

    const targetLean = h.grounded
      ? (clamp(h.vx / MONSOON_RUN_SPEED, -1, 1) * 6 * Math.PI) / 180
      : clamp(h.vx / MONSOON_RUN_SPEED, -1, 1) * 0.1 + clamp(h.vy / 1200, -0.07, 0.07);
    h.leanRad += (targetLean - h.leanRad) * Math.min(1, dt * 14);

    // 6. Puddle Fall Hazard Check
    let fellInHazard = false;
    if (!h.grounded && h.vy > 0) {
      for (const puddle of this.puddles) {
        if (
          h.x >= puddle.left + 4 &&
          h.x <= puddle.right - 4 &&
          prevY <= puddle.surfaceY + 26 &&
          h.y >= puddle.surfaceY &&
          h.y <= puddle.surfaceY + 48
        ) {
          fellInHazard = true;
          this.handleHazardFall(h.x, puddle.surfaceY);
          break;
        }
      }
    }
    if (!fellInHazard && h.y > this.level.groundY + 135) {
      this.handleHazardFall(h.x, this.level.groundY + 12);
    }

    // 7. Collect Paw Coins & Rescue Kites
    for (const coin of this.coins) {
      if (coin.collected) continue;
      coin.phase += dt * 3.8;
      const dx = coin.x - h.x;
      const dy = coin.y - (h.y - 28);
      if (dx * dx + dy * dy <= 34 * 34) {
        coin.collected = true;
        this.coinsCollected += coin.value;
        this.pet.celebrationTimer = 0.55;
        this.spawnJumpSparks(coin.x, coin.y, '#FDE047', 10);
        this.callbacks.onCoinCollect(coin.x, coin.y, coin.value);
      }
    }

    for (const kite of this.kites) {
      kite.flutterPhase += dt * 4.5;
      if (kite.rescued) {
        kite.releaseElapsed += dt;
        kite.flyX += (kite.flutterPhase % 2 < 1 ? 68 : 42) * dt;
        kite.flyY -= 165 * dt;
        continue;
      }
      const dx = kite.x - h.x;
      const dy = kite.y - (h.y - 32);
      if (dx * dx + dy * dy <= 44 * 44) {
        kite.rescued = true;
        kite.flyX = kite.x;
        kite.flyY = kite.y;
        this.kitesRescued += 1;
        this.pet.celebrationTimer = 0.9;
        const isFinal = this.kitesRescued >= this.kites.length;
        this.rings.push({
          x: kite.x,
          y: kite.y,
          radius: 12,
          maxRadius: 58,
          life: 1,
          color: '#FBBF24',
        });
        this.spawnJumpSparks(kite.x, kite.y, '#FEF08A', 22);
        this.callbacks.onKiteRescue(kite.x, kite.y, isFinal);
        if (isFinal && this.winCinematicTimer < 0) {
          this.winCinematicTimer = 0.72;
        }
      }
    }

    // 8. Autonomous Delayed Breadcrumb Queue for Equipped 3D Pet
    this.trailHistory.push({
      t: this.elapsedSec,
      x: h.x,
      y: h.y,
      facing: h.facing,
      grounded: h.grounded,
    });
    if (this.trailHistory.length > 90) this.trailHistory.shift();

    const targetTime = this.elapsedSec - 0.28;
    let sample = this.trailHistory[0];
    for (let i = 0; i < this.trailHistory.length; i++) {
      if (this.trailHistory[i].t <= targetTime) {
        sample = this.trailHistory[i];
      } else {
        break;
      }
    }

    const desiredPetX = clamp(sample.x - sample.facing * 32, 16, this.level.courseWidth - 16);
    const prevPetY = this.pet.y;
    const dxPet = desiredPetX - this.pet.x;
    const dyPet = sample.y - this.pet.y;

    if (Math.abs(dxPet) > 3) {
      this.pet.facing = dxPet > 0 ? 1 : -1;
    }

    this.pet.x += dxPet * Math.min(1, dt * 8.5);
    this.pet.y += dyPet * Math.min(1, dt * 9.0);
    this.pet.idlePhase += dt * 4.2;

    if (this.pet.celebrationTimer > 0) {
      this.pet.celebrationTimer = Math.max(0, this.pet.celebrationTimer - dt);
    }

    // Trigger natural parabolic hop whenever climbing a step or leaping gap
    if (this.pet.hopTimer <= 0 && (prevPetY - this.pet.y > 0.7 || Math.abs(dxPet) > 26)) {
      this.pet.hopTimer = 0.34;
    }
    if (this.pet.hopTimer > 0) {
      this.pet.hopTimer = Math.max(0, this.pet.hopTimer - dt);
      const p = 1 - this.pet.hopTimer / 0.34;
      this.pet.hopHeight = Math.sin(p * Math.PI) * 18;
    } else if (this.pet.celebrationTimer > 0) {
      this.pet.hopHeight = Math.abs(Math.sin(this.elapsedSec * 14)) * 16;
    } else {
      this.pet.hopHeight = 0;
    }

    // 9. Update Ambient Rain, Petals, Sparks & Expanding Water/Jump Rings
    for (const r of this.raindrops) {
      r.x -= r.speed * 0.16 * dt;
      r.y += r.speed * dt;
      if (r.y > this.viewH + 30) {
        r.y = -20 - Math.random() * 40;
        r.x = Math.random() * (this.viewW + 80);
      }
      if (r.x < -30) {
        r.x += this.viewW + 60;
      }
    }

    for (const p of this.petals) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
      if (p.y > this.viewH + 20 || p.x > this.viewW + 30) {
        p.y = -15;
        p.x = Math.random() * (this.viewW * 0.85);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.life -= dt * 2.8;
      rg.radius += (rg.maxRadius - rg.radius) * Math.min(1, dt * 11);
      if (rg.life <= 0) this.rings.splice(i, 1);
    }
  }

  public findSupportYBelow(worldX: number, worldY: number): number {
    let bestY = this.level.groundY;
    for (const plat of this.platforms) {
      if (plat.state === 'fallen') continue;
      if (worldX >= plat.x - 6 && worldX <= plat.x + plat.w + 6 && plat.y >= worldY - 6) {
        if (plat.y < bestY) bestY = plat.y + plat.shakeOffsetY;
      }
    }
    for (const boat of this.boats) {
      const topY = boat.y + Math.sin(boat.bobPhase) * 2.4 + boat.dipOffset;
      if (worldX >= boat.x - boat.w * 0.5 && worldX <= boat.x + boat.w * 0.5 && topY >= worldY - 6) {
        if (topY < bestY) bestY = topY;
      }
    }
    return bestY;
  }

  private handleHazardFall(x: number, splashY: number): void {
    this.rings.push({
      x,
      y: splashY,
      radius: 10,
      maxRadius: 52,
      life: 1,
      color: '#BAE6FD',
    });
    this.spawnJumpSparks(x, splashY, '#E0F2FE', 18);
    this.callbacks.onWaterSplash(x, splashY);

    if (this.hero.invulnTimer > 0) {
      this.respawnOnLastSafeStep();
      return;
    }

    this.livesRemaining = Math.max(0, this.livesRemaining - 1);
    if (this.livesRemaining <= 0) {
      this.ended = true;
      this.victory = false;
      this.endReason = 'no_lives';
      this.callbacks.onFinish(false);
    } else {
      this.respawnOnLastSafeStep();
    }
  }

  private respawnOnLastSafeStep(): void {
    this.hero.x = this.hero.lastSafeX;
    this.hero.y = this.hero.lastSafeY - 8;
    this.hero.vx = 0;
    this.hero.vy = 0;
    this.hero.grounded = true;
    this.hero.jumpsUsed = 0;
    this.hero.invulnTimer = 1.4;
    this.pet.x = Math.max(24, this.hero.x - 32);
    this.pet.y = this.hero.y;
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: string,
    gravity: number
  ): void {
    this.particles.push({
      x,
      y,
      vx,
      vy,
      life,
      maxLife: life,
      size,
      color,
      gravity,
    });
  }

  private spawnJumpSparks(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI + Math.random() * Math.PI;
      const spd = 45 + Math.random() * 145;
      this.spawnParticle(
        x + (Math.random() - 0.5) * 14,
        y - 2,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 20,
        0.35 + Math.random() * 0.25,
        2.5 + Math.random() * 2.5,
        color,
        420
      );
    }
  }

  private spawnLandingDust(x: number, y: number, color: string): void {
    for (let i = 0; i < 8; i++) {
      const dir = i % 2 === 0 ? -1 : 1;
      this.spawnParticle(
        x + dir * (4 + Math.random() * 10),
        y - 1,
        dir * (40 + Math.random() * 65),
        -24 - Math.random() * 40,
        0.32,
        2.6,
        color,
        220
      );
    }
  }
}
