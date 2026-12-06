import { GlowTrailsLevel } from '../../types/game';
import { GlowSpirit, GlowTrailsEngine, SPIRIT_PALETTES, resolveSpiritPalette } from './glowEngine';

export interface ArenaViewport {
  cssW: number;
  cssH: number;
  dpr: number;
  arenaX: number;
  arenaY: number;
  arenaW: number;
  arenaH: number;
  cellW: number;
  cellH: number;
}

const RAIN_DROPS = Array.from({ length: 22 }, (_, i) => ({
  seedX: ((i * 73 + 19) % 100) / 100,
  seedY: ((i * 41 + 7) % 100) / 100,
  speed: 0.72 + ((i * 17) % 10) * 0.045,
  len: 14 + (i % 4) * 5,
}));

export class GlowTrailsRenderer {
  private level: GlowTrailsLevel;
  private gridW: number;
  private gridH: number;

  private courtyardCache: HTMLCanvasElement;
  private pillarOverlayCache: HTMLCanvasElement;
  private territoryCache: HTMLCanvasElement;
  private shapeMaskCache: HTMLCanvasElement;
  private rimCache: HTMLCanvasElement;
  private interiorCache: HTMLCanvasElement;
  private filigreeTile: HTMLCanvasElement;
  private filigreePattern: CanvasPattern | null = null;

  private courtyardImg: HTMLImageElement | null = null;
  private courtyardLoaded = false;
  private pillarImg: HTMLImageElement | null = null;
  private pillarLoaded = false;

  private cachedW = 0;
  private cachedH = 0;
  private cachedDpr = 0;
  private cachedTerritoryVersion = -1;
  private viewport: ArenaViewport = {
    cssW: 360,
    cssH: 640,
    dpr: 1,
    arenaX: 26,
    arenaY: 74,
    arenaW: 308,
    arenaH: 520,
    cellW: 3.2,
    cellH: 4.06,
  };

  constructor(level: GlowTrailsLevel, gridW: number, gridH: number) {
    this.level = level;
    this.gridW = gridW;
    this.gridH = gridH;

    this.courtyardCache = document.createElement('canvas');
    this.pillarOverlayCache = document.createElement('canvas');
    this.territoryCache = document.createElement('canvas');
    this.shapeMaskCache = document.createElement('canvas');
    this.rimCache = document.createElement('canvas');
    this.interiorCache = document.createElement('canvas');
    this.filigreeTile = document.createElement('canvas');

    this.buildFiligreePattern();
    this.loadSceneAssets();
  }

  private loadSceneAssets(): void {
    const bg = new Image();
    bg.src = '/assets/glowtrails/courtyard-bg.png';
    bg.onload = () => {
      this.courtyardImg = bg;
      this.courtyardLoaded = true;
      if (this.cachedW > 0 && this.cachedH > 0) {
        this.renderStaticCourtyard();
      }
    };

    const pillar = new Image();
    pillar.src = '/assets/glowtrails/rune-pillar.png';
    pillar.onload = () => {
      this.pillarImg = pillar;
      this.pillarLoaded = true;
      if (this.cachedW > 0 && this.cachedH > 0) {
        this.renderPillarOverlay();
      }
    };
  }

  private buildFiligreePattern(): void {
    const size = 160;
    this.filigreeTile.width = size;
    this.filigreeTile.height = size;
    const ctx = this.filigreeTile.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';

    const drawLotusMandala = (cx: number, cy: number, r: number) => {
      ctx.save();
      ctx.translate(cx, cy);

      // Fine sacred-geometry concentric circles
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.54, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.stroke();

      // 8 sculpted lotus petals + crisp inner veining
      const petals = 8;
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);

        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.14);
        ctx.quadraticCurveTo(r * 0.22, -r * 0.44, 0, -r * 0.92);
        ctx.quadraticCurveTo(-r * 0.22, -r * 0.44, 0, -r * 0.14);
        ctx.stroke();

        // Inner lotus stamen line
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.22);
        ctx.lineTo(0, -r * 0.78);
        ctx.stroke();

        // Interlocking secondary lotus arch
        ctx.rotate(Math.PI / petals);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.34);
        ctx.quadraticCurveTo(r * 0.14, -r * 0.58, 0, -r * 0.78);
        ctx.quadraticCurveTo(-r * 0.14, -r * 0.58, 0, -r * 0.34);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, -r * 0.85, 1.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      ctx.restore();
    };

    drawLotusMandala(size * 0.5, size * 0.5, 58);
    drawLotusMandala(0, 0, 36);
    drawLotusMandala(size, 0, 36);
    drawLotusMandala(0, size, 36);
    drawLotusMandala(size, size, 36);

    this.filigreePattern = ctx.createPattern(this.filigreeTile, 'repeat');
  }

  public computeViewport(cssW: number, cssH: number, dpr: number): ArenaViewport {
    // Full-bleed edge-to-edge backdrop; playable flagstones align neatly inside mossy stone walls
    const arenaX = Math.max(16, Math.round(cssW * 0.072));
    const arenaW = Math.max(220, cssW - arenaX * 2);
    const arenaY = Math.max(68, Math.round(cssH * 0.105));
    const padBottom = Math.max(24, Math.round(cssH * 0.068));
    const arenaH = Math.max(260, cssH - arenaY - padBottom);

    return {
      cssW,
      cssH,
      dpr,
      arenaX,
      arenaY,
      arenaW,
      arenaH,
      cellW: arenaW / this.gridW,
      cellH: arenaH / this.gridH,
    };
  }

  private ensureCaches(cssW: number, cssH: number, dpr: number): void {
    if (
      this.cachedW === cssW &&
      this.cachedH === cssH &&
      this.cachedDpr === dpr
    ) {
      return;
    }

    this.cachedW = cssW;
    this.cachedH = cssH;
    this.cachedDpr = dpr;
    this.cachedTerritoryVersion = -1;
    this.viewport = this.computeViewport(cssW, cssH, dpr);

    const pxW = Math.max(1, Math.round(cssW * dpr));
    const pxH = Math.max(1, Math.round(cssH * dpr));
    this.courtyardCache.width = pxW;
    this.courtyardCache.height = pxH;
    this.pillarOverlayCache.width = pxW;
    this.pillarOverlayCache.height = pxH;

    const aPxW = Math.max(1, Math.round(this.viewport.arenaW * dpr));
    const aPxH = Math.max(1, Math.round(this.viewport.arenaH * dpr));
    this.territoryCache.width = aPxW;
    this.territoryCache.height = aPxH;
    this.shapeMaskCache.width = aPxW;
    this.shapeMaskCache.height = aPxH;
    this.rimCache.width = aPxW;
    this.rimCache.height = aPxH;
    this.interiorCache.width = aPxW;
    this.interiorCache.height = aPxH;

    this.renderStaticCourtyard();
    this.renderPillarOverlay();
  }

  private renderStaticCourtyard(): void {
    const ctx = this.courtyardCache.getContext('2d');
    if (!ctx) return;

    const { cssW, cssH, dpr, arenaX, arenaY, cellW, cellH } = this.viewport;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    // 1. Full-bleed wet dark temple courtyard flagstone image (zero black bars)
    if (this.courtyardLoaded && this.courtyardImg) {
      const imgW = this.courtyardImg.naturalWidth || 720;
      const imgH = this.courtyardImg.naturalHeight || 1280;
      const scale = Math.max(cssW / imgW, cssH / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const dx = (cssW - drawW) * 0.5;
      const dy = (cssH - drawH) * 0.5;
      ctx.drawImage(this.courtyardImg, dx, dy, drawW, drawH);

      // Subtle top & bottom gradient scrims so floating HUD stays crisp without creating solid black bars
      const topScrim = ctx.createLinearGradient(0, 0, 0, 108);
      topScrim.addColorStop(0, 'rgba(7, 11, 19, 0.72)');
      topScrim.addColorStop(1, 'rgba(7, 11, 19, 0)');
      ctx.fillStyle = topScrim;
      ctx.fillRect(0, 0, cssW, 108);

      const botScrim = ctx.createLinearGradient(0, cssH - 115, 0, cssH);
      botScrim.addColorStop(0, 'rgba(7, 11, 19, 0)');
      botScrim.addColorStop(1, 'rgba(7, 11, 19, 0.58)');
      ctx.fillStyle = botScrim;
      ctx.fillRect(0, cssH - 115, cssW, 115);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, cssH);
      grad.addColorStop(0, '#0C121D');
      grad.addColorStop(0.5, '#192333');
      grad.addColorStop(1, '#0A0F18');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cssW, cssH);
    }

    // 2. Grounded elliptical contact shadow beneath each mossy rune pillar
    for (const obs of this.level.obstacles) {
      const cx = arenaX + (obs.x + obs.w * 0.5) * cellW;
      const cy = arenaY + (obs.y + obs.h * 0.72) * cellH;
      const rx = Math.max(14, obs.w * cellW * 0.76);
      const ry = Math.max(10, obs.h * cellH * 0.55);

      const shadow = ctx.createRadialGradient(cx + 3, cy + 4, 2, cx + 3, cy + 4, rx);
      shadow.addColorStop(0, 'rgba(3, 6, 12, 0.78)');
      shadow.addColorStop(0.65, 'rgba(5, 10, 18, 0.45)');
      shadow.addColorStop(1, 'rgba(5, 10, 18, 0)');
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.ellipse(cx + 3, cy + 4, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderPillarOverlay(): void {
    const ctx = this.pillarOverlayCache.getContext('2d');
    if (!ctx) return;

    const { cssW, cssH, dpr, arenaX, arenaY, cellW, cellH } = this.viewport;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    for (const obs of this.level.obstacles) {
      const fx = arenaX + obs.x * cellW;
      const fy = arenaY + obs.y * cellH;
      const fw = obs.w * cellW;
      const fh = obs.h * cellH;

      // Subtle emerald rune ground aura beneath pillar
      const runeAura = ctx.createRadialGradient(
        fx + fw * 0.5,
        fy + fh * 0.7,
        2,
        fx + fw * 0.5,
        fy + fh * 0.7,
        fw * 0.95
      );
      runeAura.addColorStop(0, 'rgba(52, 211, 153, 0.28)');
      runeAura.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = runeAura;
      ctx.beginPath();
      ctx.ellipse(fx + fw * 0.5, fy + fh * 0.72, fw * 0.85, fh * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      if (this.pillarLoaded && this.pillarImg) {
        // Project 3/4 isometric pillar slightly taller upward while anchoring footprint cleanly
        const drawW = fw * 1.18;
        const aspect = this.pillarImg.naturalHeight / Math.max(1, this.pillarImg.naturalWidth);
        const drawH = Math.max(fh * 1.15, drawW * aspect * 0.94);
        const dx = fx + fw * 0.5 - drawW * 0.5;
        const dy = fy + fh - drawH + fh * 0.08;
        ctx.drawImage(this.pillarImg, dx, dy, drawW, drawH);
      } else {
        const g = ctx.createLinearGradient(fx, fy, fx, fy + fh);
        g.addColorStop(0, '#475569');
        g.addColorStop(1, '#1E293B');
        ctx.fillStyle = g;
        ctx.fillRect(fx, fy, fw, fh);
      }
    }

    ctx.restore();
  }

  /**
   * Builds smooth liquid curved organic shapes from the logical Uint8Array grid:
   * - Zero raw staircase pixel rectangles visible
   * - Multi-pass silhouette mask -> razor-bright outer neon perimeter -> translucent interior + lotus filigree
   */
  private syncTerritoryCache(engine: GlowTrailsEngine): void {
    if (this.cachedTerritoryVersion === engine.territoryVersion) return;
    this.cachedTerritoryVersion = engine.territoryVersion;

    const outCtx = this.territoryCache.getContext('2d');
    const maskCtx = this.shapeMaskCache.getContext('2d');
    const rimCtx = this.rimCache.getContext('2d');
    const intCtx = this.interiorCache.getContext('2d');
    if (!outCtx || !maskCtx || !rimCtx || !intCtx) return;

    const { arenaW, arenaH, dpr, cellW, cellH } = this.viewport;
    outCtx.save();
    outCtx.scale(dpr, dpr);
    outCtx.clearRect(0, 0, arenaW, arenaH);

    const blobR = Math.max(cellW, cellH) * 0.8;
    const owner = engine.territoryOwner;

    for (const spirit of engine.spirits) {
      if (spirit.territoryCells === 0) continue;
      const palette = resolveSpiritPalette(spirit);

      // A. Build smooth merged silhouette mask on shapeMaskCache
      maskCtx.save();
      maskCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      maskCtx.clearRect(0, 0, arenaW, arenaH);
      maskCtx.fillStyle = '#FFFFFF';
      maskCtx.beginPath();

      for (let gy = 0; gy < this.gridH; gy++) {
        const rowOffset = gy * this.gridW;
        let runStart = -1;
        for (let gx = 0; gx <= this.gridW; gx++) {
          const matches = gx < this.gridW && owner[rowOffset + gx] === spirit.slotId;
          if (matches && runStart < 0) {
            runStart = gx;
          } else if (!matches && runStart >= 0) {
            maskCtx.rect(
              runStart * cellW - 0.3,
              gy * cellH - 0.3,
              (gx - runStart) * cellW + 0.6,
              cellH + 0.6
            );
            runStart = -1;
          }

          if (matches) {
            const idx = rowOffset + gx;
            const isEdge =
              gx === 0 ||
              gx === this.gridW - 1 ||
              gy === 0 ||
              gy === this.gridH - 1 ||
              owner[idx - 1] !== spirit.slotId ||
              owner[idx + 1] !== spirit.slotId ||
              owner[idx - this.gridW] !== spirit.slotId ||
              owner[idx + this.gridW] !== spirit.slotId;

            if (isEdge) {
              const cx = (gx + 0.5) * cellW;
              const cy = (gy + 0.5) * cellH;
              maskCtx.moveTo(cx + blobR, cy);
              maskCtx.arc(cx, cy, blobR, 0, Math.PI * 2);
            }
          }
        }
      }
      maskCtx.fill();
      maskCtx.restore();

      // B. Render translucent stone-showing interior + lotus filigree clipped strictly to smooth mask
      intCtx.save();
      intCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      intCtx.clearRect(0, 0, arenaW, arenaH);
      intCtx.drawImage(this.shapeMaskCache, 0, 0, arenaW, arenaH);
      intCtx.globalCompositeOperation = 'source-in';
      intCtx.fillStyle = palette.territoryTint;
      intCtx.globalAlpha = 0.24;
      intCtx.fillRect(0, 0, arenaW, arenaH);
      intCtx.restore();

      outCtx.drawImage(this.interiorCache, 0, 0, arenaW, arenaH);

      if (this.filigreePattern) {
        intCtx.save();
        intCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        intCtx.clearRect(0, 0, arenaW, arenaH);
        intCtx.drawImage(this.shapeMaskCache, 0, 0, arenaW, arenaH);
        intCtx.globalCompositeOperation = 'source-in';
        intCtx.fillStyle = this.filigreePattern;
        intCtx.globalAlpha = 0.85;
        intCtx.fillRect(0, 0, arenaW, arenaH);

        // Tint sacred filigree gently toward spirit color while preserving bright highlights
        intCtx.globalCompositeOperation = 'source-atop';
        intCtx.fillStyle = palette.edgeBright;
        intCtx.globalAlpha = 0.7;
        intCtx.fillRect(0, 0, arenaW, arenaH);
        intCtx.restore();

        outCtx.save();
        outCtx.globalCompositeOperation = 'screen';
        outCtx.globalAlpha = 0.68;
        outCtx.drawImage(this.interiorCache, 0, 0, arenaW, arenaH);
        outCtx.restore();
      }

      // C. Compute exact crisp outer neon contour ring (dilated silhouette minus core mask)
      rimCtx.save();
      rimCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rimCtx.clearRect(0, 0, arenaW, arenaH);
      const rimThickness = 2.5;
      for (let step = 0; step < 8; step++) {
        const ang = (step / 8) * Math.PI * 2;
        rimCtx.drawImage(
          this.shapeMaskCache,
          Math.cos(ang) * rimThickness,
          Math.sin(ang) * rimThickness,
          arenaW,
          arenaH
        );
      }
      rimCtx.globalCompositeOperation = 'source-in';
      rimCtx.fillStyle = palette.edgeBright;
      rimCtx.fillRect(0, 0, arenaW, arenaH);
      rimCtx.globalCompositeOperation = 'destination-out';
      rimCtx.drawImage(this.shapeMaskCache, 0, 0, arenaW, arenaH);
      rimCtx.restore();

      // Stamp neon halo + razor-bright outline onto territory cache
      outCtx.save();
      outCtx.shadowColor = palette.core;
      outCtx.shadowBlur = 12;
      outCtx.globalAlpha = 0.95;
      outCtx.drawImage(this.rimCache, 0, 0, arenaW, arenaH);
      outCtx.shadowBlur = 4;
      outCtx.drawImage(this.rimCache, 0, 0, arenaW, arenaH);
      outCtx.restore();
    }

    outCtx.restore();
  }

  public render(
    ctx: CanvasRenderingContext2D,
    engine: GlowTrailsEngine,
    cssW: number,
    cssH: number,
    dpr: number
  ): void {
    this.ensureCaches(cssW, cssH, dpr);
    this.syncTerritoryCache(engine);

    const { arenaX, arenaY, arenaW, arenaH, cellW, cellH } = this.viewport;
    const cellMin = Math.min(cellW, cellH);

    ctx.save();
    ctx.clearRect(0, 0, cssW, cssH);

    // 1. Cached full-bleed wet dark temple courtyard + corner lanterns + pillar contact shadows
    ctx.drawImage(this.courtyardCache, 0, 0, cssW, cssH);

    // Subtle breathing warm light flicker over the 4 brass corner lanterns
    this.drawCornerLanternFlicker(ctx, cssW, cssH, engine.simTimeSec);

    // 2. Smooth translucent liquid lotus territories + neon perimeter rim
    ctx.drawImage(this.territoryCache, arenaX, arenaY, arenaW, arenaH);

    // 3. Newly captured territory luminous white-gold flash
    this.drawCaptureFlashes(ctx, engine, cellW, cellH);

    // 4. Multi-layered rotating swirling Golden Vortex Speed Pads
    for (const pad of this.level.speedPads) {
      const cx = arenaX + pad.x * cellW;
      const cy = arenaY + pad.y * cellH;
      const radius = pad.radiusCells * cellMin * 1.15;
      this.drawGoldenVortexPad(ctx, cx, cy, radius, engine.simTimeSec);
    }

    // 5. Expanding white-gold capture shockwave rings
    for (const p of engine.pulses) {
      const px = arenaX + p.x * cellW;
      const py = arenaY + p.y * cellH;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, p.radius * cellMin, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Clip arena for sweeping curved trails, sparks, and spirits
    ctx.save();
    ctx.beginPath();
    ctx.rect(arenaX, arenaY, arenaW, arenaH);
    ctx.clip();

    // Active continuous sweeping quadratic plasma trails
    for (const spirit of engine.spirits) {
      if (!spirit.alive || spirit.trailSamples.length === 0) continue;
      this.drawLuminousTrail(ctx, spirit, cellMin);
    }

    // Ambient golden/spirit particles
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sp of engine.sparks) {
      const sx = arenaX + sp.x * cellW;
      const sy = arenaY + sp.y * cellH;
      const alpha = Math.max(0, sp.life / sp.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1.3, sp.size * cellMin), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Determine #1 territory leader
    let leaderSlotId = -1;
    let bestPct = 0;
    for (const s of engine.spirits) {
      if (s.territoryPct > bestPct) {
        bestPct = s.territoryPct;
        leaderSlotId = s.slotId;
      }
    }

    // Winged luminous energy spirits
    for (const spirit of engine.spirits) {
      if (!spirit.alive) continue;
      this.drawWingedSpirit(ctx, spirit, engine.simTimeSec, spirit.slotId === leaderSlotId, cellMin);
    }

    // Crisp floating YOU / Nickname nameplates directly above spirits in multiplayer
    if (engine.isRoomMode) {
      for (const spirit of engine.spirits) {
        if (!spirit.alive) continue;
        this.drawSpiritNameplate(ctx, spirit);
      }
    }

    ctx.restore();

    // 7. Mossy Emerald-Rune Pillars overlapping above trails & floor
    ctx.drawImage(this.pillarOverlayCache, 0, 0, cssW, cssH);

    // 8. Atmospheric raindrop streaks & subtle water ripples on flagstones
    this.drawAtmosphericRain(ctx, cssW, cssH, engine.simTimeSec);

    // 9. Crisp floating score & Trail Cut popups
    for (const pop of engine.popups) {
      const px = arenaX + pop.x * cellW;
      const py = arenaY + pop.y * cellH;
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(10, 15, 25, 0.9)';
      ctx.strokeText(pop.text, px, py);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, px, py);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawCornerLanternFlicker(
    ctx: CanvasRenderingContext2D,
    cssW: number,
    cssH: number,
    t: number
  ): void {
    const corners = [
      { x: cssW * 0.14, y: cssH * 0.125 },
      { x: cssW * 0.86, y: cssH * 0.125 },
      { x: cssW * 0.12, y: cssH * 0.84 },
      { x: cssW * 0.88, y: cssH * 0.84 },
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    corners.forEach((c, idx) => {
      const flicker = 0.65 + 0.35 * Math.sin(t * 4.5 + idx * 1.7);
      const r = 56;
      const g = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, r);
      g.addColorStop(0, `rgba(254, 240, 138, ${0.24 * flicker})`);
      g.addColorStop(0.55, `rgba(245, 158, 11, ${0.1 * flicker})`);
      g.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  private drawCaptureFlashes(
    ctx: CanvasRenderingContext2D,
    engine: GlowTrailsEngine,
    cellW: number,
    cellH: number
  ): void {
    if (engine.captureFlashes.length === 0) return;
    const { arenaX, arenaY } = this.viewport;
    const r = Math.max(cellW, cellH) * 0.95;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const fl of engine.captureFlashes) {
      const ratio = Math.max(0, fl.life / fl.maxLife);
      ctx.globalAlpha = ratio * 0.42;
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      // Sample cleanly if very large capture to keep 60 FPS budget minimal
      const stride = fl.cells.length > 600 ? 2 : 1;
      for (let i = 0; i < fl.cells.length; i += stride) {
        const idx = fl.cells[i];
        const gx = idx % this.gridW;
        const gy = (idx - gx) / this.gridW;
        const cx = arenaX + (gx + 0.5) * cellW;
        const cy = arenaY + (gy + 0.5) * cellH;
        ctx.moveTo(cx + r, cy);
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  private drawGoldenVortexPad(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    simTimeSec: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Warm base glow halo
    const halo = ctx.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius * 1.45);
    halo.addColorStop(0, 'rgba(254, 249, 195, 0.55)');
    halo.addColorStop(0.45, 'rgba(251, 191, 36, 0.28)');
    halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // 3 counter-rotating spiral vortex arms
    const layerConfigs = [
      { speed: 2.6, arms: 3, scale: 1.0, width: 3.2, color: 'rgba(251, 191, 36, 0.72)' },
      { speed: -3.2, arms: 4, scale: 0.78, width: 2.4, color: 'rgba(254, 240, 138, 0.85)' },
      { speed: 4.5, arms: 3, scale: 0.56, width: 1.8, color: 'rgba(255, 251, 235, 0.92)' },
    ];

    for (const cfg of layerConfigs) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(simTimeSec * cfg.speed);
      ctx.strokeStyle = cfg.color;
      ctx.lineWidth = cfg.width;
      ctx.lineCap = 'round';

      const rOuter = radius * cfg.scale;
      const rInner = rOuter * 0.22;

      for (let i = 0; i < cfg.arms; i++) {
        const a0 = (i / cfg.arms) * Math.PI * 2;
        const aMid = a0 + 0.85;
        const aEnd = a0 + 1.65;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a0) * rInner, Math.sin(a0) * rInner);
        ctx.quadraticCurveTo(
          Math.cos(aMid) * rOuter * 0.78,
          Math.sin(aMid) * rOuter * 0.78,
          Math.cos(aEnd) * rOuter,
          Math.sin(aEnd) * rOuter
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    // Glowing vortex ring + dark suction eye center
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.28, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting luminous gold vortex motes
    for (let m = 0; m < 6; m++) {
      const a = simTimeSec * 2.2 + (m / 6) * Math.PI * 2;
      const mr = radius * (0.45 + 0.42 * ((m % 3) / 2));
      ctx.fillStyle = m % 2 === 0 ? '#FFFBEB' : '#FDE047';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * mr, cy + Math.sin(a) * mr, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawLuminousTrail(
    ctx: CanvasRenderingContext2D,
    spirit: GlowSpirit,
    cellMin: number
  ): void {
    const { arenaX, arenaY, cellW, cellH } = this.viewport;
    const pts = spirit.trailSamples;
    if (pts.length === 0) return;

    const palette = resolveSpiritPalette(spirit);
    const headX = arenaX + spirit.x * cellW;
    const headY = arenaY + spirit.y * cellH;

    const traceSmoothCurve = () => {
      ctx.beginPath();
      const x0 = arenaX + pts[0].x * cellW;
      const y0 = arenaY + pts[0].y * cellH;
      ctx.moveTo(x0, y0);

      for (let i = 1; i < pts.length; i++) {
        const px = arenaX + pts[i].x * cellW;
        const py = arenaY + pts[i].y * cellH;
        const prevX = arenaX + pts[i - 1].x * cellW;
        const prevY = arenaY + pts[i - 1].y * cellH;
        const midX = (prevX + px) * 0.5;
        const midY = (prevY + py) * 0.5;
        ctx.quadraticCurveTo(prevX, prevY, midX, midY);
      }
      ctx.lineTo(headX, headY);
    };

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Wide soft neon aura pass
    traceSmoothCurve();
    ctx.strokeStyle = palette.core;
    ctx.globalAlpha = 0.36;
    ctx.lineWidth = Math.max(13, cellMin * 3.8);
    ctx.stroke();

    // 2. Vibrant colored plasma beam pass
    traceSmoothCurve();
    ctx.strokeStyle = palette.glow;
    ctx.globalAlpha = 0.84;
    ctx.lineWidth = Math.max(5.8, cellMin * 1.65);
    ctx.stroke();

    // 3. Incandescent warm-white filament core pass
    traceSmoothCurve();
    ctx.strokeStyle = '#FFFBEB';
    ctx.globalAlpha = 0.96;
    ctx.lineWidth = Math.max(2.1, cellMin * 0.62);
    ctx.stroke();

    ctx.restore();
  }

  private drawWingedSpirit(
    ctx: CanvasRenderingContext2D,
    spirit: GlowSpirit,
    simTimeSec: number,
    isLeader: boolean,
    cellMin: number
  ): void {
    const { arenaX, arenaY, cellW, cellH } = this.viewport;
    const cx = arenaX + spirit.x * cellW;
    const cy = arenaY + spirit.y * cellH;
    const palette = resolveSpiritPalette(spirit);
    const size = Math.max(7.2, cellMin * 2.2);

    const invulnAlpha =
      spirit.invulnTimer > 0 && Math.floor(simTimeSec * 14) % 2 === 0 ? 0.45 : 1;

    ctx.save();
    ctx.globalAlpha = invulnAlpha;
    this.renderEnergyPhoenixBody(ctx, cx, cy, spirit.angle, size, simTimeSec, spirit, palette, isLeader);
    ctx.restore();
  }

  private drawSpiritNameplate(ctx: CanvasRenderingContext2D, spirit: GlowSpirit): void {
    const { arenaX, arenaY, cellW, cellH } = this.viewport;
    const cx = arenaX + spirit.x * cellW;
    const cy = arenaY + spirit.y * cellH - 18;
    const pal = resolveSpiritPalette(spirit);

    ctx.save();
    ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (spirit.isHuman) {
      const w = 34;
      ctx.fillStyle = '#E5B85B';
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.9)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(cx - w * 0.5, cy - 8, w, 15, 7.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1B1103';
      ctx.fillText('YOU', cx, cy);
    } else {
      const botPrefix = spirit.isBotControlled ? 'BOT • ' : '';
      const label = spirit.teamName
        ? `${botPrefix}${spirit.name} • ${spirit.teamName[0]}`
        : `${botPrefix}${spirit.name}`;
      const textW = ctx.measureText(label).width;
      const w = Math.max(44, textW + 18);
      ctx.fillStyle = spirit.isBotControlled ? 'rgba(28, 22, 12, 0.92)' : 'rgba(10, 15, 25, 0.88)';
      ctx.strokeStyle = spirit.isBotControlled
        ? 'rgba(218, 179, 108, 0.72)'
        : 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(cx - w * 0.5, cy - 8, w, 15, 7.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = pal.core;
      ctx.beginPath();
      ctx.arc(cx - w * 0.5 + 7, cy - 0.5, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = spirit.isBotControlled ? '#FDE68A' : '#F8FAFC';
      ctx.textAlign = 'left';
      ctx.fillText(label, cx - w * 0.5 + 13, cy);
    }
    ctx.restore();
  }

  private renderEnergyPhoenixBody(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    angle: number,
    size: number,
    simTimeSec: number,
    spirit: GlowSpirit,
    palette: (typeof SPIRIT_PALETTES)[number],
    isLeader: boolean
  ): void {
    const wingBeat = Math.sin(simTimeSec * 14 + spirit.slotId * 1.4) * 0.3;
    const boostActive = spirit.dashTimer > 0 || spirit.speedPadTimer > 0;

    // 1. Additive radiant energy aura
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const haloR = boostActive ? size * 3.6 : size * 2.7;
    const halo = ctx.createRadialGradient(cx, cy, 1, cx, cy, haloR);
    halo.addColorStop(0, '#FFFBEB');
    halo.addColorStop(0.28, palette.glow);
    halo.addColorStop(0.6, `${palette.core}55`);
    halo.addColorStop(1, `${palette.core}00`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
    ctx.fill();

    if (boostActive) {
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 1.9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.globalCompositeOperation = 'lighter';

    // 2. Twin Sweeping Feathered Luminous Wings
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.rotate(side * (0.62 + wingBeat));

      // Outer sweeping pinion silhouette
      const wingGrad = ctx.createLinearGradient(0, 0, -size * 1.45, side * -size * 2.15);
      wingGrad.addColorStop(0, '#FFFBEB');
      wingGrad.addColorStop(0.45, palette.glow);
      wingGrad.addColorStop(1, `${palette.core}1A`);

      ctx.fillStyle = wingGrad;
      ctx.beginPath();
      ctx.moveTo(size * 0.18, 0);
      ctx.bezierCurveTo(
        -size * 0.25,
        side * -size * 1.15,
        -size * 0.95,
        side * -size * 2.05,
        -size * 1.55,
        side * -size * 2.25
      );
      ctx.bezierCurveTo(
        -size * 1.25,
        side * -size * 1.25,
        -size * 1.05,
        side * -size * 0.75,
        -size * 0.52,
        side * -size * 0.22
      );
      ctx.closePath();
      ctx.fill();

      // Secondary inner feather glow
      ctx.fillStyle = 'rgba(255, 251, 235, 0.75)';
      ctx.beginPath();
      ctx.moveTo(size * 0.12, 0);
      ctx.quadraticCurveTo(-size * 0.55, side * -size * 1.05, -size * 1.05, side * -size * 1.48);
      ctx.quadraticCurveTo(-size * 0.72, side * -size * 0.55, -size * 0.35, 0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    // 3. Flowing Energy Tail Plumes behind teardrop core
    const plumeGrad = ctx.createLinearGradient(0, 0, -size * 2.2, 0);
    plumeGrad.addColorStop(0, '#FFFBEB');
    plumeGrad.addColorStop(0.5, palette.glow);
    plumeGrad.addColorStop(1, `${palette.core}00`);
    ctx.fillStyle = plumeGrad;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.34);
    ctx.quadraticCurveTo(-size * 1.1, -size * 0.28, -size * 2.15, Math.sin(simTimeSec * 12) * size * 0.22);
    ctx.quadraticCurveTo(-size * 1.1, size * 0.28, 0, size * 0.34);
    ctx.closePath();
    ctx.fill();

    // 4. Sleek Radiant Teardrop Core Head (+X movement vector)
    const coreGrad = ctx.createRadialGradient(size * 0.35, 0, 1, size * 0.1, 0, size * 0.95);
    coreGrad.addColorStop(0, '#FFFFFF');
    coreGrad.addColorStop(0.45, '#FFFBEB');
    coreGrad.addColorStop(0.82, palette.glow);
    coreGrad.addColorStop(1, palette.core);
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.moveTo(size * 1.05, 0);
    ctx.bezierCurveTo(size * 0.52, -size * 0.58, -size * 0.38, -size * 0.44, -size * 0.65, 0);
    ctx.bezierCurveTo(-size * 0.38, size * 0.44, size * 0.52, size * 0.58, size * 1.05, 0);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // 5. Floating Miniature Gold Leader Crown above #1 Spirit
    if (isLeader) {
      ctx.save();
      ctx.translate(cx, cy - size * 1.55);
      ctx.shadowColor = '#FACC15';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-6.5, 3);
      ctx.lineTo(-6.5, -3.5);
      ctx.lineTo(-2.5, 0);
      ctx.lineTo(0, -5.5);
      ctx.lineTo(2.5, 0);
      ctx.lineTo(6.5, -3.5);
      ctx.lineTo(6.5, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawAtmosphericRain(
    ctx: CanvasRenderingContext2D,
    cssW: number,
    cssH: number,
    simTimeSec: number
  ): void {
    ctx.save();

    // Diagonal light raindrop streaks
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const drop of RAIN_DROPS) {
      const progress = (drop.seedY + simTimeSec * drop.speed) % 1;
      const ry = progress * (cssH + 40) - 20;
      const rx = ((drop.seedX - progress * 0.14 + 1) % 1) * cssW;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 2.4, ry + drop.len);
    }
    ctx.stroke();

    // Subtle expanding circular puddles ripples on wet flagstones
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const phase = (simTimeSec * 0.55 + i * 0.33) % 1;
      const rx = this.viewport.arenaX + ((0.22 + i * 0.28) * this.viewport.arenaW);
      const ry = this.viewport.arenaY + ((0.3 + ((i * 0.29) % 0.5)) * this.viewport.arenaH);
      ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - phase) * 0.16})`;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 4 + phase * 16, 3 + phase * 11, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  public dispose(): void {
    this.courtyardCache.width = 0;
    this.courtyardCache.height = 0;
    this.pillarOverlayCache.width = 0;
    this.pillarOverlayCache.height = 0;
    this.territoryCache.width = 0;
    this.territoryCache.height = 0;
    this.shapeMaskCache.width = 0;
    this.shapeMaskCache.height = 0;
    this.rimCache.width = 0;
    this.rimCache.height = 0;
    this.interiorCache.width = 0;
    this.interiorCache.height = 0;
    this.filigreeTile.width = 0;
    this.filigreeTile.height = 0;
    this.filigreePattern = null;
  }
}
