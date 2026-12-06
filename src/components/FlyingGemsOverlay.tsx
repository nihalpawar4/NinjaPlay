import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { sfx } from '../utils/sfx';

export type FlyingGemVariant = 'emerald' | 'amethyst' | 'gold';

export interface GemFlightOptions {
  alreadyReserved?: boolean;
  variant?: FlyingGemVariant;
}

export interface SpendNotification {
  id: number;
  amount: number;
}

export interface FlyingGemsContextValue {
  pendingVisualDelta: number;
  walletPulseTick: number;
  spendNotification: SpendNotification | null;
  reservePendingGems: (amount: number) => void;
  notifySpend: (amount: number) => void;
  triggerGemFlight: (
    originX: number,
    originY: number,
    amount: number,
    options?: GemFlightOptions
  ) => void;
  clearPendingDelta: () => void;
}

const FlyingGemsContext = createContext<FlyingGemsContextValue>({
  pendingVisualDelta: 0,
  walletPulseTick: 0,
  spendNotification: null,
  reservePendingGems: () => {},
  notifySpend: () => {},
  triggerGemFlight: () => {},
  clearPendingDelta: () => {},
});

interface FlyingGemParticle {
  id: number;
  index: number;
  startX: number;
  startY: number;
  popX: number;
  popY: number;
  ctrlX: number;
  ctrlY: number;
  valueChunk: number;
  variant: FlyingGemVariant;
  createdAt: number;
  popDuration: number; // 180ms
  delayMs: number;
  flightDuration: number; // 520-780ms
  trail: Array<{ x: number; y: number }>;
  arrived: boolean;
}

interface ImpactFlare {
  x: number;
  y: number;
  life: number;
  color: string;
}

const VARIANT_COLORS: Record<
  FlyingGemVariant,
  { hi: string; mid: string; deep: string; glow: string }
> = {
  emerald: { hi: '#A7F3D0', mid: '#10B981', deep: '#064E3B', glow: '#34D399' },
  amethyst: { hi: '#F5D0FE', mid: '#A855F7', deep: '#4C1D95', glow: '#C084FC' },
  gold: { hi: '#FEF9C3', mid: '#F59E0B', deep: '#78350F', glow: '#FACC15' },
};

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function getWalletAnchor(): { x: number; y: number } {
  const candidates = document.querySelectorAll<HTMLElement>('[data-gem-target="wallet"]');
  for (let i = candidates.length - 1; i >= 0; i--) {
    const el = candidates[i];
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const style = window.getComputedStyle(el);
      if (style.visibility !== 'hidden' && parseFloat(style.opacity || '1') > 0.05) {
        return {
          x: rect.left + Math.min(20, rect.width * 0.22),
          y: rect.top + rect.height * 0.5,
        };
      }
    }
  }
  return { x: window.innerWidth - 78, y: 36 };
}

function drawFacetedGem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  variant: FlyingGemVariant
): void {
  const col = VARIANT_COLORS[variant];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);

  const r = radius;
  ctx.shadowColor = col.glow;
  ctx.shadowBlur = 10;

  const grad = ctx.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, col.hi);
  grad.addColorStop(0.5, col.mid);
  grad.addColorStop(1, col.deep);

  ctx.beginPath();
  ctx.moveTo(-r * 0.48, -r * 0.85);
  ctx.lineTo(r * 0.48, -r * 0.85);
  ctx.lineTo(r * 0.92, -r * 0.22);
  ctx.lineTo(0, r * 0.95);
  ctx.lineTo(-r * 0.92, -r * 0.22);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = col.hi;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Crisp top table facet highlight
  ctx.beginPath();
  ctx.moveTo(-r * 0.48, -r * 0.85);
  ctx.lineTo(r * 0.48, -r * 0.85);
  ctx.lineTo(r * 0.24, -r * 0.28);
  ctx.lineTo(-r * 0.24, -r * 0.28);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.fill();

  ctx.restore();
}

export const FlyingGemsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pendingVisualDelta, setPendingVisualDelta] = useState(0);
  const [walletPulseTick, setWalletPulseTick] = useState(0);
  const [spendNotification, setSpendNotification] = useState<SpendNotification | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gemsRef = useRef<FlyingGemParticle[]>([]);
  const flaresRef = useRef<ImpactFlare[]>([]);
  const rafRef = useRef<number | null>(null);
  const idCounterRef = useRef(1);
  const spendTimerRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);

  const scheduleWatchdog = useCallback(() => {
    if (watchdogTimerRef.current !== null) {
      window.clearTimeout(watchdogTimerRef.current);
    }
    watchdogTimerRef.current = window.setTimeout(() => {
      if (gemsRef.current.length === 0) {
        setPendingVisualDelta(0);
      } else {
        // Hard clamp after max expected flight window so wallet can never stick low
        gemsRef.current = [];
        setPendingVisualDelta(0);
      }
      watchdogTimerRef.current = null;
    }, 1850);
  }, []);

  const reservePendingGems = useCallback(
    (amount: number) => {
      if (amount <= 0) return;
      setPendingVisualDelta((prev) => prev + amount);
      scheduleWatchdog();
    },
    [scheduleWatchdog]
  );

  const notifySpend = useCallback((amount: number) => {
    if (amount <= 0) return;
    // Debits snap displayedGems === trueGems immediately with zero visual hold lag
    setPendingVisualDelta(0);
    if (spendTimerRef.current !== null) {
      window.clearTimeout(spendTimerRef.current);
    }
    const id = idCounterRef.current++;
    setSpendNotification({ id, amount });
    spendTimerRef.current = window.setTimeout(() => {
      setSpendNotification((prev) => (prev?.id === id ? null : prev));
    }, 950);
  }, []);

  const clearPendingDelta = useCallback(() => {
    if (watchdogTimerRef.current !== null) {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
    setPendingVisualDelta(0);
  }, []);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;

    const frame = () => {
      const now = performance.now();
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');

      if (canvas && ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = window.innerWidth;
        const h = window.innerHeight;
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);

        const target = getWalletAnchor();
        let arrivedDeltaSum = 0;
        let arrivedCount = 0;

        for (let i = gemsRef.current.length - 1; i >= 0; i--) {
          const g = gemsRef.current[i];
          const elapsed = now - g.createdAt;

          let gx = g.startX;
          let gy = g.startY;
          let scale = 1;
          let rot = 0;

          if (elapsed < g.popDuration) {
            const pt = Math.min(1, elapsed / g.popDuration);
            const ep = easeOutBack(pt);
            gx = g.startX + (g.popX - g.startX) * ep;
            gy = g.startY + (g.popY - g.startY) * ep;
            scale = 0.55 + 0.55 * ep;
            rot = pt * 0.45;
          } else {
            const flightElapsed = elapsed - g.popDuration - g.delayMs;
            if (flightElapsed < 0) {
              gx = g.popX;
              gy = g.popY;
              scale = 1.05;
              rot = 0.45 + (elapsed * 0.002);
            } else {
              const t = Math.min(1, flightElapsed / g.flightDuration);
              const et = easeInOutCubic(t);
              const inv = 1 - et;

              // Quadratic Bézier arc directly to [data-gem-target="wallet"]
              gx = inv * inv * g.popX + 2 * inv * et * g.ctrlX + et * et * target.x;
              gy = inv * inv * g.popY + 2 * inv * et * g.ctrlY + et * et * target.y;
              scale = 1.08 - 0.36 * et;
              rot = 0.45 + et * Math.PI * 2.1;

              g.trail.push({ x: gx, y: gy });
              if (g.trail.length > 9) g.trail.shift();

              if (t >= 1) {
                g.arrived = true;
                arrivedDeltaSum += g.valueChunk;
                arrivedCount += 1;
                sfx.playGemTick(g.index);
                flaresRef.current.push({
                  x: target.x,
                  y: target.y,
                  life: 1,
                  color: VARIANT_COLORS[g.variant].glow,
                });
                gemsRef.current.splice(i, 1);
                continue;
              }
            }
          }

          // Luminous curved comet tail behind arriving gem
          if (g.trail.length > 1) {
            ctx.save();
            ctx.lineCap = 'round';
            for (let ti = 1; ti < g.trail.length; ti++) {
              const p0 = g.trail[ti - 1];
              const p1 = g.trail[ti];
              const ratio = ti / g.trail.length;
              ctx.strokeStyle = VARIANT_COLORS[g.variant].glow;
              ctx.globalAlpha = ratio * 0.45;
              ctx.lineWidth = Math.max(1.5, 5.5 * ratio);
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
            }
            ctx.restore();
          }

          drawFacetedGem(ctx, gx, gy, 10.5 * scale, rot, g.variant);
        }

        // Wallet impact halo ripples
        for (let i = flaresRef.current.length - 1; i >= 0; i--) {
          const fl = flaresRef.current[i];
          fl.life -= 0.08;
          if (fl.life <= 0) {
            flaresRef.current.splice(i, 1);
            continue;
          }
          const r = 12 + (1 - fl.life) * 20;
          ctx.save();
          ctx.strokeStyle = fl.color;
          ctx.globalAlpha = fl.life * 0.75;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(fl.x, fl.y, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        ctx.restore();

        if (arrivedCount > 0) {
          setPendingVisualDelta((prev) => Math.max(0, prev - arrivedDeltaSum));
          setWalletPulseTick((prev) => prev + arrivedCount);
        }
        if (gemsRef.current.length === 0) {
          setPendingVisualDelta(0);
        }
      }

      if (gemsRef.current.length > 0 || flaresRef.current.length > 0) {
        rafRef.current = window.requestAnimationFrame(frame);
      } else {
        rafRef.current = null;
        if (watchdogTimerRef.current !== null) {
          window.clearTimeout(watchdogTimerRef.current);
          watchdogTimerRef.current = null;
        }
        setPendingVisualDelta(0);
      }
    };

    rafRef.current = window.requestAnimationFrame(frame);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (spendTimerRef.current !== null) {
        window.clearTimeout(spendTimerRef.current);
      }
      if (watchdogTimerRef.current !== null) {
        window.clearTimeout(watchdogTimerRef.current);
      }
      setPendingVisualDelta(0);
    };
  }, []);

  const triggerGemFlight = useCallback(
    (originX: number, originY: number, amount: number, options?: GemFlightOptions) => {
      if (amount <= 0) return;

      const count = Math.min(18, Math.max(10, Math.round(amount / 18) + 8));
      const baseChunk = Math.floor(amount / count);
      let remainder = amount - baseChunk * count;

      if (!options?.alreadyReserved) {
        setPendingVisualDelta((prev) => prev + amount);
      }

      const target = getWalletAnchor();
      const now = performance.now();
      const variant: FlyingGemVariant = options?.variant ?? 'emerald';

      for (let i = 0; i < count; i++) {
        const chunk = baseChunk + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder--;

        const radialAngle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const popRadius = 24 + Math.random() * 28;
        const popX = originX + Math.cos(radialAngle) * popRadius;
        const popY = originY + Math.sin(radialAngle) * popRadius;

        // Curved Quadratic Bézier control point fanning gracefully toward wallet
        const midX = (popX + target.x) * 0.5;
        const midY = (popY + target.y) * 0.5;
        const curveSide = (i % 2 === 0 ? -1 : 1) * (42 + Math.random() * 72);
        const ctrlX = midX + curveSide;
        const ctrlY = Math.min(midY, target.y) - 24 + (Math.random() - 0.5) * 65;

        gemsRef.current.push({
          id: idCounterRef.current++,
          index: i,
          startX: originX,
          startY: originY,
          popX,
          popY,
          ctrlX,
          ctrlY,
          valueChunk: chunk,
          variant,
          createdAt: now,
          popDuration: 180,
          delayMs: i * 32,
          flightDuration: 520 + (i / count) * 260,
          trail: [],
          arrived: false,
        });
      }

      startLoop();
      scheduleWatchdog();
    },
    [scheduleWatchdog, startLoop]
  );

  return (
    <FlyingGemsContext.Provider
      value={{
        pendingVisualDelta,
        walletPulseTick,
        spendNotification,
        reservePendingGems,
        notifySpend,
        triggerGemFlight,
        clearPendingDelta,
      }}
    >
      {children}
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-[110] w-full h-full"
      />
    </FlyingGemsContext.Provider>
  );
};

export function useFlyingGems(): FlyingGemsContextValue {
  return useContext(FlyingGemsContext);
}
