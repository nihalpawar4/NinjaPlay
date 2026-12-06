import Matter from 'matter-js';
import { StackStormLevel, StackStormPieceId } from '../../types/game';
import {
  createStackPieceBody,
  drawStackPiece,
  getPieceComOffset,
  STACK_PIECE_SPECS,
  StackBodyPlugin,
} from './stackObjects';

export const WORLD_WIDTH = 420;
export const WORLD_HEIGHT = 640;
export const CENTER_X = WORLD_WIDTH / 2;
export const FULCRUM_Y = 532;
export const PLANK_HEIGHT = 20;
export const PLANK_TOP_Y = FULCRUM_Y - PLANK_HEIGHT / 2;
export const PIXELS_PER_METER = 108;
export const STABILITY_HOLD_MS = 2200;

export interface WindParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  angle: number;
  spin: number;
  isLeaf: boolean;
}

export interface StackTelemetry {
  currentHeightM: number;
  peakHeightM: number;
  plankAngleDeg: number;
  windKmh: number; // signed: + right, - left
  settled: boolean;
  stabilizingProgress: number; // 0..1 while holding targetHeightM
  collapsed: boolean;
  collapseReason: 'fell' | 'out_of_pieces' | null;
  droppedCount: number;
}

export interface StackViewportTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  cameraY: number;
}

function getBodyPlugin(body: Matter.Body): StackBodyPlugin | undefined {
  return (body as unknown as { plugin?: StackBodyPlugin }).plugin;
}

export class StackPhysicsSimulation {
  public readonly engine: Matter.Engine;
  public readonly world: Matter.World;
  public readonly plank: Matter.Body;
  public readonly fulcrum: Matter.Body;
  public readonly level: StackStormLevel;

  private plankWidth: number;
  private droppedBodies: Matter.Body[] = [];
  private windParticles: WindParticle[] = [];
  private simTimeMs = 0;
  private stabilizingElapsedMs = 0;
  private collapsed = false;
  private collapseReason: 'fell' | 'out_of_pieces' | null = null;
  private peakHeightM = 0;
  private currentHeightM = 0;
  private cameraY = 0;
  private currentWindKmh = 0;
  private impactCooldowns = new Map<number, number>();
  private lastDropAtMs = 0;
  private accumulatorMs = 0;
  private destroyed = false;

  private onImpactCb?: (heavy: boolean) => void;
  private onCollapseCb?: (reason: 'fell' | 'out_of_pieces') => void;
  private collisionHandler: (event: Matter.IEventCollision<Matter.Engine>) => void;
  private beforeUpdateHandler: (event: Matter.IEventTimestamped<Matter.Engine>) => void;

  constructor(
    level: StackStormLevel,
    callbacks?: {
      onImpact?: (heavy: boolean) => void;
      onCollapse?: (reason: 'fell' | 'out_of_pieces') => void;
    }
  ) {
    this.level = level;
    this.onImpactCb = callbacks?.onImpact;
    this.onCollapseCb = callbacks?.onCollapse;

    this.engine = Matter.Engine.create({
      gravity: { x: 0, y: 1.0, scale: 0.001 },
      positionIterations: 8,
      velocityIterations: 6,
      constraintIterations: 4,
    });
    this.world = this.engine.world;

    this.plankWidth = Math.round(274 * level.plankWidthRatio);

    // Carved stone triangular base collider (sensor/visual sits underneath pivot)
    this.fulcrum = Matter.Bodies.fromVertices(
      CENTER_X,
      FULCRUM_Y + 34,
      [[
        { x: -38, y: 30 },
        { x: 0, y: -24 },
        { x: 38, y: 30 },
      ]],
      {
        isStatic: true,
        isSensor: true,
        label: 'fulcrum',
      }
    );

    // Seesaw wooden plank pinned to pivot point (wet_stone lowers friction cleanly)
    const plankFriction = Number((0.94 * level.frictionScale).toFixed(3));
    const plankStaticFriction = Number((1.0 * level.frictionScale).toFixed(3));
    this.plank = Matter.Bodies.rectangle(CENTER_X, FULCRUM_Y, this.plankWidth, PLANK_HEIGHT, {
      density: 0.0055,
      friction: plankFriction,
      frictionStatic: plankStaticFriction,
      restitution: 0.04,
      frictionAir: 0.025,
      chamfer: { radius: 6 },
      label: 'seesaw-plank',
    });

    const pivotConstraint = Matter.Constraint.create({
      pointA: { x: CENTER_X, y: FULCRUM_Y },
      bodyB: this.plank,
      pointB: { x: 0, y: 0 },
      stiffness: 1,
      length: 0,
    });

    Matter.Composite.add(this.world, [this.fulcrum, this.plank, pivotConstraint]);

    // Seed atmospheric floating dust & wind leaves
    for (let i = 0; i < 18; i++) {
      this.windParticles.push({
        x: Math.random() * WORLD_WIDTH,
        y: 80 + Math.random() * 440,
        vx: 0,
        vy: -0.15 + Math.random() * 0.3,
        size: 2 + Math.random() * 3.5,
        alpha: 0.25 + Math.random() * 0.45,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.05,
        isLeaf: i % 3 === 0,
      });
    }

    this.collisionHandler = (event) => {
      if (this.destroyed) return;
      const now = performance.now();
      for (const pair of event.pairs) {
        for (const body of [pair.bodyA, pair.bodyB]) {
          const plugin = getBodyPlugin(body);
          if (!plugin) continue;
          const prevTick = this.impactCooldowns.get(body.id) ?? 0;
          const speed = Matter.Vector.magnitude(body.velocity);
          if (!plugin.landed && speed > 0.35) {
            plugin.landed = true;
          }
          if (now - prevTick > 260 && speed > 1.35) {
            this.impactCooldowns.set(body.id, now);
            this.onImpactCb?.(plugin.heavy);
          }
        }
      }
    };

    this.beforeUpdateHandler = () => {
      if (this.destroyed) return;

      // 1. Seesaw stabilizing spring + soft stop limits (~ +/- 28 deg)
      const angle = this.plank.angle;
      const angVel = this.plank.angularVelocity;
      const springK = 2.9 * this.level.seesawStiffness;
      const dampK = 19.5;
      let netTorque = -angle * springK - angVel * dampK;

      const maxTilt = 0.45;
      if (Math.abs(angle) > maxTilt) {
        const excess = Math.abs(angle) - maxTilt;
        netTorque -= Math.sign(angle) * excess * 18;
      }
      this.plank.torque += netTorque;

      // Keep pivot rock-solid even under high stacks
      if (
        Math.abs(this.plank.position.x - CENTER_X) > 0.1 ||
        Math.abs(this.plank.position.y - FULCRUM_Y) > 0.1
      ) {
        Matter.Body.setPosition(this.plank, { x: CENTER_X, y: FULCRUM_Y });
      }

      // 2. Apply wind gust lateral forces & subtle round rolling resistance
      const windNorm = this.currentWindKmh / 9;
      for (const body of this.droppedBodies) {
        const plugin = getBodyPlugin(body);
        if (!plugin) continue;

        if (this.level.windMaxKmh > 0 && Math.abs(this.currentWindKmh) > 0.1) {
          const airborne = !plugin.landed;
          const forceMag =
            windNorm *
            (airborne ? 0.00058 : 0.00018) *
            plugin.windDrag *
            (body.mass / 3.8);
          Matter.Body.applyForce(body, body.position, { x: forceMag, y: 0 });
        }

        // Subtle rind friction resistance so watermelons stay balanced when centered on flat planks
        if (plugin.isRound && plugin.landed && Math.abs(angle) < 0.24) {
          Matter.Body.setAngularVelocity(body, body.angularVelocity * 0.93);
        }
      }
    };

    Matter.Events.on(this.engine, 'collisionStart', this.collisionHandler);
    Matter.Events.on(this.engine, 'beforeUpdate', this.beforeUpdateHandler);
  }

  public getPlankWidth(): number {
    return this.plankWidth;
  }

  public getViewportTransform(viewW: number, viewH: number): StackViewportTransform {
    const scale = Math.min(viewW / 404, viewH / 590);
    const offsetX = viewW * 0.53 - CENTER_X * scale;
    const offsetY = viewH * 0.87 - (FULCRUM_Y + 56) * scale + this.cameraY * scale;
    return { scale, offsetX, offsetY, cameraY: this.cameraY };
  }

  public screenToXNorm(clientX: number, rect: DOMRect): number {
    const localX = clientX - rect.left;
    const tx = this.getViewportTransform(rect.width, rect.height);
    const worldX = (localX - tx.offsetX) / tx.scale;
    const halfSpan = this.plankWidth * 0.5;
    const rawNorm = (worldX - CENTER_X) / Math.max(80, halfSpan);
    return Math.max(-0.88, Math.min(0.88, rawNorm));
  }

  public getHoverWorldPos(xNorm: number): { x: number; y: number } {
    const halfSpan = this.plankWidth * 0.5;
    const x = CENTER_X + xNorm * halfSpan;
    const highestTopY = this.getCurrentTopWorldY();
    const targetGoalWorldY = PLANK_TOP_Y - this.level.targetHeightM * PIXELS_PER_METER;
    // Hover cleanly above both stack peak and goal dashed line without clipping top HUD
    const y = Math.min(highestTopY - 125, targetGoalWorldY - 46, PLANK_TOP_Y - 220);
    return { x, y };
  }

  public dropPiece(pieceId: StackStormPieceId, xNorm: number, angleDeg: number): Matter.Body | null {
    if (this.destroyed || this.collapsed) return null;
    const clampedX = Math.max(-0.88, Math.min(0.88, xNorm));
    const { x, y } = this.getHoverWorldPos(clampedX);
    const body = createStackPieceBody(pieceId, x, y, (angleDeg * Math.PI) / 180, {
      frictionScale: this.level.frictionScale,
      massScale: this.level.massScale,
      heavyBrass: Boolean(this.level.activeTwist?.params?.heavyBrass),
      wetStone: Boolean(this.level.activeTwist?.params?.wetStone),
    });
    this.droppedBodies.push(body);
    this.lastDropAtMs = this.simTimeMs;
    this.stabilizingElapsedMs = 0;
    Matter.Composite.add(this.world, body);
    return body;
  }

  public step(dtMs: number, checkWinHold = true): StackTelemetry {
    if (this.destroyed) {
      return this.getTelemetry();
    }

    const fixedStep = 16.666;
    const clampedDt = Math.min(dtMs, 48);
    this.simTimeMs += clampedDt;
    this.accumulatorMs += clampedDt;

    // Sinusoidal or 4.5s pulsing monsoon gust wind breeze
    if (this.level.windMaxKmh > 0) {
      const phase = (this.simTimeMs / this.level.windCycleMs) * Math.PI * 2;
      const isGustTwist = Boolean(this.level.activeTwist?.params?.monsoonGusts);
      const harmonic = isGustTwist
        ? Math.sign(Math.sin(phase)) * Math.pow(Math.abs(Math.sin(phase)), 1.35)
        : Math.sin(phase) * 0.72 + Math.sin(phase * 1.7 + 1.1) * 0.28;
      this.currentWindKmh = Number((harmonic * this.level.windMaxKmh).toFixed(1));
    } else {
      this.currentWindKmh = 0;
    }

    // Deterministic <= 16.666ms Matter sub-stepping (silences delta warnings & matches 60/120Hz displays)
    let subSteps = 0;
    while (this.accumulatorMs >= fixedStep && subSteps < 3) {
      Matter.Engine.update(this.engine, fixedStep);
      this.accumulatorMs -= fixedStep;
      subSteps++;
    }
    if (subSteps === 0 && clampedDt > 0) {
      Matter.Engine.update(this.engine, Math.min(fixedStep, clampedDt));
      this.accumulatorMs = 0;
    }

    // Update ambient wind particles
    for (const p of this.windParticles) {
      const windPush = this.currentWindKmh * 0.19;
      p.x += (windPush + (p.isLeaf ? 0.18 : 0.06)) * (clampedDt / 16.67);
      p.y += (p.vy + Math.sin(this.simTimeMs * 0.002 + p.x * 0.02) * 0.2) * (clampedDt / 16.67);
      p.angle += p.spin * (clampedDt / 16.67);
      if (p.x > WORLD_WIDTH + 30) p.x = -20;
      if (p.x < -30) p.x = WORLD_WIDTH + 20;
      if (p.y > FULCRUM_Y + 40) p.y = 60;
      if (p.y < 30) p.y = FULCRUM_Y + 10;
    }

    // Evaluate dropped pieces: landing, settle state, collapse & stack top height
    let minWorldY = PLANK_TOP_Y;
    let settled = true;
    const sinceLastDrop = this.simTimeMs - this.lastDropAtMs;

    for (const body of this.droppedBodies) {
      const plugin = getBodyPlugin(body);
      const speed = Matter.Vector.magnitude(body.velocity);
      const angSpeed = Math.abs(body.angularVelocity);

      // Fallback landed flag if resting almost still on stack
      if (plugin && !plugin.landed && sinceLastDrop > 380 && speed < 1.2) {
        plugin.landed = true;
      }

      if (speed > 0.62 || angSpeed > 0.055) {
        settled = false;
      }

      // Collapse detection: fell below seesaw courtyard threshold or off-screen laterally
      if (
        !this.collapsed &&
        (body.position.y > FULCRUM_Y + 64 ||
          body.position.x < -95 ||
          body.position.x > WORLD_WIDTH + 95)
      ) {
        this.collapsed = true;
        this.collapseReason = 'fell';
        this.onCollapseCb?.('fell');
      }

      // Height measurement only from pieces that have actually landed and aren't diving fast
      if (
        (!plugin || plugin.landed) &&
        speed < 2.25 &&
        body.position.y < FULCRUM_Y + 16 &&
        body.bounds.min.y < minWorldY
      ) {
        minWorldY = body.bounds.min.y;
      }
    }

    const rawHeightM = Math.max(0, (PLANK_TOP_Y - minWorldY) / PIXELS_PER_METER);
    this.currentHeightM = Number(rawHeightM.toFixed(2));
    if (settled && this.currentHeightM > this.peakHeightM) {
      this.peakHeightM = this.currentHeightM;
    }

    // Smooth skyward camera lift if stack rises above 2.35m so high levels fit cleanly
    const stackPx = PLANK_TOP_Y - minWorldY;
    const goalPx = this.level.targetHeightM * PIXELS_PER_METER;
    const desiredCamY = Math.max(0, Math.max(stackPx, goalPx * 0.78) - 240);
    this.cameraY += (desiredCamY - this.cameraY) * Math.min(1, clampedDt / 220);

    // Check continuous stability hold when reaching targetHeightM
    if (
      checkWinHold &&
      !this.collapsed &&
      this.droppedBodies.length > 0 &&
      settled &&
      this.currentHeightM >= this.level.targetHeightM
    ) {
      this.stabilizingElapsedMs += clampedDt;
    } else {
      this.stabilizingElapsedMs = Math.max(0, this.stabilizingElapsedMs - clampedDt * 2.5);
    }

    return this.getTelemetry();
  }

  public getCurrentTopWorldY(): number {
    let minWorldY = PLANK_TOP_Y;
    for (const body of this.droppedBodies) {
      const plugin = getBodyPlugin(body);
      if ((!plugin || plugin.landed) && body.position.y < FULCRUM_Y + 16) {
        if (body.bounds.min.y < minWorldY) {
          minWorldY = body.bounds.min.y;
        }
      }
    }
    return minWorldY;
  }

  public getTelemetry(): StackTelemetry {
    let settled = true;
    for (const body of this.droppedBodies) {
      if (
        Matter.Vector.magnitude(body.velocity) > 0.62 ||
        Math.abs(body.angularVelocity) > 0.055
      ) {
        settled = false;
        break;
      }
    }

    return {
      currentHeightM: this.currentHeightM,
      peakHeightM: this.peakHeightM,
      plankAngleDeg: Number(((this.plank.angle * 180) / Math.PI).toFixed(1)),
      windKmh: this.currentWindKmh,
      settled,
      stabilizingProgress: Math.min(1, this.stabilizingElapsedMs / STABILITY_HOLD_MS),
      collapsed: this.collapsed,
      collapseReason: this.collapseReason,
      droppedCount: this.droppedBodies.length,
    };
  }

  public isSettled(): boolean {
    return this.getTelemetry().settled;
  }

  /**
   * Recommends a smart drop coordinate + rotation for challenger teammates/opponents.
   */
  public chooseBotDropTarget(pieceId: StackStormPieceId): { xNorm: number; angleDeg: number } {
    const tiltFactor = this.plank.angle; // + tilted right, - tilted left
    let weightedSumX = 0;
    let totalWeight = 0;

    for (const body of this.droppedBodies) {
      if (body.position.y < FULCRUM_Y + 20) {
        weightedSumX += (body.position.x - CENTER_X) * body.mass;
        totalWeight += body.mass;
      }
    }

    const comX = totalWeight > 0 ? weightedSumX / totalWeight : 0;
    const comNorm = comX / Math.max(80, this.plankWidth * 0.5);
    const windCompensate = -(this.currentWindKmh / 9) * 0.11;

    // Counterbalance existing tilt + center of mass offset cleanly
    let idealX = -tiltFactor * 0.95 - comNorm * 0.45 + windCompensate;

    // If first piece, bias close to center with slight variety
    if (this.droppedBodies.length === 0) {
      idealX = (Math.random() - 0.5) * 0.16;
    }

    // Add realistic skill-scaled variance so bots feel human
    const spread = (1 - this.level.botSkill) * 0.24;
    const jitter = (Math.random() - 0.5) * spread;
    const xNorm = Math.max(-0.56, Math.min(0.56, idealX + jitter));

    const angleDeg =
      pieceId === 'oakLBlock'
        ? Math.random() > 0.5
          ? 0
          : 180
        : pieceId === 'oakBeam' && Math.random() > 0.6
        ? 90
        : 0;

    return { xNorm: Number(xNorm.toFixed(3)), angleDeg };
  }

  /**
   * Renders the full sculpted Canvas scene: shadows, fulcrum stone, carved oak seesaw,
   * all tactile physics objects, goal dashed guideline, hovering drop preview with rotation arrows,
   * and atmospheric wind particles.
   */
  public render(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    hoverPreview: {
      visible: boolean;
      pieceId: StackStormPieceId;
      xNorm: number;
      angleDeg: number;
    }
  ): StackViewportTransform {
    ctx.clearRect(0, 0, viewW, viewH);
    const tx = this.getViewportTransform(viewW, viewH);

    ctx.save();
    ctx.translate(tx.offsetX, tx.offsetY);
    ctx.scale(tx.scale, tx.scale);

    // 1. Horizontal Golden Dashed Target Height Goal Line (matching screenshot)
    const goalWorldY = PLANK_TOP_Y - this.level.targetHeightM * PIXELS_PER_METER;
    const goalReached = this.currentHeightM >= this.level.targetHeightM;
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = goalReached ? 2.2 : 1.6;
    ctx.strokeStyle = goalReached
      ? 'rgba(198, 255, 0, 0.92)'
      : 'rgba(255, 215, 110, 0.65)';
    ctx.beginPath();
    ctx.moveTo(-260, goalWorldY);
    ctx.lineTo(WORLD_WIDTH + 260, goalWorldY);
    ctx.stroke();
    ctx.restore();

    // 2. Ground shadow beneath seesaw & fulcrum stone on courtyard pavers
    const groundShadowGrad = ctx.createRadialGradient(
      CENTER_X,
      FULCRUM_Y + 62,
      8,
      CENTER_X,
      FULCRUM_Y + 62,
      148
    );
    groundShadowGrad.addColorStop(0, 'rgba(9, 14, 20, 0.56)');
    groundShadowGrad.addColorStop(0.65, 'rgba(9, 14, 20, 0.24)');
    groundShadowGrad.addColorStop(1, 'rgba(9, 14, 20, 0)');
    ctx.fillStyle = groundShadowGrad;
    ctx.beginPath();
    ctx.ellipse(CENTER_X, FULCRUM_Y + 62, 145, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Carved Oak Seesaw Plank
    this.drawSeesawPlank(ctx);

    // 4. Mossy Triangular Temple Fulcrum Stone
    this.drawFulcrumStone(ctx);

    // 5. All Physical Dropped Pieces
    for (const body of this.droppedBodies) {
      const plugin = getBodyPlugin(body);
      if (!plugin) continue;

      ctx.save();
      ctx.translate(body.position.x, body.position.y);
      ctx.rotate(body.angle);
      ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      drawStackPiece(ctx, plugin.pieceId, plugin.comOffsetX, plugin.comOffsetY);
      if (plugin.heavyBrass) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.24)';
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-plugin.width * 0.46, -plugin.height * 0.44, plugin.width * 0.92, plugin.height * 0.88);
        ctx.strokeRect(-plugin.width * 0.46, -plugin.height * 0.44, plugin.width * 0.92, plugin.height * 0.88);
      } else if (plugin.wetStone) {
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.7)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-plugin.width * 0.45, -plugin.height * 0.44, plugin.width * 0.9, plugin.height * 0.88);
      }
      ctx.restore();
    }

    // 6. Active Hovering Drop Piece + Vertical Dashed Guide + Curved Gold Rotation Arrows
    if (hoverPreview.visible && !this.collapsed) {
      this.drawHoverAimPreview(
        ctx,
        hoverPreview.pieceId,
        hoverPreview.xNorm,
        hoverPreview.angleDeg
      );
    }

    // 7. Ambient Wind Dust Motes, Diagonal Gust Streaks & Floating Temple Leaves
    if (Math.abs(this.currentWindKmh) >= 2.2) {
      const windSign = Math.sign(this.currentWindKmh);
      const streakAlpha = Math.min(0.42, (Math.abs(this.currentWindKmh) / 10) * 0.38);
      ctx.save();
      ctx.strokeStyle = `rgba(224, 242, 254, ${streakAlpha.toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const seedX = ((i * 73 + (this.simTimeMs * 0.22 * windSign)) % (WORLD_WIDTH + 60) + (WORLD_WIDTH + 60)) % (WORLD_WIDTH + 60) - 30;
        const seedY = 70 + ((i * 89) % 410);
        ctx.beginPath();
        ctx.moveTo(seedX, seedY);
        ctx.lineTo(seedX + windSign * 34, seedY + 11);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const p of this.windParticles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = p.alpha * (Math.abs(this.currentWindKmh) > 0.4 ? 1 : 0.45);
      if (p.isLeaf) {
        ctx.fillStyle = '#A3E635';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.4, p.size * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
    return tx;
  }

  private drawSeesawPlank(ctx: CanvasRenderingContext2D): void {
    const w = this.plankWidth;
    const h = PLANK_HEIGHT;
    const tiltAbs = Math.abs(this.plank.angle);
    const danger = Math.max(0, (tiltAbs - 0.24) / 0.2);

    ctx.save();
    ctx.translate(this.plank.position.x, this.plank.position.y);
    ctx.rotate(this.plank.angle);

    // Subtle warning amber-red glow on heavy tilt
    ctx.shadowColor =
      danger > 0.35
        ? `rgba(239, 68, 68, ${Math.min(0.65, danger * 0.7)})`
        : 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = danger > 0.35 ? 16 : 10;
    ctx.shadowOffsetY = 4;

    const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    grad.addColorStop(0, '#D8964A');
    grad.addColorStop(0.28, '#B8712D');
    grad.addColorStop(0.8, '#874D19');
    grad.addColorStop(1, '#5A300C');

    const r = 6;
    const x = -w / 2;
    const y = -h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Sunlit top bevel highlight
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(255, 224, 158, 0.58)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 1.5);
    ctx.lineTo(x + w - 8, y + 1.5);
    ctx.stroke();

    // Carved temple filigree grooves along side face
    ctx.strokeStyle = 'rgba(62, 29, 6, 0.55)';
    ctx.lineWidth = 1.25;
    for (let sx = x + 18; sx <= x + w - 26; sx += 22) {
      ctx.beginPath();
      ctx.arc(sx, 0, 4.5, 0, Math.PI * 1.4);
      ctx.stroke();
    }

    // Center bronze pivot notch accent
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(48, 22, 4, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  }

  private drawFulcrumStone(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.translate(CENTER_X, FULCRUM_Y);

    // Chiseled triangular stone base rising right up under plank center
    const grad = ctx.createLinearGradient(-34, 4, 34, 62);
    grad.addColorStop(0, '#A8A29E');
    grad.addColorStop(0.35, '#78716C');
    grad.addColorStop(0.75, '#57534E');
    grad.addColorStop(1, '#3F3A36');

    ctx.beginPath();
    ctx.moveTo(-42, 60);
    ctx.quadraticCurveTo(-40, 52, -32, 40);
    ctx.lineTo(-9, 9);
    ctx.quadraticCurveTo(0, -2, 9, 9);
    ctx.lineTo(32, 40);
    ctx.quadraticCurveTo(40, 52, 42, 60);
    ctx.quadraticCurveTo(0, 64, -42, 60);
    ctx.closePath();

    ctx.fillStyle = grad;
    ctx.fill();

    // Mossy courtyard patina patches
    ctx.save();
    ctx.clip();
    const mossLeft = ctx.createRadialGradient(-20, 42, 2, -16, 44, 24);
    mossLeft.addColorStop(0, 'rgba(132, 204, 22, 0.85)');
    mossLeft.addColorStop(0.6, 'rgba(77, 124, 15, 0.72)');
    mossLeft.addColorStop(1, 'rgba(77, 124, 15, 0)');
    ctx.fillStyle = mossLeft;
    ctx.fillRect(-45, 22, 48, 42);

    const mossTop = ctx.createRadialGradient(8, 22, 2, 10, 24, 22);
    mossTop.addColorStop(0, 'rgba(163, 230, 53, 0.72)');
    mossTop.addColorStop(0.65, 'rgba(101, 163, 13, 0.55)');
    mossTop.addColorStop(1, 'rgba(101, 163, 13, 0)');
    ctx.fillStyle = mossTop;
    ctx.fillRect(-8, 6, 42, 36);

    // Sunlit stone rim on top-left face
    ctx.strokeStyle = 'rgba(255, 244, 214, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-36, 48);
    ctx.lineTo(-4, 6);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(28, 25, 23, 0.88)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-42, 60);
    ctx.quadraticCurveTo(-40, 52, -32, 40);
    ctx.lineTo(-9, 9);
    ctx.quadraticCurveTo(0, -2, 9, 9);
    ctx.lineTo(32, 40);
    ctx.quadraticCurveTo(40, 52, 42, 60);
    ctx.quadraticCurveTo(0, 64, -42, 60);
    ctx.closePath();
    ctx.stroke();

    // Bronze center pin cap
    ctx.fillStyle = '#FBBF24';
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 2, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawHoverAimPreview(
    ctx: CanvasRenderingContext2D,
    pieceId: StackStormPieceId,
    xNorm: number,
    angleDeg: number
  ): void {
    const { x, y } = this.getHoverWorldPos(xNorm);
    const bobOffset = Math.sin(this.simTimeMs * 0.0045) * 3.5;
    const hoverY = y + bobOffset;
    const comOffset = getPieceComOffset(pieceId);
    const spec = STACK_PIECE_SPECS[pieceId];
    const ringRadius = Math.max(spec.width, spec.height) * 0.56 + 18;

    // 1. Vertical dashed golden drop trajectory arrow down toward current tower/plank
    const guideEndY = Math.min(this.getCurrentTopWorldY() - 18, FULCRUM_Y - 26);
    if (guideEndY > hoverY + 46) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 234, 165, 0.78)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(x, hoverY + spec.height * 0.45 + 10);
      ctx.lineTo(x, guideEndY - 8);
      ctx.stroke();

      // Downward arrowhead triangle
      ctx.setLineDash([]);
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.moveTo(x, guideEndY);
      ctx.lineTo(x - 6, guideEndY - 9);
      ctx.lineTo(x + 6, guideEndY - 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Curved golden rotation arrows haloing the piece (matching screenshot)
    ctx.save();
    ctx.translate(x, hoverY);
    const arrowAngles = [
      [-Math.PI * 0.78, -Math.PI * 0.22],
      [Math.PI * 0.22, Math.PI * 0.78],
    ];
    for (const [startA, endA] of arrowAngles) {
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.86)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius, startA, endA);
      ctx.stroke();

      // Arrow tip at endA
      const tipX = Math.cos(endA) * ringRadius;
      const tipY = Math.sin(endA) * ringRadius;
      const tangentA = endA + Math.PI / 2;
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(
        tipX + Math.cos(tangentA) * 6,
        tipY + Math.sin(tangentA) * 6
      );
      ctx.lineTo(
        tipX - Math.cos(tangentA - 0.8) * 7,
        tipY - Math.sin(tangentA - 0.8) * 7
      );
      ctx.lineTo(
        tipX - Math.cos(tangentA + 0.8) * 7,
        tipY - Math.sin(tangentA + 0.8) * 7
      );
      ctx.closePath();
      ctx.fill();
    }

    // Subtle golden aura behind piece
    const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, ringRadius + 10);
    halo.addColorStop(0, 'rgba(251, 191, 36, 0.22)');
    halo.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, ringRadius + 10, 0, Math.PI * 2);
    ctx.fill();

    // 3. Draw actual piece with matching angle and CoM offset
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;
    drawStackPiece(ctx, pieceId, comOffset.x, comOffset.y);

    ctx.restore();
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    Matter.Events.off(this.engine, 'collisionStart', this.collisionHandler);
    Matter.Events.off(this.engine, 'beforeUpdate', this.beforeUpdateHandler);
    Matter.Composite.clear(this.world, false);
    Matter.Engine.clear(this.engine);
    this.droppedBodies = [];
    this.impactCooldowns.clear();
  }
}
