import React, { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import { ThemeId } from '../types/game';

export type ParticleVariant = 'gold' | 'emerald' | 'royal';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vr: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'spark' | 'shard' | 'orb';
}

interface ParticleContextValue {
  burst: (clientX: number, clientY: number, variant?: ParticleVariant, count?: number) => void;
  burstCenter: (variant?: ParticleVariant, count?: number) => void;
}

const ParticleContext = createContext<ParticleContextValue>({
  burst: () => {},
  burstCenter: () => {},
});

export const useParticleBurst = () => useContext(ParticleContext);

const VARIANT_COLORS: Record<ParticleVariant, string[]> = {
  gold: ['#FFFBEB', '#FFE169', '#FACC15', '#F59E0B', '#FB923C'],
  emerald: ['#ECFDF5', '#C6FF00', '#34D399', '#10B981', '#A7F3D0'],
  royal: ['#FAF5FF', '#F472B6', '#C084FC', '#FACC15', '#E879F9'],
};

/**
 * 60 FPS Canvas Particle Overlay for physical gem shards, sparks & soft orbs.
 */
export const ParticleBurstProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const rafRef = useRef<number | null>(null);

  const ensureLoop = useCallback(() => {
    if (rafRef.current !== null) return;

    const step = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafRef.current = null;
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = null;
        return;
      }

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const alive: Particle[] = [];
      for (const p of particlesRef.current) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;

        p.vx *= 0.96;
        p.vy = p.vy * 0.96 + 0.19; // gravity + air drag
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vr;

        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;

        if (p.shape === 'shard') {
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.lineTo(p.size * 0.72, 0);
          ctx.lineTo(0, p.size);
          ctx.lineTo(-p.size * 0.72, 0);
          ctx.closePath();
          ctx.fill();
        } else if (p.shape === 'orb') {
          ctx.shadowBlur = 10;
          ctx.shadowColor = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size * 0.9, -p.size * 0.28, p.size * 1.8, p.size * 0.56);
        }

        ctx.restore();
        alive.push(p);
      }

      ctx.restore();
      particlesRef.current = alive;

      if (alive.length > 0) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(step);
  }, []);

  const burst = useCallback(
    (clientX: number, clientY: number, variant: ParticleVariant = 'gold', count = 28) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const colors = VARIANT_COLORS[variant];
      const shapes: Particle['shape'][] = ['spark', 'shard', 'orb'];

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = 2.4 + Math.random() * 6.8;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2.2,
          size: 3.2 + Math.random() * 4.5,
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.28,
          life: 0,
          maxLife: 36 + Math.floor(Math.random() * 24),
          color: colors[i % colors.length],
          shape: shapes[i % shapes.length],
        });
      }

      ensureLoop();
    },
    [ensureLoop]
  );

  const burstCenter = useCallback(
    (variant: ParticleVariant = 'gold', count = 36) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      burst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.45, variant, count);
    },
    [burst]
  );

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <ParticleContext.Provider value={{ burst, burstCenter }}>
      {children}
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-[90] h-full w-full"
      />
    </ParticleContext.Provider>
  );
};

/**
 * Subtle 2D Canvas ambient drifting dust motes / lantern embers behind HUD.
 */
export const AmbientAtmosphere: React.FC<{ theme: ThemeId }> = ({ theme }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motes = Array.from({ length: 22 }, () => ({
      x: Math.random() * 430,
      y: Math.random() * 900,
      r: 1.1 + Math.random() * 2.1,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.15 - Math.random() * 0.3,
      phase: Math.random() * Math.PI * 2,
    }));

    const moteColor =
      theme === 'emerald-jungle'
        ? '#A7F3D0'
        : theme === 'twilight-lanterns'
        ? '#FDBA74'
        : theme === 'obsidian-stealth'
        ? '#C6FF00'
        : '#FEF08A';

    let raf = 0;
    const render = (t: number) => {
      const w = (canvas.width = canvas.offsetWidth || 430);
      const h = (canvas.height = canvas.offsetHeight || 900);
      ctx.clearRect(0, 0, w, h);

      for (const m of motes) {
        m.x = (m.x + m.vx + w) % w;
        m.y = (m.y + m.vy + h) % h;
        const alpha = 0.22 + 0.38 * (0.5 + 0.5 * Math.sin(t * 0.0018 + m.phase));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = moteColor;
        ctx.shadowBlur = 8;
        ctx.shadowColor = moteColor;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
    />
  );
};
