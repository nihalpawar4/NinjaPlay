import Matter from 'matter-js';
import { StackStormPieceId } from '../../types/game';

export interface StackPieceSpec {
  id: StackStormPieceId;
  label: string;
  width: number;
  height: number;
  density: number;
  friction: number;
  frictionStatic: number;
  restitution: number;
  heavy: boolean;
  windDrag: number;
  isRound?: boolean;
}

export interface StackBodyPlugin {
  pieceId: StackStormPieceId;
  comOffsetX: number;
  comOffsetY: number;
  width: number;
  height: number;
  heavy: boolean;
  windDrag: number;
  isRound?: boolean;
  heavyBrass?: boolean;
  wetStone?: boolean;
  landed: boolean;
  spawnedAt: number;
}

export interface StackPieceModifiers {
  frictionScale?: number;
  massScale?: number;
  heavyBrass?: boolean;
  wetStone?: boolean;
}

export const STACK_PIECE_SPECS: Record<StackStormPieceId, StackPieceSpec> = {
  redBrick: {
    id: 'redBrick',
    label: 'Clay Brick',
    width: 96,
    height: 38,
    density: 0.0022,
    friction: 0.92,
    frictionStatic: 1.0,
    restitution: 0.03,
    heavy: true,
    windDrag: 0.45,
  },
  oakBeam: {
    id: 'oakBeam',
    label: 'Carved Oak',
    width: 64,
    height: 56,
    density: 0.0014,
    friction: 0.86,
    frictionStatic: 0.95,
    restitution: 0.05,
    heavy: false,
    windDrag: 0.8,
  },
  riverStone: {
    id: 'riverStone',
    label: 'River Stone',
    width: 90,
    height: 34,
    density: 0.0024,
    friction: 0.84,
    frictionStatic: 0.92,
    restitution: 0.04,
    heavy: true,
    windDrag: 0.35,
  },
  tinCan: {
    id: 'tinCan',
    label: 'Ribbed Tin',
    width: 60,
    height: 72,
    density: 0.0012,
    friction: 0.68,
    frictionStatic: 0.78,
    restitution: 0.08,
    heavy: false,
    windDrag: 1.05,
  },
  mustardMug: {
    id: 'mustardMug',
    label: 'Temple Mug',
    width: 72,
    height: 60,
    density: 0.0015,
    friction: 0.76,
    frictionStatic: 0.86,
    restitution: 0.05,
    heavy: false,
    windDrag: 0.85,
  },
  slateBlock: {
    id: 'slateBlock',
    label: 'Carved Slate',
    width: 108,
    height: 48,
    density: 0.0023,
    friction: 0.94,
    frictionStatic: 1.0,
    restitution: 0.02,
    heavy: true,
    windDrag: 0.5,
  },
  watermelon: {
    id: 'watermelon',
    label: 'Watermelon',
    width: 64,
    height: 64,
    density: 0.0016,
    friction: 0.84,
    frictionStatic: 0.96,
    restitution: 0.09,
    heavy: false,
    windDrag: 0.95,
    isRound: true,
  },
  oakLBlock: {
    id: 'oakLBlock',
    label: 'Timber L-Joint',
    width: 78,
    height: 68,
    density: 0.00155,
    friction: 0.88,
    frictionStatic: 0.96,
    restitution: 0.04,
    heavy: false,
    windDrag: 0.85,
  },
};

function createRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Computes the visual offset from Matter center-of-mass when creating a piece centered around (0,0),
 * ensuring canvas drawing matches the Matter.js physics collider at every rotation angle.
 */
export function getPieceComOffset(pieceId: StackStormPieceId): { x: number; y: number } {
  if (pieceId === 'mustardMug') {
    // Cup (-7, 0, 54x60) + Handle (26, 1, 14x34)
    const body = createRawCompoundBody(pieceId);
    return { x: body.position.x, y: body.position.y };
  }
  if (pieceId === 'oakLBlock') {
    const body = createRawCompoundBody(pieceId);
    return { x: body.position.x, y: body.position.y };
  }
  return { x: 0, y: 0 };
}

function createRawCompoundBody(
  pieceId: StackStormPieceId,
  mods: StackPieceModifiers = {}
): Matter.Body {
  const spec = STACK_PIECE_SPECS[pieceId];
  const frictionScale = mods.frictionScale ?? 1;
  const massScale = mods.massScale ?? 1;
  const friction = Number((spec.friction * frictionScale).toFixed(3));
  const frictionStatic = Number((spec.frictionStatic * frictionScale).toFixed(3));
  const opts = {
    density: spec.density * massScale,
    friction,
    frictionStatic,
    restitution: spec.restitution,
  };

  if (pieceId === 'mustardMug') {
    const cup = Matter.Bodies.rectangle(-7, 0, 54, 60, {
      ...opts,
      chamfer: { radius: 5 },
    });
    const handle = Matter.Bodies.rectangle(26, 1, 14, 34, {
      ...opts,
      chamfer: { radius: 6 },
    });
    return Matter.Body.create({
      parts: [cup, handle],
      friction,
      frictionStatic,
      restitution: spec.restitution,
      frictionAir: 0.015,
    });
  }

  // oakLBlock: flush non-overlapping upright pillar + wide base foot
  const verticalPost = Matter.Bodies.rectangle(-21, -18, 34, 34, {
    ...opts,
    chamfer: { radius: 4 },
  });
  const baseBeam = Matter.Bodies.rectangle(0, 16, 76, 34, {
    ...opts,
    chamfer: { radius: 4 },
  });
  return Matter.Body.create({
    parts: [verticalPost, baseBeam],
    friction,
    frictionStatic,
    restitution: spec.restitution,
    frictionAir: 0.014,
  });
}

/**
 * Factory creating a richly configured Matter.js rigid body for Stack Storm.
 */
export function createStackPieceBody(
  pieceId: StackStormPieceId,
  x: number,
  y: number,
  angleRad: number,
  modifiers: StackPieceModifiers = {}
): Matter.Body {
  const spec = STACK_PIECE_SPECS[pieceId];
  const frictionScale = modifiers.frictionScale ?? 1;
  const massScale = modifiers.massScale ?? 1;
  const friction = Number((spec.friction * frictionScale).toFixed(3));
  const frictionStatic = Number((spec.frictionStatic * frictionScale).toFixed(3));
  const baseOptions: Matter.IBodyDefinition = {
    density: spec.density * massScale,
    friction,
    frictionStatic,
    restitution: spec.restitution,
    frictionAir: 0.014,
    slop: 0.02,
    label: `piece:${pieceId}`,
  };

  let body: Matter.Body;
  let comOffsetX = 0;
  let comOffsetY = 0;

  if (pieceId === 'mustardMug' || pieceId === 'oakLBlock') {
    body = createRawCompoundBody(pieceId, modifiers);
    comOffsetX = body.position.x;
    comOffsetY = body.position.y;
    body.label = `piece:${pieceId}`;
    body.frictionAir = 0.015;
    body.slop = 0.02;
    Matter.Body.setPosition(body, { x, y });
  } else if (pieceId === 'watermelon') {
    body = Matter.Bodies.circle(x, y, 32, baseOptions);
  } else if (pieceId === 'riverStone') {
    body = Matter.Bodies.rectangle(x, y, spec.width, spec.height, {
      ...baseOptions,
      chamfer: { radius: 15 },
    });
  } else if (pieceId === 'redBrick') {
    body = Matter.Bodies.rectangle(x, y, spec.width, spec.height, {
      ...baseOptions,
      chamfer: { radius: 5 },
    });
  } else if (pieceId === 'oakBeam') {
    body = Matter.Bodies.rectangle(x, y, spec.width, spec.height, {
      ...baseOptions,
      chamfer: { radius: 6 },
    });
  } else if (pieceId === 'tinCan') {
    body = Matter.Bodies.rectangle(x, y, spec.width, spec.height, {
      ...baseOptions,
      chamfer: { radius: 4 },
    });
  } else {
    // slateBlock
    body = Matter.Bodies.rectangle(x, y, spec.width, spec.height, {
      ...baseOptions,
      chamfer: { radius: 5 },
    });
  }

  if (angleRad !== 0) {
    Matter.Body.setAngle(body, angleRad);
  }

  const pluginData: StackBodyPlugin = {
    pieceId,
    comOffsetX,
    comOffsetY,
    width: spec.width,
    height: spec.height,
    heavy: spec.heavy,
    windDrag: spec.windDrag,
    isRound: spec.isRound,
    heavyBrass: modifiers.heavyBrass,
    wetStone: modifiers.wetStone,
    landed: false,
    spawnedAt: performance.now(),
  };

  (body as unknown as { plugin: StackBodyPlugin }).plugin = pluginData;
  return body;
}

/**
 * Tactile stylized 2D Canvas painter for every Stack Storm object (no debug boxes or clip art).
 */
export function drawStackPiece(
  ctx: CanvasRenderingContext2D,
  pieceId: StackStormPieceId,
  comOffsetX = 0,
  comOffsetY = 0
): void {
  ctx.save();
  ctx.translate(-comOffsetX, -comOffsetY);

  switch (pieceId) {
    case 'redBrick': {
      const w = 96;
      const h = 38;
      const x = -w / 2;
      const y = -h / 2;

      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, '#EA6B45');
      grad.addColorStop(0.24, '#C84B2E');
      grad.addColorStop(0.75, '#A2331D');
      grad.addColorStop(1, '#732112');

      createRoundedRectPath(ctx, x, y, w, h, 5);
      ctx.fillStyle = grad;
      ctx.fill();

      // Sunlit top bevel lip
      ctx.strokeStyle = 'rgba(255, 198, 152, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 1.5);
      ctx.lineTo(x + w - 6, y + 1.5);
      ctx.stroke();

      // Recessed clay center panel
      const frogW = w * 0.66;
      const frogH = h * 0.42;
      createRoundedRectPath(ctx, -frogW / 2, -frogH / 2, frogW, frogH, 3);
      ctx.fillStyle = 'rgba(92, 23, 12, 0.48)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 154, 118, 0.34)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Weathered stone speckles & clay notches
      ctx.fillStyle = 'rgba(54, 14, 7, 0.38)';
      const dots = [
        [-34, -10, 1.5],
        [-22, 12, 1.4],
        [14, -12, 1.6],
        [33, 9, 1.5],
        [-6, 13, 1.2],
        [27, -7, 1.2],
      ];
      for (const [dx, dy, r] of dots) {
        ctx.beginPath();
        ctx.arc(dx, dy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer ink outline
      createRoundedRectPath(ctx, x, y, w, h, 5);
      ctx.strokeStyle = 'rgba(62, 17, 9, 0.82)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    }

    case 'oakBeam': {
      const w = 64;
      const h = 56;
      const x = -w / 2;
      const y = -h / 2;

      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, '#E9AF58');
      grad.addColorStop(0.35, '#C88032');
      grad.addColorStop(0.8, '#9A571A');
      grad.addColorStop(1, '#703B0E');

      createRoundedRectPath(ctx, x, y, w, h, 6);
      ctx.fillStyle = grad;
      ctx.fill();

      // Subtle beveled top face highlight
      createRoundedRectPath(ctx, x + 3, y + 3, w - 6, h * 0.34, 4);
      const topSheen = ctx.createLinearGradient(0, y + 3, 0, y + h * 0.38);
      topSheen.addColorStop(0, 'rgba(255, 232, 174, 0.55)');
      topSheen.addColorStop(1, 'rgba(255, 232, 174, 0.05)');
      ctx.fillStyle = topSheen;
      ctx.fill();

      // Carved timber grain curves
      ctx.save();
      createRoundedRectPath(ctx, x + 2, y + 2, w - 4, h - 4, 5);
      ctx.clip();
      ctx.strokeStyle = 'rgba(92, 46, 10, 0.42)';
      ctx.lineWidth = 1.35;
      for (let gx = -22; gx <= 24; gx += 9) {
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.bezierCurveTo(
          gx + (gx % 2 === 0 ? 5 : -4),
          -h * 0.15,
          gx + (gx % 2 === 0 ? -4 : 5),
          h * 0.18,
          gx + 1,
          y + h
        );
        ctx.stroke();
      }
      // Teak knot ellipse
      ctx.beginPath();
      ctx.ellipse(9, 4, 5.5, 9, 0.15, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(78, 36, 8, 0.55)';
      ctx.stroke();
      ctx.restore();

      // Chamfer frame stroke
      createRoundedRectPath(ctx, x, y, w, h, 6);
      ctx.strokeStyle = 'rgba(69, 34, 8, 0.85)';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      break;
    }

    case 'riverStone': {
      const w = 90;
      const h = 34;
      const x = -w / 2;
      const y = -h / 2;

      const grad = ctx.createRadialGradient(-14, -10, 4, 0, 0, 50);
      grad.addColorStop(0, '#CBD5DF');
      grad.addColorStop(0.45, '#94A1AF');
      grad.addColorStop(0.85, '#647180');
      grad.addColorStop(1, '#434E5B');

      createRoundedRectPath(ctx, x, y, w, h, 16);
      ctx.fillStyle = grad;
      ctx.fill();

      // Soft upper moonlight/sunlight rim
      ctx.beginPath();
      ctx.ellipse(-6, -9, 31, 5.5, -0.04, Math.PI, Math.PI * 2);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.52)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Natural mineral flecks
      ctx.fillStyle = 'rgba(30, 41, 59, 0.34)';
      const stoneSpecks = [
        [-24, 3, 1.6],
        [-10, -4, 1.3],
        [8, 6, 1.8],
        [23, -2, 1.4],
        [15, 8, 1.1],
        [-30, -3, 1.2],
      ];
      for (const [sx, sy, sr] of stoneSpecks) {
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(132, 169, 98, 0.35)';
      ctx.beginPath();
      ctx.ellipse(27, 6, 7, 3.2, -0.2, 0, Math.PI * 2);
      ctx.fill();

      createRoundedRectPath(ctx, x, y, w, h, 16);
      ctx.strokeStyle = 'rgba(35, 43, 53, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    }

    case 'tinCan': {
      const w = 60;
      const h = 72;
      const x = -w / 2;
      const y = -h / 2;

      const metalGrad = ctx.createLinearGradient(x, 0, x + w, 0);
      metalGrad.addColorStop(0, '#5A636E');
      metalGrad.addColorStop(0.18, '#B8C1CC');
      metalGrad.addColorStop(0.36, '#F4F7FA');
      metalGrad.addColorStop(0.54, '#CFD6DF');
      metalGrad.addColorStop(0.8, '#818B97');
      metalGrad.addColorStop(1, '#474F59');

      createRoundedRectPath(ctx, x, y, w, h, 4);
      ctx.fillStyle = metalGrad;
      ctx.fill();

      // Corrugated horizontal ribs
      for (let ry = y + 10; ry <= y + h - 10; ry += 5.5) {
        ctx.strokeStyle = 'rgba(42, 48, 56, 0.48)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x + 2, ry);
        ctx.lineTo(x + w - 2, ry);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 3, ry + 1.4);
        ctx.lineTo(x + w - 3, ry + 1.4);
        ctx.stroke();
      }

      // Rolled top & bottom tin seam rims
      ctx.fillStyle = '#E2E8F0';
      createRoundedRectPath(ctx, x - 1, y, w + 2, 6, 3);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      createRoundedRectPath(ctx, x - 1, y + h - 5, w + 2, 5, 2.5);
      ctx.fill();
      ctx.stroke();

      createRoundedRectPath(ctx, x, y, w, h, 4);
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    }

    case 'mustardMug': {
      // Handle at (26, 1) connected behind cup at (-7, 0)
      ctx.save();
      ctx.strokeStyle = '#925B11';
      ctx.lineWidth = 11.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(17, 1, 15.5, -Math.PI * 0.48, Math.PI * 0.48);
      ctx.stroke();

      ctx.strokeStyle = '#E3A42B';
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.arc(17, 1, 15.5, -Math.PI * 0.46, Math.PI * 0.46);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 240, 185, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(18, -1, 16.2, -Math.PI * 0.42, 0.15);
      ctx.stroke();
      ctx.restore();

      // Main ceramic cup body (-7, 0, w=54, h=60)
      const cx = -34;
      const cy = -30;
      const cw = 54;
      const ch = 60;

      const cupGrad = ctx.createLinearGradient(cx, 0, cx + cw, 0);
      cupGrad.addColorStop(0, '#9E6112');
      cupGrad.addColorStop(0.24, '#E7A62B');
      cupGrad.addColorStop(0.45, '#F8C958');
      cupGrad.addColorStop(0.82, '#C8801C');
      cupGrad.addColorStop(1, '#7D4A0A');

      createRoundedRectPath(ctx, cx, cy, cw, ch, 7);
      ctx.fillStyle = cupGrad;
      ctx.fill();

      // Dark glazed coffee interior hint & glazed top lip
      ctx.fillStyle = '#4A2B08';
      ctx.beginPath();
      ctx.ellipse(-7, cy + 4, cw * 0.43, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-7, cy + 4, cw * 0.46, 4.4, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Vertical glossy ceramic sheen
      createRoundedRectPath(ctx, cx + 10, cy + 10, 7, ch - 18, 3);
      ctx.fillStyle = 'rgba(255, 250, 224, 0.36)';
      ctx.fill();

      createRoundedRectPath(ctx, cx, cy, cw, ch, 7);
      ctx.strokeStyle = 'rgba(71, 39, 7, 0.88)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    }

    case 'slateBlock': {
      const w = 108;
      const h = 48;
      const x = -w / 2;
      const y = -h / 2;

      const slateGrad = ctx.createLinearGradient(0, y, 0, y + h);
      slateGrad.addColorStop(0, '#626D7A');
      slateGrad.addColorStop(0.22, '#444E5A');
      slateGrad.addColorStop(0.85, '#2E3640');
      slateGrad.addColorStop(1, '#1E242C');

      createRoundedRectPath(ctx, x, y, w, h, 5);
      ctx.fillStyle = slateGrad;
      ctx.fill();

      // Carved stone relief inset panel
      createRoundedRectPath(ctx, x + 7, y + 6, w - 14, h - 12, 3);
      ctx.fillStyle = 'rgba(20, 26, 33, 0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(156, 168, 184, 0.38)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Etched temple guardian frieze motifs (3 stylized carved pillars/figures)
      const glyphs = [-28, 0, 28];
      for (const gx of glyphs) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
        // Headstone medallion
        ctx.beginPath();
        ctx.arc(gx, -7, 4.2, 0, Math.PI * 2);
        ctx.fill();
        // Shoulders & temple robe glyph
        ctx.beginPath();
        ctx.moveTo(gx - 8, 12);
        ctx.lineTo(gx - 5, -1);
        ctx.lineTo(gx + 5, -1);
        ctx.lineTo(gx + 8, 12);
        ctx.closePath();
        ctx.fill();
        // Center diamond jewel highlight
        ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
        ctx.beginPath();
        ctx.moveTo(gx, 1);
        ctx.lineTo(gx + 3, 5);
        ctx.lineTo(gx, 9);
        ctx.lineTo(gx - 3, 5);
        ctx.closePath();
        ctx.fill();
      }

      // Chisel edge highlight
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.45)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 1.5);
      ctx.lineTo(x + w - 6, y + 1.5);
      ctx.stroke();

      createRoundedRectPath(ctx, x, y, w, h, 5);
      ctx.strokeStyle = 'rgba(15, 20, 26, 0.9)';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      break;
    }

    case 'watermelon': {
      const r = 32;
      const bodyGrad = ctx.createRadialGradient(-10, -11, 4, 0, 0, r);
      bodyGrad.addColorStop(0, '#A3E635');
      bodyGrad.addColorStop(0.28, '#4D9E24');
      bodyGrad.addColorStop(0.75, '#1D6B21');
      bodyGrad.addColorStop(1, '#093812');

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      // Wavy dark emerald stripes clipped cleanly to circle
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
      ctx.clip();

      const stripeOffsets = [-21, -10.5, 0, 10.5, 21];
      ctx.strokeStyle = 'rgba(5, 46, 22, 0.78)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (const sx of stripeOffsets) {
        ctx.beginPath();
        ctx.moveTo(sx * 0.55, -r);
        ctx.bezierCurveTo(
          sx - 4,
          -r * 0.35,
          sx + 4,
          r * 0.35,
          sx * 0.55,
          r
        );
        ctx.stroke();
      }
      ctx.restore();

      // Stem nub on crown
      ctx.strokeStyle = '#654321';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r + 2);
      ctx.quadraticCurveTo(3, -r - 3, 6, -r - 2);
      ctx.stroke();

      // Glossy sunlight reflection arc
      ctx.fillStyle = 'rgba(247, 254, 231, 0.45)';
      ctx.beginPath();
      ctx.ellipse(-11, -12, 8.5, 4.2, -0.58, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(6, 40, 15, 0.88)';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      break;
    }

    case 'oakLBlock': {
      // Compound L shape: vertical top pillar (-38..-4, -35..-1), horizontal base (-38..38, -1..33)
      ctx.beginPath();
      ctx.moveTo(-38, -32);
      ctx.quadraticCurveTo(-38, -35, -34, -35);
      ctx.lineTo(-8, -35);
      ctx.quadraticCurveTo(-4, -35, -4, -31);
      ctx.lineTo(-4, -5);
      ctx.quadraticCurveTo(-4, -1, 0, -1);
      ctx.lineTo(34, -1);
      ctx.quadraticCurveTo(38, -1, 38, 3);
      ctx.lineTo(38, 29);
      ctx.quadraticCurveTo(38, 33, 34, 33);
      ctx.lineTo(-34, 33);
      ctx.quadraticCurveTo(-38, 33, -38, 29);
      ctx.closePath();

      const grad = ctx.createLinearGradient(-38, -35, 38, 33);
      grad.addColorStop(0, '#E39B4B');
      grad.addColorStop(0.45, '#BA6E28');
      grad.addColorStop(1, '#784011');
      ctx.fillStyle = grad;
      ctx.fill();

      // Inner carved groove + lotus leaf scroll engraving
      ctx.save();
      ctx.strokeStyle = 'rgba(68, 32, 6, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-30, -25);
      ctx.lineTo(-12, -25);
      ctx.lineTo(-12, 7);
      ctx.lineTo(29, 7);
      ctx.lineTo(29, 25);
      ctx.lineTo(-30, 25);
      ctx.closePath();
      ctx.stroke();

      // Scrollwork filigree in L corner
      ctx.strokeStyle = 'rgba(254, 215, 170, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-22, -16);
      ctx.quadraticCurveTo(-22, 16, 16, 16);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-18, 16, 5.5, 0, Math.PI * 1.5);
      ctx.stroke();
      ctx.restore();

      // Re-stroke crisp outer bevel contour
      ctx.beginPath();
      ctx.moveTo(-38, -32);
      ctx.quadraticCurveTo(-38, -35, -34, -35);
      ctx.lineTo(-8, -35);
      ctx.quadraticCurveTo(-4, -35, -4, -31);
      ctx.lineTo(-4, -5);
      ctx.quadraticCurveTo(-4, -1, 0, -1);
      ctx.lineTo(34, -1);
      ctx.quadraticCurveTo(38, -1, 38, 3);
      ctx.lineTo(38, 29);
      ctx.quadraticCurveTo(38, 33, 34, 33);
      ctx.lineTo(-34, 33);
      ctx.quadraticCurveTo(-38, 33, -38, 29);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(58, 26, 6, 0.88)';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

/**
 * Renders a crisp high-DPI thumbnail preview of a Stack Storm piece onto a small HUD canvas.
 */
export function renderPieceThumbnail(
  canvas: HTMLCanvasElement,
  pieceId: StackStormPieceId
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = canvas.clientWidth || 56;
  const cssH = canvas.clientHeight || 56;
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssW, cssH);

  const spec = STACK_PIECE_SPECS[pieceId];
  const maxDim = Math.max(spec.width, spec.height, 64);
  const scale = Math.min(0.75, (Math.min(cssW, cssH) - 10) / maxDim);

  ctx.translate(cssW / 2, cssH / 2);
  ctx.scale(scale, scale);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  drawStackPiece(ctx, pieceId, 0, 0);
  ctx.restore();
}
