import { HERO_CATALOG, getHeroMeta, getPetMeta } from '../../data/catalog';
import { HeroId, PetId } from '../../types/game';
import { MonsoonLaneEngine, MonsoonPlatformRuntime } from './monsoonEngine';

interface TrimmedSprite {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

/**
 * Crops empty transparent borders so every Hero's boots and Pet's paws
 * align at y = 0 on stone/terracotta steps with zero floating gaps.
 */
function buildTrimmedSprite(img: HTMLImageElement, trimBottomStripPct = 0): TrimmedSprite {
  const sw = img.naturalWidth || 128;
  const sh = img.naturalHeight || 128;
  const off = document.createElement('canvas');
  off.width = sw;
  off.height = sh;
  const ctx = off.getContext('2d');
  if (!ctx) return { canvas: off, w: sw, h: sh };

  ctx.drawImage(img, 0, 0);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, sw, sh).data;
  } catch {
    return { canvas: off, w: sw, h: sh };
  }

  let minX = sw;
  let minY = sh;
  let maxX = -1;
  let maxY = -1;
  const effectiveMaxRow = Math.floor(sh * (1 - trimBottomStripPct));

  for (let y = 0; y < effectiveMaxRow; y++) {
    const rowOff = y * sw * 4;
    for (let x = 0; x < sw; x++) {
      const a = data[rowOff + x * 4 + 3];
      if (a > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return { canvas: off, w: sw, h: sh };
  }

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const cropped = document.createElement('canvas');
  cropped.width = cw;
  cropped.height = ch;
  const cctx = cropped.getContext('2d');
  if (cctx) {
    cctx.drawImage(off, minX, minY, cw, ch, 0, 0, cw, ch);
  }
  return { canvas: cropped, w: cw, h: ch };
}

export class MonsoonLaneRenderer {
  private bgImg: HTMLImageElement | null = null;
  private heroSprites = new Map<HeroId, TrimmedSprite>();
  private customSprites = new Map<string, TrimmedSprite>();
  private petSprite: TrimmedSprite | null = null;
  private platformCache = new Map<string, HTMLCanvasElement>();
  private disposed = false;

  constructor(equippedHero: HeroId, equippedPet: PetId) {
    const bg = new Image();
    bg.onload = () => {
      if (!this.disposed) this.bgImg = bg;
    };
    bg.src = '/assets/monsoonlane/courtyard-backdrop.jpg';

    // Preload all 6 Heroes cleanly (equipped hero first + rival heroes in multiplayer)
    this.preloadHero(equippedHero);
    for (const h of HERO_CATALOG) {
      if (h.id !== equippedHero) {
        this.preloadHero(h.id);
      }
    }

    this.preloadPet(equippedPet);
    for (const rivalSrc of ['/assets/pets/rabbit.png', '/assets/pets/fox.png', '/assets/pets/tiger.png']) {
      this.preloadCustomSprite(rivalSrc);
    }
  }

  private preloadCustomSprite(src: string): void {
    const img = new Image();
    img.onload = () => {
      if (!this.disposed) {
        this.customSprites.set(src, buildTrimmedSprite(img, 0.01));
      }
    };
    img.src = src;
  }

  private preloadHero(heroId: HeroId): void {
    const meta = getHeroMeta(heroId);
    const src = meta.angles[1]?.src ?? meta.previewImage;
    const img = new Image();
    img.onload = () => {
      if (!this.disposed) {
        this.heroSprites.set(heroId, buildTrimmedSprite(img, 0));
      }
    };
    img.src = src;
  }

  public preloadPet(petId: PetId): void {
    const pet = getPetMeta(petId);
    const img = new Image();
    img.onload = () => {
      if (!this.disposed) {
        // Trim any bottom ground-strip sliver cleanly on starter rabbit cutout
        this.petSprite = buildTrimmedSprite(img, petId === 'rabbit' ? 0.08 : 0.01);
      }
    };
    img.src = pet.image;
  }

  public dispose(): void {
    this.disposed = true;
    this.platformCache.clear();
  }

  private getPlatformSprite(plat: MonsoonPlatformRuntime): HTMLCanvasElement {
    const key = `${plat.kind}:${plat.w}x${plat.h}`;
    const existing = this.platformCache.get(key);
    if (existing) return existing;

    const c = document.createElement('canvas');
    const padX = 6;
    const padTop = 8;
    c.width = (plat.w + padX * 2) * 2;
    c.height = (plat.h + padTop + 8) * 2;
    const ctx = c.getContext('2d');
    if (!ctx) return c;

    ctx.scale(2, 2);
    ctx.translate(padX, padTop);

    const w = plat.w;
    const h = plat.h;

    if (plat.kind === 'terracotta') {
      // Warm clay brickwork base + scalloped terracotta tile ridge cap
      const brickGrad = ctx.createLinearGradient(0, 0, 0, h);
      brickGrad.addColorStop(0, '#B45309');
      brickGrad.addColorStop(0.45, '#9A3412');
      brickGrad.addColorStop(1, '#451A03');
      ctx.fillStyle = brickGrad;
      ctx.beginPath();
      ctx.roundRect(2, 4, w - 4, h - 4, [2, 2, 7, 7]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 237, 213, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Masonry lines
      ctx.strokeStyle = 'rgba(42, 18, 5, 0.55)';
      ctx.lineWidth = 1;
      for (let bx = 20; bx < w - 12; bx += 22) {
        ctx.beginPath();
        ctx.moveTo(bx, 10);
        ctx.lineTo(bx, h - 2);
        ctx.stroke();
      }

      // Scalloped warm terracotta clay roof ridge tiles along top edge
      const tileW = 16;
      const count = Math.ceil(w / tileW);
      for (let i = 0; i < count; i++) {
        const tx = i * tileW;
        const tw = Math.min(tileW, w - tx);
        const tGrad = ctx.createLinearGradient(tx, -3, tx, 9);
        tGrad.addColorStop(0, '#FDBA74');
        tGrad.addColorStop(0.45, '#EA580C');
        tGrad.addColorStop(1, '#7C2D12');
        ctx.fillStyle = tGrad;
        ctx.beginPath();
        ctx.roundRect(tx, -2, tw - 0.5, 10, [6, 6, 4, 4]);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 247, 237, 0.45)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(tx + 3, 0);
        ctx.lineTo(tx + tw - 4, 0);
        ctx.stroke();
      }
    } else if (plat.kind === 'summit') {
      // Grand temple balcony masonry + carved sandstone lattice + ornate gold cap
      const wallGrad = ctx.createLinearGradient(0, 0, 0, h);
      wallGrad.addColorStop(0, '#9A6F44');
      wallGrad.addColorStop(0.55, '#6E4C2B');
      wallGrad.addColorStop(1, '#3D2714');
      ctx.fillStyle = wallGrad;
      ctx.beginPath();
      ctx.roundRect(0, 2, w, h - 2, [4, 4, 8, 8]);
      ctx.fill();
      ctx.strokeStyle = '#FCD34D';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(2, 2, w - 4, h - 5);

      // Emerald & golden mossy sunlit overhang cap
      const topGrad = ctx.createLinearGradient(0, -3, 0, 7);
      topGrad.addColorStop(0, '#FEF08A');
      topGrad.addColorStop(0.5, '#D97706');
      topGrad.addColorStop(1, '#78350F');
      ctx.fillStyle = topGrad;
      ctx.beginPath();
      ctx.roundRect(-2, -3, w + 4, 9, 4);
      ctx.fill();
    } else {
      // Carved sandstone step with lush emerald moss overhang cushion
      const stoneGrad = ctx.createLinearGradient(0, 2, 0, h);
      stoneGrad.addColorStop(0, plat.kind === 'crumble' ? '#64748B' : '#786D58');
      stoneGrad.addColorStop(0.55, plat.kind === 'crumble' ? '#475569' : '#4E4638');
      stoneGrad.addColorStop(1, '#262119');
      ctx.fillStyle = stoneGrad;
      ctx.beginPath();
      ctx.roundRect(0, 2, w, h - 2, [3, 3, 7, 7]);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 251, 235, 0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Carved sandstone block joints + relief niches
      ctx.strokeStyle = 'rgba(15, 12, 8, 0.55)';
      for (let x = 28; x < w - 16; x += 34) {
        ctx.beginPath();
        ctx.moveTo(x, 7);
        ctx.lineTo(x, h - 3);
        ctx.stroke();
        ctx.strokeRect(x - 20, 10, 14, Math.max(5, h - 15));
      }

      // Lush wet mossy green top cushion
      const mossGrad = ctx.createLinearGradient(0, -4, 0, 7);
      mossGrad.addColorStop(0, plat.kind === 'crumble' ? '#A3E635' : '#84CC16');
      mossGrad.addColorStop(0.6, '#4D7C0F');
      mossGrad.addColorStop(1, '#1A2E05');
      ctx.fillStyle = mossGrad;
      ctx.beginPath();
      ctx.moveTo(1, 5);
      ctx.quadraticCurveTo(w * 0.25, -4, w * 0.5, 2);
      ctx.quadraticCurveTo(w * 0.78, -4, w - 1, 5);
      ctx.lineTo(w - 1, 7);
      ctx.lineTo(1, 7);
      ctx.closePath();
      ctx.fill();

      // Wet sunlit rim gleam
      ctx.strokeStyle = 'rgba(254, 249, 195, 0.52)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(6, 1);
      ctx.lineTo(w - 6, 1);
      ctx.stroke();
    }

    this.platformCache.set(key, c);
    return c;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    engine: MonsoonLaneEngine,
    viewW: number,
    viewH: number,
    equippedHero: HeroId
  ): void {
    engine.setViewportSize(viewW, viewH);
    const camX = engine.cameraX;
    const camY = engine.cameraY;

    // 1. Seamless Vertical Parallax Sunlit Courtyard Backdrop + Sunlight Rays
    this.drawBackdropAndCanopy(ctx, engine, viewW, viewH, camX, camY);

    ctx.save();
    ctx.translate(-camX, -camY);

    // 2. Reflective Wet Puddles & Water Basins
    for (const p of engine.puddles) {
      this.drawPuddle(ctx, p.left, p.surfaceY, p.right - p.left, engine.elapsedSec);
    }

    // 3. Platforms (Mossy Carved Stone Steps, Terracotta Roofs, Crumbles, Summit Balconies)
    for (const plat of engine.platforms) {
      if (plat.state === 'fallen') continue;
      const py = plat.y + plat.shakeOffsetY;
      if (py > camY + viewH + 80 || py + plat.h < camY - 80) continue;

      const sprite = this.getPlatformSprite(plat);
      ctx.save();
      if (plat.state === 'wobble') {
        ctx.globalAlpha = 0.85;
      }
      ctx.drawImage(sprite, plat.x - 6, py - 8, plat.w + 12, plat.h + 16);
      if (plat.kind === 'summit') {
        // Ornate carved golden finial pillars flanking summit rescue balcony
        this.drawSummitRailing(ctx, plat.x, py, plat.w);
      }
      ctx.restore();
    }

    // 4. Interactive Wooden Seesaw Catapults
    for (const s of engine.seesaws) {
      if (s.cy > camY + viewH + 80 || s.cy < camY - 100) continue;
      this.drawSeesaw(ctx, s.cx, s.cy, s.width, s.tiltRad);
    }

    // 5. Gently Bobbing Folded Paper Boats
    for (const b of engine.boats) {
      const by = b.y + Math.sin(b.bobPhase) * 2.4 + b.dipOffset;
      if (by > camY + viewH + 60 || by < camY - 60) continue;
      this.drawPaperBoat(ctx, b.x, by, b.w, b.dir, engine.elapsedSec);
    }

    // 6. Embossed Golden Paw Coins
    for (const c of engine.coins) {
      if (c.collected) continue;
      const cy = c.y + Math.sin(c.phase) * 5;
      if (cy > camY + viewH + 40 || cy < camY - 40) continue;
      this.drawPawCoin(ctx, c.x, cy, c.phase);
    }

    // 7. Stranded & Released Silk Kites
    for (const k of engine.kites) {
      const kx = k.rescued ? k.flyX : k.x + Math.sin(k.flutterPhase * 0.7) * 4;
      const ky = k.rescued ? k.flyY : k.y + Math.sin(k.flutterPhase) * 5;
      if (ky > camY + viewH + 80 || ky < camY - 120) continue;
      this.drawKite(ctx, kx, ky, k.colorVariant, k.flutterPhase, k.rescued);
    }

    // 8. Expanding Ripple & Jump Aura Rings
    for (const r of engine.rings) {
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.life * 0.85);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.radius, r.radius * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 9. Ghost Multiplayer & Vs Rival Challengers
    engine.ghosts.forEach((g) => {
      if (g.y > camY + viewH + 100 || g.y < camY - 120) return;
      const supportY = engine.findSupportYBelow(g.x, g.y);
      const baseLabel = g.isBotControlled ? `BOT • ${g.name}` : g.name;
      const displayLabel = g.teamName
        ? `${baseLabel} • ${g.teamName === 'GOLD' ? 'G' : 'E'}${g.isTeammate ? ' ALLY' : ''}`
        : baseLabel;
      if (g.spriteSrc) {
        this.drawCustomGhostCharacter(
          ctx,
          g.spriteSrc,
          g.x,
          g.y,
          g.facing,
          0.76,
          displayLabel,
          supportY,
          g.colorHex
        );
      } else {
        this.drawHeroCharacter(
          ctx,
          g.heroId,
          g.x,
          g.y,
          g.facing,
          1,
          1,
          0,
          0.78,
          displayLabel,
          supportY,
          g.colorHex,
          false
        );
      }
    });

    // 10. Autonomous Full-Body 3D Companion Pet
    const petGroundY = engine.findSupportYBelow(engine.pet.x, engine.pet.y);
    const petBob =
      engine.pet.hopHeight > 0
        ? engine.pet.hopHeight
        : Math.abs(Math.sin(engine.pet.idlePhase)) * 2.2;
    this.drawPetCharacter(
      ctx,
      engine.pet.x,
      engine.pet.y - petBob,
      engine.pet.facing,
      petGroundY
    );

    // 11. Active Player's Dynamic Equipped 3D Hero
    const h = engine.hero;
    const strideBob =
      h.grounded && Math.abs(h.vx) > 22 ? Math.abs(Math.sin(h.runPhase)) * 4.8 : 0;
    const idleBreath = h.grounded && Math.abs(h.vx) <= 22 ? 1 + Math.sin(engine.elapsedSec * 3.4) * 0.018 : 1;
    const heroAlpha = h.invulnTimer > 0 ? 0.55 + Math.sin(engine.elapsedSec * 24) * 0.35 : 1;
    const supportY = engine.findSupportYBelow(h.x, h.y);
    const selfLabel = engine.selfIdentity
      ? engine.selfIdentity.teamName
        ? `YOU • ${engine.selfIdentity.teamName === 'GOLD' ? 'GOLD' : 'EMERALD'}`
        : 'YOU'
      : undefined;

    this.drawHeroCharacter(
      ctx,
      equippedHero,
      h.x,
      h.y - strideBob,
      h.facing,
      h.scaleX,
      h.scaleY * idleBreath,
      h.leanRad,
      heroAlpha,
      selfLabel,
      supportY,
      engine.selfIdentity?.colorHex,
      Boolean(engine.selfIdentity)
    );

    // 12. Golden Sparks & Splash Droplets
    for (const p of engine.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    // 13. Foreground Monsoon Diagonal Rain Streaks & Bougainvillea Petals
    this.drawRainAndPetals(ctx, engine);
  }

  private drawBackdropAndCanopy(
    ctx: CanvasRenderingContext2D,
    engine: MonsoonLaneEngine,
    viewW: number,
    viewH: number,
    camX: number,
    camY: number
  ): void {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, viewH);
    skyGrad.addColorStop(0, '#E8C58E');
    skyGrad.addColorStop(0.42, '#C7A275');
    skyGrad.addColorStop(1, '#3B4236');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, viewW, viewH);

    if (this.bgImg) {
      const imgAspect = this.bgImg.naturalWidth / Math.max(1, this.bgImg.naturalHeight);
      const drawW = Math.max(viewW + 36, viewH * imgAspect);
      const drawH = drawW / imgAspect;
      const maxScrollX = Math.max(0, engine.level.courseWidth - viewW);
      const px = maxScrollX > 0 ? -(camX / maxScrollX) * (drawW - viewW) : (viewW - drawW) * 0.5;
      const pyOffset = (-(camY * 0.16) % drawH + drawH) % drawH - drawH;

      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.drawImage(this.bgImg, px, pyOffset, drawW, drawH);
      ctx.drawImage(this.bgImg, px, pyOffset + drawH, drawW, drawH);
      ctx.restore();
    }

    // Distant warm terracotta courtyard roofs & Indian temple arch facades (0.3x parallax)
    const archY = ((-camY * 0.25) % 420 + 420) % 420;
    ctx.save();
    ctx.globalAlpha = 0.34;
    for (let rep = -1; rep <= 2; rep++) {
      const ay = archY + rep * 420;
      ctx.fillStyle = '#9A4A26';
      ctx.beginPath();
      ctx.moveTo(viewW - 115, ay + 60);
      ctx.lineTo(viewW + 10, ay + 25);
      ctx.lineTo(viewW + 10, ay + 150);
      ctx.lineTo(viewW - 102, ay + 150);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#7C3E1D';
      ctx.beginPath();
      ctx.moveTo(-10, ay + 220);
      ctx.lineTo(98, ay + 255);
      ctx.lineTo(86, ay + 360);
      ctx.lineTo(-10, ay + 360);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Volumetric warm sunlit monsoon shafts from top-left
    ctx.save();
    const beamGrad = ctx.createLinearGradient(0, 0, viewW * 0.85, viewH * 0.72);
    beamGrad.addColorStop(0, 'rgba(255, 248, 200, 0.34)');
    beamGrad.addColorStop(0.5, 'rgba(253, 224, 71, 0.12)');
    beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(viewW * 0.56, 0);
    ctx.lineTo(viewW, viewH * 0.65);
    ctx.lineTo(viewW * 0.2, viewH * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Lush foreground-edge mango tree branch (top-left) & bougainvillea blossoms (sides)
    ctx.save();
    const sway = Math.sin(engine.elapsedSec * 1.4) * 3;
    // Upper-left mango foliage & ripe golden mangoes
    ctx.fillStyle = '#2F6B1E';
    ctx.beginPath();
    ctx.ellipse(26 + sway * 0.5, 44, 58, 22, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4D9426';
    ctx.beginPath();
    ctx.ellipse(54 + sway, 62, 40, 15, 0.5, 0, Math.PI * 2);
    ctx.fill();
    // Hanging mangoes
    for (const [mx, my, rot] of [
      [38, 76, 0.2],
      [62, 86, -0.15],
    ] as const) {
      const mGrad = ctx.createRadialGradient(mx - 2, my - 3, 2, mx, my, 12);
      mGrad.addColorStop(0, '#FDE047');
      mGrad.addColorStop(0.55, '#F59E0B');
      mGrad.addColorStop(1, '#65A30D');
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.ellipse(mx + sway * 0.7, my, 7.5, 11, rot, 0, Math.PI * 2);
      ctx.fill();
    }

    // Right wall pink bougainvillea blossoms
    const bloomColors = ['#DB2777', '#EC4899', '#F472B6'];
    const bloomCoords = [
      [viewW - 14, 175],
      [viewW - 28, 198],
      [viewW - 10, 220],
      [viewW - 22, 245],
      [14, viewH * 0.55],
      [28, viewH * 0.58],
    ];
    bloomCoords.forEach(([bx, by], idx) => {
      ctx.fillStyle = bloomColors[idx % bloomColors.length];
      ctx.beginPath();
      ctx.arc(bx - sway * 0.4, by, 10 + (idx % 2) * 3, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  private drawPuddle(
    ctx: CanvasRenderingContext2D,
    left: number,
    surfaceY: number,
    width: number,
    elapsed: number
  ): void {
    ctx.save();
    const grad = ctx.createLinearGradient(0, surfaceY - 4, 0, surfaceY + 46);
    grad.addColorStop(0, 'rgba(186, 230, 253, 0.85)');
    grad.addColorStop(0.35, 'rgba(56, 189, 248, 0.72)');
    grad.addColorStop(1, 'rgba(12, 74, 110, 0.92)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(left, surfaceY, width, 44, [6, 6, 10, 10]);
    ctx.fill();

    // Animated golden sun reflection shimmer lines on puddle surface
    ctx.strokeStyle = 'rgba(254, 249, 195, 0.58)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const rx = left + 20 + ((width - 48) * (i + 0.5)) / 3 + Math.sin(elapsed * 2.2 + i) * 6;
      const rw = 14 + Math.sin(elapsed * 3.1 + i) * 4;
      ctx.beginPath();
      ctx.ellipse(rx, surfaceY + 7 + i * 3, rw, 2.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSummitRailing(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number
  ): void {
    ctx.save();
    ctx.fillStyle = '#B45309';
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.2;
    ctx.fillRect(x + 8, y - 28, 7, 26);
    ctx.fillRect(x + w - 15, y - 28, 7, 26);
    ctx.beginPath();
    ctx.arc(x + 11.5, y - 31, 5, 0, Math.PI * 2);
    ctx.arc(x + w - 11.5, y - 31, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#FACC15';
    ctx.fill();
    ctx.restore();
  }

  private drawSeesaw(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    width: number,
    tiltRad: number
  ): void {
    ctx.save();
    // Carved stone/wood triangular fulcrum beneath plank
    const fulGrad = ctx.createLinearGradient(cx, cy - 2, cx, cy + 20);
    fulGrad.addColorStop(0, '#D97706');
    fulGrad.addColorStop(1, '#451A03');
    ctx.fillStyle = fulGrad;
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 1);
    ctx.lineTo(cx - 15, cy + 22);
    ctx.lineTo(cx + 15, cy + 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tilting carved teakwood catapult plank
    ctx.translate(cx, cy);
    ctx.rotate(tiltRad);
    const plankGrad = ctx.createLinearGradient(0, -7, 0, 6);
    plankGrad.addColorStop(0, '#FDBA74');
    plankGrad.addColorStop(0.45, '#B45309');
    plankGrad.addColorStop(1, '#451A03');
    ctx.fillStyle = plankGrad;
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-width * 0.5, -7, width, 12, 5);
    ctx.fill();
    ctx.stroke();

    // Subtle carved chevron relief hints on ends
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-width * 0.38, -2);
    ctx.lineTo(-width * 0.34, -5);
    ctx.lineTo(-width * 0.3, -2);
    ctx.moveTo(width * 0.3, -2);
    ctx.lineTo(width * 0.34, -5);
    ctx.lineTo(width * 0.38, -2);
    ctx.stroke();

    // Center brass pivot pin
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawPaperBoat(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    dir: 1 | -1,
    elapsed: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(elapsed * 2.5) * 0.045 * dir);

    // Expanding subtle water ripple halo around boat hull
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 8, w * 0.62, 7, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Folded origami hull
    const hullGrad = ctx.createLinearGradient(0, -10, 0, 10);
    hullGrad.addColorStop(0, '#FFFBEB');
    hullGrad.addColorStop(0.65, '#E2E8F0');
    hullGrad.addColorStop(1, '#94A3B8');
    ctx.fillStyle = hullGrad;
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.1;

    ctx.beginPath();
    ctx.moveTo(-w * 0.5, -2);
    ctx.lineTo(w * 0.5, -2);
    ctx.lineTo(w * 0.32, 9);
    ctx.lineTo(-w * 0.32, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tall central folded origami sail triangle
    const sailGrad = ctx.createLinearGradient(-12, -26, 14, -2);
    sailGrad.addColorStop(0, '#FFFFFF');
    sailGrad.addColorStop(1, '#CBD5E1');
    ctx.fillStyle = sailGrad;
    ctx.beginPath();
    ctx.moveTo(-18, -2);
    ctx.lineTo(0, -24);
    ctx.lineTo(18, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawPawCoin(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    phase: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    const spinX = 0.72 + Math.abs(Math.cos(phase * 0.65)) * 0.28;
    ctx.scale(spinX, 1);

    // Soft golden aura halo
    const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 22);
    aura.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
    aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();

    // Metallic beveled medallion body
    const coinGrad = ctx.createLinearGradient(-12, -12, 12, 12);
    coinGrad.addColorStop(0, '#FFFBEB');
    coinGrad.addColorStop(0.35, '#FDE047');
    coinGrad.addColorStop(0.75, '#D97706');
    coinGrad.addColorStop(1, '#78350F');
    ctx.fillStyle = coinGrad;
    ctx.strokeStyle = '#FEF9C3';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Embossed inner paw print silhouette
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.ellipse(0, 3, 5.2, 4.1, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [tx, ty] of [
      [-5.2, -2.5],
      [-1.8, -5.2],
      [1.8, -5.2],
      [5.2, -2.5],
    ] as const) {
      ctx.beginPath();
      ctx.ellipse(tx, ty, 1.8, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawKite(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    variant: 'gold_rose' | 'emerald_gold' | 'violet_sun',
    phase: number,
    rescued: boolean
  ): void {
    const palettes = {
      gold_rose: ['#EC4899', '#FACC15', '#FB7185', '#FDE047'],
      emerald_gold: ['#10B981', '#FDE047', '#34D399', '#F59E0B'],
      violet_sun: ['#8B5CF6', '#FACC15', '#C084FC', '#FBBF24'],
    }[variant];

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rescued ? 0.25 + Math.sin(phase) * 0.12 : 0.14 + Math.sin(phase * 0.6) * 0.06);

    // Radiant rescue beacon aura
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
    glow.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
    glow.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();

    // Fluttering ribbon tails below kite
    ctx.strokeStyle = palettes[0];
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.bezierCurveTo(
      Math.sin(phase) * 14,
      34,
      Math.cos(phase * 1.2) * 16,
      46,
      Math.sin(phase * 1.5) * 10,
      58
    );
    ctx.stroke();

    // 4-panel diamond silk kite
    const top = [0, -24];
    const right = [18, -3];
    const bottom = [0, 23];
    const left = [-18, -3];
    const center = [0, -3];

    const tris: Array<[number[], number[], number[], string]> = [
      [top, left, center, palettes[0]],
      [top, right, center, palettes[1]],
      [bottom, left, center, palettes[2]],
      [bottom, right, center, palettes[3]],
    ];
    for (const [a, b, c, color] of tris) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = '#FFFBEB';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(top[0], top[1]);
    ctx.lineTo(right[0], right[1]);
    ctx.lineTo(bottom[0], bottom[1]);
    ctx.lineTo(left[0], left[1]);
    ctx.closePath();
    ctx.stroke();

    // Cross bamboo sticks
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -23);
    ctx.lineTo(0, 22);
    ctx.moveTo(-17, -3);
    ctx.lineTo(17, -3);
    ctx.stroke();
    ctx.restore();
  }

  private drawCustomGhostCharacter(
    ctx: CanvasRenderingContext2D,
    spriteSrc: string,
    x: number,
    y: number,
    facing: 1 | -1,
    alpha: number,
    labelName: string,
    supportY?: number,
    colorHex?: string
  ): void {
    const groundY = supportY ?? y;
    const heightAbove = Math.max(0, groundY - y);
    const shadowFactor = Math.max(0.35, 1 - heightAbove / 200);

    ctx.save();
    ctx.fillStyle = `rgba(6, 10, 16, ${0.42 * shadowFactor * alpha})`;
    ctx.beginPath();
    ctx.ellipse(x, groundY + 1, 17 * shadowFactor, 4.8 * shadowFactor, 0, 0, Math.PI * 2);
    ctx.fill();
    if (colorHex) {
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(x, groundY + 1, 19 * shadowFactor, 5.5 * shadowFactor, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    const sprite = this.customSprites.get(spriteSrc);
    const targetH = 54;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(facing, 1);
    if (sprite) {
      const targetW = (sprite.w / Math.max(1, sprite.h)) * targetH;
      ctx.drawImage(sprite.canvas, -targetW * 0.5, -targetH, targetW, targetH);
    } else {
      ctx.fillStyle = colorHex ?? '#F59E0B';
      ctx.beginPath();
      ctx.arc(0, -26, 18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const borderColor = colorHex ?? 'rgba(251, 191, 36, 0.78)';
    const dotSpace = colorHex ? 11 : 0;
    ctx.save();
    ctx.font = '700 10px sans-serif';
    ctx.textAlign = 'left';
    const textW = ctx.measureText(labelName).width;
    const tw = textW + 12 + dotSpace;
    const leftX = x - tw * 0.5;
    ctx.fillStyle = 'rgba(11, 17, 29, 0.90)';
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(leftX, y - targetH - 22, tw, 16, 8);
    ctx.fill();
    ctx.stroke();
    if (colorHex) {
      ctx.fillStyle = colorHex;
      ctx.beginPath();
      ctx.arc(leftX + 8.5, y - targetH - 14, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#FEF3C7';
    ctx.fillText(labelName, leftX + 6 + dotSpace, y - targetH - 10.5);
    ctx.restore();
  }

  private drawHeroCharacter(
    ctx: CanvasRenderingContext2D,
    heroId: HeroId,
    x: number,
    y: number,
    facing: 1 | -1,
    scaleX: number,
    scaleY: number,
    leanRad: number,
    alpha: number,
    labelName?: string,
    supportY?: number,
    colorHex?: string,
    isSelfMarker?: boolean
  ): void {
    const groundY = supportY ?? y;
    const heightAbove = Math.max(0, groundY - y);
    const shadowFactor = Math.max(0.35, 1 - heightAbove / 220);

    // Dynamic grounded elliptical contact shadow + crisp multiplayer identity ring
    ctx.save();
    ctx.fillStyle = `rgba(6, 10, 16, ${0.46 * shadowFactor * alpha})`;
    ctx.beginPath();
    ctx.ellipse(x, groundY + 1, 20 * shadowFactor, 5.5 * shadowFactor, 0, 0, Math.PI * 2);
    ctx.fill();
    if (colorHex) {
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = isSelfMarker ? 2.1 : 1.6;
      ctx.beginPath();
      ctx.ellipse(x, groundY + 1, 22.5 * shadowFactor, 6.4 * shadowFactor, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    const sprite = this.heroSprites.get(heroId) ?? Array.from(this.heroSprites.values())[0];
    const targetH = 84;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(leanRad);
    ctx.scale(facing * scaleX, scaleY);

    if (sprite) {
      const targetW = (sprite.w / Math.max(1, sprite.h)) * targetH;
      ctx.drawImage(sprite.canvas, -targetW * 0.5, -targetH, targetW, targetH);
    } else {
      ctx.fillStyle = colorHex ?? '#FACC15';
      ctx.beginPath();
      ctx.roundRect(-14, -64, 28, 64, 12);
      ctx.fill();
    }
    ctx.restore();

    if (labelName) {
      const borderColor = isSelfMarker ? '#F6D365' : colorHex ?? 'rgba(251, 191, 36, 0.7)';
      const dotSpace = colorHex ? 11 : 0;
      ctx.save();
      ctx.font = isSelfMarker ? '800 10px sans-serif' : '700 10px sans-serif';
      ctx.textAlign = 'left';
      const textW = ctx.measureText(labelName).width;
      const tw = textW + 12 + dotSpace;
      const leftX = x - tw * 0.5;
      ctx.fillStyle = isSelfMarker ? 'rgba(24, 18, 8, 0.94)' : 'rgba(11, 17, 29, 0.88)';
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = isSelfMarker ? 1.6 : 1.2;
      ctx.beginPath();
      ctx.roundRect(leftX, y - targetH - 22, tw, 16, 8);
      ctx.fill();
      ctx.stroke();
      if (colorHex) {
        ctx.fillStyle = colorHex;
        ctx.beginPath();
        ctx.arc(leftX + 8.5, y - targetH - 14, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = isSelfMarker ? '#FDE68A' : '#F8FAFC';
      ctx.fillText(labelName, leftX + 6 + dotSpace, y - targetH - 10.5);
      ctx.restore();
    }
  }

  private drawPetCharacter(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    facing: 1 | -1,
    groundY: number
  ): void {
    const heightAbove = Math.max(0, groundY - y);
    const shadowFactor = Math.max(0.4, 1 - heightAbove / 180);

    ctx.save();
    ctx.fillStyle = `rgba(6, 10, 16, ${0.4 * shadowFactor})`;
    ctx.beginPath();
    ctx.ellipse(x, groundY + 1, 13 * shadowFactor, 4 * shadowFactor, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const targetH = 44;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing, 1);
    if (this.petSprite) {
      const targetW = (this.petSprite.w / Math.max(1, this.petSprite.h)) * targetH;
      ctx.drawImage(this.petSprite.canvas, -targetW * 0.5, -targetH, targetW, targetH);
    } else {
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(0, -18, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawRainAndPetals(ctx: CanvasRenderingContext2D, engine: MonsoonLaneEngine): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.3;
    for (const r of engine.raindrops) {
      ctx.strokeStyle = `rgba(224, 242, 254, ${r.alpha})`;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - r.len * 0.16, r.y + r.len);
      ctx.stroke();
    }

    for (const p of engine.petals) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.shade;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}
