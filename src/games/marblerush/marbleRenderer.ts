import * as THREE from 'three';
import { MARBLE_RADIUS_M, MarbleRushPhysics } from './marblePhysics';
import { MarbleTrackSampler } from './marbleTrack';

const MARBLE_SWIRL_THEMES = [
  {
    name: 'Coral Gold',
    base: '#C83B23',
    swirlA: '#FDE047',
    swirlB: '#FB7185',
    emissive: '#9A3412',
  },
  {
    name: 'Emerald Jade',
    base: '#065F46',
    swirlA: '#6EE7B7',
    swirlB: '#10B981',
    emissive: '#064E3B',
  },
  {
    name: 'Royal Sapphire',
    base: '#1E3A8A',
    swirlA: '#7DD3FC',
    swirlB: '#3B82F6',
    emissive: '#1E40AF',
  },
  {
    name: 'Amethyst Violet',
    base: '#581C87',
    swirlA: '#E9D5FF',
    swirlB: '#A855F7',
    emissive: '#6B21A8',
  },
];

function createSwirlMarbleTexture(
  themeIdx: number,
  customHex?: string,
  customAccentHex?: string
): THREE.CanvasTexture {
  const th = customHex
    ? {
        base: customHex,
        swirlA: customAccentHex ?? '#FFFBEB',
        swirlB: customHex,
      }
    : MARBLE_SWIRL_THEMES[themeIdx % MARBLE_SWIRL_THEMES.length];
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, th.base);
  grad.addColorStop(0.5, th.swirlB);
  grad.addColorStop(1, th.base);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Sculpted organic S-ribbon glass swirls wrapping smoothly seamlessly horizontally
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const offsetY = (i / 6) * 512;
    ctx.strokeStyle = i % 2 === 0 ? th.swirlA : th.swirlB;
    ctx.globalAlpha = i % 2 === 0 ? 0.85 : 0.65;
    ctx.lineWidth = 26 + (i % 3) * 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, offsetY);
    ctx.bezierCurveTo(170, offsetY - 90, 340, offsetY + 90, 512, offsetY);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, offsetY - 6);
    ctx.bezierCurveTo(170, offsetY - 96, 340, offsetY + 84, 512, offsetY - 6);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTeakwoodTrackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich weathered carved temple teakwood planks + stone rim bands
  const baseGrad = ctx.createLinearGradient(0, 0, 512, 0);
  baseGrad.addColorStop(0, '#6E4C2B');
  baseGrad.addColorStop(0.08, '#9A6B3F');
  baseGrad.addColorStop(0.5, '#BA8552');
  baseGrad.addColorStop(0.92, '#9A6B3F');
  baseGrad.addColorStop(1, '#6E4C2B');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle plank seams along track length (vertical axis = V)
  ctx.strokeStyle = 'rgba(42, 22, 9, 0.55)';
  ctx.lineWidth = 4;
  for (let x = 64; x < 512; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // Carved horizontal plank join seams + woodgrain highlights
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 128) {
    ctx.strokeStyle = 'rgba(38, 20, 8, 0.42)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 236, 195, 0.16)';
    ctx.beginPath();
    ctx.moveTo(42, y + 6);
    ctx.lineTo(470, y + 6);
    ctx.stroke();
  }

  // Sandstone mossy edge curbs on far left & far right
  ctx.fillStyle = '#5F7E28';
  ctx.fillRect(0, 0, 26, 512);
  ctx.fillRect(486, 0, 26, 512);
  ctx.fillStyle = 'rgba(253, 224, 71, 0.25)';
  ctx.fillRect(26, 0, 8, 512);
  ctx.fillRect(478, 0, 8, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createRadialShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(10, 12, 16, 0.72)');
  g.addColorStop(0.55, 'rgba(10, 12, 16, 0.32)');
  g.addColorStop(1, 'rgba(10, 12, 16, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function createVortexDiscTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 122);
  g.addColorStop(0, '#FFFBEB');
  g.addColorStop(0.28, '#5EEAD4');
  g.addColorStop(0.65, '#0D9488');
  g.addColorStop(0.88, '#FACC15');
  g.addColorStop(1, 'rgba(13, 148, 136, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (let arm = 0; arm < 4; arm++) {
    const baseAng = (arm / 4) * Math.PI * 2;
    ctx.beginPath();
    for (let r = 18; r <= 112; r += 8) {
      const a = baseAng + r * 0.045;
      const px = 128 + Math.cos(a) * r;
      const py = 128 + Math.sin(a) * r;
      if (r === 18) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  return new THREE.CanvasTexture(c);
}

export class MarbleRushRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly marbleMeshes: THREE.Mesh[] = [];
  private readonly shadowMeshes: THREE.Mesh[] = [];
  private selfRingMesh: THREE.Mesh | null = null;
  private selfMarbleIdx = 0;
  private readonly vortexDiscs: THREE.Mesh[] = [];
  private readonly gemMeshes: Array<{ id: string; mesh: THREE.Mesh }> = [];
  private readonly obstacleMeshes: Array<{
    sNorm: number;
    d: number;
    radiusM: number;
    col: THREE.Mesh;
    cap: THREE.Mesh;
  }> = [];
  private readonly sparkPool: THREE.Mesh[] = [];
  private readonly backdropDiv: HTMLElement | null;
  private camPosSmooth = new THREE.Vector3();
  private camLookSmooth = new THREE.Vector3();
  private camInitialized = false;
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    physics: MarbleRushPhysics,
    backdropEl: HTMLElement | null
  ) {
    this.backdropDiv = backdropEl;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xe9c99b, 0.0052);

    this.camera = new THREE.PerspectiveCamera(62, 0.56, 0.4, 340);

    // Sunlit Warm Indian Temple Lighting
    const hemi = new THREE.HemisphereLight('#FFFBEB', '#365314', 1.35);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFF3B0', 2.4);
    sun.position.set(45, 85, 35);
    this.scene.add(sun);

    const rimLight = new THREE.DirectionalLight('#38BDF8', 0.65);
    rimLight.position.set(-55, 30, -45);
    this.scene.add(rimLight);

    // Build 3D Aqueduct Track, Arches, Guardrails & Support Pillars
    this.buildTrackGeometry(physics.sampler);
    this.buildBambooShortcuts(physics.sampler);
    this.buildVortexesAndGems(physics);
    this.buildObstacles(physics.sampler);
    this.buildMarbles(physics);
    this.buildSparkPool();
  }

  private buildTrackGeometry(sampler: MarbleTrackSampler): void {
    const frames = sampler.frames;
    const n = frames.length;
    const halfW = sampler.level.trackWidthM * 0.5;
    const deckThickness = 0.65;

    // 1. Continuous Teakwood Aqueduct Deck Ribbon
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= n; i++) {
      const f = frames[i % n];
      const vCoord = (i / n) * (sampler.totalLength / 6);

      // Left edge & Right edge
      const lx = f.x - f.rx * halfW;
      const ly = f.y - f.ry * halfW;
      const lz = f.z - f.rz * halfW;

      const rx = f.x + f.rx * halfW;
      const ry = f.y + f.ry * halfW;
      const rz = f.z + f.rz * halfW;

      positions.push(lx, ly, lz, rx, ry, rz);
      uvs.push(0, vCoord, 1, vCoord);

      if (i < n) {
        const base = i * 2;
        indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }

    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    deckGeo.setIndex(indices);
    deckGeo.computeVertexNormals();

    const teakTex = createTeakwoodTrackTexture();
    const deckMat = new THREE.MeshStandardMaterial({
      map: teakTex,
      roughness: 0.36,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    this.scene.add(deckMesh);

    // 2. Sculpted Sandstone Aqueduct Apron Underneath
    const skirtPos: number[] = [];
    const skirtIdx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const f = frames[i % n];
      const lx = f.x - f.rx * (halfW + 0.25);
      const ly = f.y - f.ry * (halfW + 0.25);
      const lz = f.z - f.rz * (halfW + 0.25);
      const rx = f.x + f.rx * (halfW + 0.25);
      const ry = f.y + f.ry * (halfW + 0.25);
      const rz = f.z + f.rz * (halfW + 0.25);
      skirtPos.push(
        lx, ly, lz,
        lx, ly - deckThickness, lz,
        rx, ry, rz,
        rx, ry - deckThickness, rz
      );
      if (i < n) {
        const b = i * 4;
        const nb = (i + 1) * 4;
        // Left skirt + Right skirt
        skirtIdx.push(b, b + 1, nb, b + 1, nb + 1, nb);
        skirtIdx.push(b + 2, nb + 2, b + 3, b + 3, nb + 2, nb + 3);
      }
    }
    const skirtGeo = new THREE.BufferGeometry();
    skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
    skirtGeo.setIndex(skirtIdx);
    skirtGeo.computeVertexNormals();
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#8D6E48',
      roughness: 0.78,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    this.scene.add(new THREE.Mesh(skirtGeo, stoneMat));

    // 3. Carved Wooden Guardrails along guarded curves & sandstone pillars + scenic arches
    const railMat = new THREE.MeshStandardMaterial({
      color: '#9A5B25',
      roughness: 0.48,
      metalness: 0.1,
    });
    const railPostGeo = new THREE.BoxGeometry(0.24, 0.78, 0.24);
    const railBeamGeo = new THREE.BoxGeometry(0.18, 0.2, 1);

    const pillarGeo = new THREE.CylinderGeometry(0.95, 1.35, 36, 10);
    const foliageGeo = new THREE.DodecahedronGeometry(1.6, 0);
    const marigoldMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.65 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#4D7C0F', roughness: 0.7 });

    for (let i = 0; i < n; i += 2) {
      const f = frames[i];
      const nextF = frames[(i + 2) % n];

      if (!f.unguarded) {
        for (const side of [-1, 1] as const) {
          const offset = side * (halfW - 0.1);
          const ax = f.x + f.rx * offset + f.ux * 0.45;
          const ay = f.y + f.ry * offset + f.uy * 0.45;
          const az = f.z + f.rz * offset + f.uz * 0.45;

          const bx = nextF.x + nextF.rx * offset + nextF.ux * 0.45;
          const by = nextF.y + nextF.ry * offset + nextF.uy * 0.45;
          const bz = nextF.z + nextF.rz * offset + nextF.uz * 0.45;

          const segLen = Math.hypot(bx - ax, by - ay, bz - az);
          const beam = new THREE.Mesh(railBeamGeo, railMat);
          beam.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
          beam.scale.set(1, 1, segLen + 0.12);
          beam.lookAt(bx, by, bz);
          this.scene.add(beam);

          if (i % 6 === 0) {
            const post = new THREE.Mesh(railPostGeo, railMat);
            post.position.set(
              f.x + f.rx * offset + f.ux * 0.35,
              f.y + f.ry * offset + f.uy * 0.35,
              f.z + f.rz * offset + f.uz * 0.35
            );
            this.scene.add(post);
          }
        }
      }

      // Support stone pillars & mossy marigold garden clusters every 18 frames
      if (i % 18 === 0) {
        const pil = new THREE.Mesh(pillarGeo, stoneMat);
        pil.position.set(f.x, f.y - 18.5, f.z);
        this.scene.add(pil);

        const bush = new THREE.Mesh(foliageGeo, i % 36 === 0 ? marigoldMat : leafMat);
        bush.position.set(f.x + f.rx * (halfW + 1.8), f.y - 0.8, f.z + f.rz * (halfW + 1.8));
        this.scene.add(bush);
      }
    }

    // 4. Ornate Start/Finish Carved Sandstone Temple Archway
    const archGroup = new THREE.Group();
    const archColGeo = new THREE.CylinderGeometry(0.65, 0.78, 8.2, 10);
    const archLintGeo = new THREE.BoxGeometry(sampler.level.trackWidthM + 2.4, 1.3, 1.4);
    const goldBannerMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      emissive: '#B45309',
      emissiveIntensity: 0.35,
      metalness: 0.45,
      roughness: 0.3,
    });

    const leftCol = new THREE.Mesh(archColGeo, stoneMat);
    leftCol.position.set(-(halfW + 0.7), 4.0, 0);
    const rightCol = new THREE.Mesh(archColGeo, stoneMat);
    rightCol.position.set(halfW + 0.7, 4.0, 0);
    const lintel = new THREE.Mesh(archLintGeo, stoneMat);
    lintel.position.set(0, 7.6, 0);
    const crownBand = new THREE.Mesh(
      new THREE.BoxGeometry(sampler.level.trackWidthM + 1.2, 0.45, 1.5),
      goldBannerMat
    );
    crownBand.position.set(0, 7.6, 0);

    archGroup.add(leftCol, rightCol, lintel, crownBand);
    const f0 = frames[0];
    archGroup.position.set(f0.x, f0.y, f0.z);
    archGroup.lookAt(f0.x + f0.tx, f0.y + f0.ty, f0.z + f0.tz);
    this.scene.add(archGroup);
  }

  private buildBambooShortcuts(sampler: MarbleTrackSampler): void {
    const bambooMat = new THREE.MeshStandardMaterial({
      color: '#A3B86C',
      roughness: 0.55,
      metalness: 0.05,
    });
    const slatGeo = new THREE.CylinderGeometry(0.11, 0.11, 2.2, 8);
    slatGeo.rotateZ(Math.PI * 0.5);

    for (const sc of sampler.shortcuts) {
      const steps = Math.max(12, Math.floor(sc.chordLengthM * 2.2));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const slat = new THREE.Mesh(slatGeo, bambooMat);
        slat.position.set(
          sc.ax + (sc.bx - sc.ax) * t,
          sc.ay + (sc.by - sc.ay) * t,
          sc.az + (sc.bz - sc.az) * t
        );
        slat.lookAt(sc.bx, sc.by, sc.bz);
        this.scene.add(slat);
      }
    }
  }

  private buildVortexesAndGems(physics: MarbleRushPhysics): void {
    const vortexTex = createVortexDiscTexture();
    const vortexGeo = new THREE.CircleGeometry(1.75, 28);
    vortexGeo.rotateX(-Math.PI * 0.5);
    const vortexMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });

    for (const v of physics.level.vortexes) {
      const wp = physics.sampler.toWorldPoint(
        v.sNorm * physics.sampler.totalLength,
        v.dCenter,
        0.09
      );
      const disc = new THREE.Mesh(vortexGeo, vortexMat);
      disc.position.set(wp.x, wp.y, wp.z);
      this.scene.add(disc);
      this.vortexDiscs.push(disc);
    }

    const gemGeo = new THREE.OctahedronGeometry(0.46, 0);
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: '#10B981',
      emissive: '#059669',
      emissiveIntensity: 0.55,
      roughness: 0.1,
      metalness: 0.15,
      clearcoat: 1.0,
    });
    for (const g of physics.gems) {
      const mesh = new THREE.Mesh(gemGeo, gemMat);
      mesh.position.set(g.x, g.y, g.z);
      this.scene.add(mesh);
      this.gemMeshes.push({ id: g.id, mesh });
    }
  }

  private buildObstacles(sampler: MarbleTrackSampler): void {
    const obGeo = new THREE.CylinderGeometry(0.45, 0.58, 1.35, 14);
    const capGeo = new THREE.SphereGeometry(0.46, 12, 8);
    const obMat = new THREE.MeshStandardMaterial({
      color: '#A88255',
      roughness: 0.72,
      metalness: 0.08,
    });

    for (const ob of sampler.level.obstacles) {
      const wp = sampler.toWorldPoint(
        ob.sNorm * sampler.totalLength,
        ob.d,
        0.65
      );
      const col = new THREE.Mesh(obGeo, obMat);
      col.position.set(wp.x, wp.y, wp.z);
      const cap = new THREE.Mesh(capGeo, obMat);
      cap.position.set(wp.x, wp.y + 0.65, wp.z);
      this.scene.add(col, cap);
      this.obstacleMeshes.push({
        sNorm: ob.sNorm,
        d: ob.d,
        radiusM: ob.radiusM,
        col,
        cap,
      });
    }
  }

  private buildMarbles(physics: MarbleRushPhysics): void {
    const sphereGeo = new THREE.SphereGeometry(MARBLE_RADIUS_M, 28, 24);
    const shadowGeo = new THREE.CircleGeometry(MARBLE_RADIUS_M * 1.25, 20);
    shadowGeo.rotateX(-Math.PI * 0.5);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: createRadialShadowTexture(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });

    for (let idx = 0; idx < physics.marbles.length; idx++) {
      const m = physics.marbles[idx];
      const tex = createSwirlMarbleTexture(m.colorIdx, m.colorHex, m.accentHex);
      const th = MARBLE_SWIRL_THEMES[m.colorIdx % MARBLE_SWIRL_THEMES.length];
      const emissiveHex = m.colorHex ?? th.emissive;
      const mat = new THREE.MeshPhysicalMaterial({
        map: tex,
        emissive: emissiveHex,
        emissiveIntensity: m.isHuman ? 0.26 : 0.16,
        roughness: 0.06,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        reflectivity: 0.95,
      });

      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.position.set(m.worldX, m.worldY, m.worldZ);
      this.scene.add(mesh);
      this.marbleMeshes.push(mesh);

      if (m.isHuman) {
        this.selfMarbleIdx = idx;
        const ringGeo = new THREE.TorusGeometry(MARBLE_RADIUS_M * 1.24, 0.045, 8, 28);
        ringGeo.rotateX(Math.PI * 0.5);
        const ringMat = new THREE.MeshStandardMaterial({
          color: m.accentHex ?? '#FDE68A',
          emissive: '#B47824',
          emissiveIntensity: 0.35,
          metalness: 0.78,
          roughness: 0.22,
        });
        this.selfRingMesh = new THREE.Mesh(ringGeo, ringMat);
        this.selfRingMesh.position.set(m.worldX, m.worldY - MARBLE_RADIUS_M * 0.35, m.worldZ);
        this.scene.add(this.selfRingMesh);
      }

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.position.set(m.worldX, m.worldY - MARBLE_RADIUS_M + 0.06, m.worldZ);
      this.scene.add(shadow);
      this.shadowMeshes.push(shadow);
    }
  }

  private buildSparkPool(): void {
    const sparkGeo = new THREE.OctahedronGeometry(1, 0);
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.sparkPool.push(mesh);
    }
  }

  public resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  public render(physics: MarbleRushPhysics, elapsed: number, dt: number): void {
    if (this.disposed) return;
    const human = physics.getHumanMarble();
    const frame = physics.sampler.sampleAtS(human.s);
    const aheadFrame = physics.sampler.sampleAtS(human.s + 12);

    // Animate spinning Water Boost Vortexes, floating Emerald Gems & Slalom Bollards
    for (const disc of this.vortexDiscs) {
      disc.rotation.y += dt * 3.4;
    }
    const slalomAmp = physics.level.bollardSlalomAmp ?? 0;
    if (slalomAmp > 0) {
      for (let i = 0; i < this.obstacleMeshes.length; i++) {
        const om = this.obstacleMeshes[i];
        const dynD = Math.max(
          -0.82,
          Math.min(0.82, om.d + Math.sin(physics.raceElapsedSec * 2.1 + i * 1.35) * slalomAmp)
        );
        const wp = physics.sampler.toWorldPoint(om.sNorm * physics.sampler.totalLength, dynD, 0.65);
        om.col.position.set(wp.x, wp.y, wp.z);
        om.cap.position.set(wp.x, wp.y + 0.65, wp.z);
      }
    }
    for (let i = 0; i < this.gemMeshes.length; i++) {
      const gRuntime = physics.gems[i];
      const gm = this.gemMeshes[i].mesh;
      gm.visible = !gRuntime.collected;
      if (gm.visible) {
        gm.rotation.y = elapsed * 2.4 + i;
        gm.position.y = gRuntime.y + Math.sin(elapsed * 3.2 + i) * 0.14;
      }
    }

    // Update all 4 Glass-Swirl 3D Marbles + Grounded Contact Shadows
    for (let i = 0; i < physics.marbles.length; i++) {
      const m = physics.marbles[i];
      const mesh = this.marbleMeshes[i];
      const shadow = this.shadowMeshes[i];
      if (!mesh || !shadow) continue;

      mesh.position.set(m.worldX, m.worldY, m.worldZ);
      mesh.quaternion.set(m.qx, m.qy, m.qz, m.qw);
      mesh.visible = m.invulnTimer <= 0 || Math.floor(elapsed * 18) % 2 === 0;

      const sScale = Math.max(0.4, 1 - Math.max(0, m.yOffset) * 0.18);
      shadow.position.set(m.worldX, m.worldY - MARBLE_RADIUS_M - m.yOffset + 0.07, m.worldZ);
      shadow.scale.set(sScale, sScale, sScale);
      shadow.visible = m.splashTimer <= 0;

      if (i === this.selfMarbleIdx && this.selfRingMesh) {
        this.selfRingMesh.position.set(
          m.worldX,
          m.worldY - MARBLE_RADIUS_M * 0.35,
          m.worldZ
        );
        this.selfRingMesh.rotation.y = elapsed * 2.1;
        this.selfRingMesh.visible = m.splashTimer <= 0;
      }
    }

    // Sync Spark Particle Pool cleanly
    for (let i = 0; i < this.sparkPool.length; i++) {
      const spMesh = this.sparkPool[i];
      const sp = physics.sparks[i];
      if (!sp) {
        spMesh.visible = false;
        continue;
      }
      spMesh.visible = true;
      spMesh.position.set(sp.x, sp.y, sp.z);
      spMesh.scale.setScalar(sp.size);
      const mat = spMesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(sp.color);
      mat.opacity = Math.max(0, sp.life / sp.maxLife);
    }

    // Dynamic 3/4 Elevated Chase Camera with Boost FOV pull-back & Curve Look-Ahead
    const boostCamOffset = human.boostActiveTimer > 0 || human.vortexTimer > 0 ? 1.5 : 0;
    const desiredCamPos = new THREE.Vector3(
      human.worldX - frame.tx * (8.4 + boostCamOffset),
      human.worldY + 4.35,
      human.worldZ - frame.tz * (8.4 + boostCamOffset)
    );
    const desiredLook = new THREE.Vector3(
      aheadFrame.x + aheadFrame.rx * (human.d * 1.4),
      aheadFrame.y + 0.7,
      aheadFrame.z + aheadFrame.rz * (human.d * 1.4)
    );

    if (!this.camInitialized) {
      this.camPosSmooth.copy(desiredCamPos);
      this.camLookSmooth.copy(desiredLook);
      this.camInitialized = true;
    } else {
      const camLerp = 1 - Math.exp(-8.8 * dt);
      this.camPosSmooth.lerp(desiredCamPos, camLerp);
      this.camLookSmooth.lerp(desiredLook, camLerp);
    }

    this.camera.position.copy(this.camPosSmooth);
    this.camera.lookAt(this.camLookSmooth);

    const targetFov = human.boostActiveTimer > 0 || human.vortexTimer > 0 ? 69 : 61;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }

    // Subtle horizontal parallax shift on sunlit waterfall temple backdrop
    if (this.backdropDiv) {
      const yaw = Math.atan2(frame.tx, frame.tz);
      const shiftX = Math.sin(yaw) * 18;
      this.backdropDiv.style.transform = `scale(1.1) translateX(${shiftX.toFixed(1)}px)`;
    }

    this.renderer.render(this.scene, this.camera);
  }

  public projectMarblesToScreen(
    physics: MarbleRushPhysics,
    width: number,
    height: number
  ): Array<{ id: string; x: number; y: number; visible: boolean }> {
    if (this.disposed || width <= 0 || height <= 0) return [];
    const vec = new THREE.Vector3();
    return physics.marbles.map((m) => {
      if (m.splashTimer > 0) {
        return { id: m.id, x: -999, y: -999, visible: false };
      }
      vec.set(m.worldX, m.worldY + MARBLE_RADIUS_M * 1.85, m.worldZ);
      vec.project(this.camera);
      const visible = vec.z >= -1 && vec.z <= 1;
      const x = (vec.x * 0.5 + 0.5) * width;
      const y = (-vec.y * 0.5 + 0.5) * height;
      return {
        id: m.id,
        x,
        y,
        visible: visible && x >= -40 && x <= width + 40 && y >= 24 && y <= height + 20,
      };
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) {
        (obj as THREE.Mesh).geometry.dispose();
      }
      const rawMat = (obj as THREE.Mesh).material;
      if (rawMat) {
        const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
        for (const m of mats) {
          const texKeys = ['map', 'roughnessMap', 'metalnessMap', 'normalMap'] as const;
          for (const k of texKeys) {
            const t = (m as unknown as Record<string, THREE.Texture | undefined>)[k];
            t?.dispose();
          }
          m.dispose();
        }
      }
    });
    this.renderer.dispose();
  }
}
