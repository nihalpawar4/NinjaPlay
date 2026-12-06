import React, { useEffect, useRef, useState } from 'react';
import { SPIN_WEDGES, SpinWedge } from '../engine/rewardsEngine';
import { useParticleBurst } from './ParticleBurst';
import { sfx } from '../utils/sfx';

const WEDGE_STYLES = [
  { bg1: '#3B1926', bg2: '#1C0B12', accent: '#F87171', iconKind: 'gem' as const },      // +25
  { bg1: '#854D0E', bg2: '#422006', accent: '#FACC15', iconKind: 'gem' as const },      // +50
  { bg1: '#065F46', bg2: '#022C22', accent: '#34D399', iconKind: 'box' as const },      // BOX
  { bg1: '#1E3A5F', bg2: '#0B192C', accent: '#38BDF8', iconKind: 'gem' as const },      // +100
  { bg1: '#4C1D95', bg2: '#250D4D', accent: '#C084FC', iconKind: 'gem' as const },      // +150
  { bg1: '#7C2D12', bg2: '#3B1206', accent: '#FB923C', iconKind: 'gem' as const },      // +75
  { bg1: '#047857', bg2: '#022C22', accent: '#C6FF00', iconKind: 'gem' as const },      // +250
  { bg1: '#1E3A8A', bg2: '#0B1942', accent: '#60A5FA', iconKind: 'gem' as const },      // +40
];

/**
 * Studio-Grade Metallic Gold & Jewel-Toned Daily Spin Wheel:
 * - Zero overflow stray elements outside bezel
 * - Custom faceted vector SVG icons inside every wedge (Gems, Treasure Box)
 * - Auto-oriented legible text + golden top spotlight beam on settled win
 */
export const DailySpinWheel: React.FC<{
  spinning: boolean;
  targetRotation: number;
  winningWedgeIndex: number | null;
  onSpinEnd?: (wedge: SpinWedge) => void;
}> = ({ spinning, targetRotation, winningWedgeIndex }) => {
  const [angle, setAngle] = useState(0);
  const [flapperDeg, setFlapperDeg] = useState(0);
  const [activeStud, setActiveStud] = useState(0);
  const wheelBoxRef = useRef<HTMLDivElement | null>(null);
  const currentAngleRef = useRef(0);
  const { burst } = useParticleBurst();

  // Gentle studio bezel stud chase when idle
  useEffect(() => {
    if (spinning) return;
    const t = window.setInterval(() => {
      setActiveStud((s) => (s + 1) % 16);
    }, 360);
    return () => window.clearInterval(t);
  }, [spinning]);

  // 4.2s Quintic ease-out physics spin loop + spring pointer flapper
  useEffect(() => {
    if (!spinning) {
      currentAngleRef.current = targetRotation;
      setAngle(targetRotation);
      setFlapperDeg(0);
      return;
    }

    const startAngle = currentAngleRef.current;
    const delta = targetRotation - startAngle;
    const duration = 4200;
    const startTime = performance.now();
    let lastStudStep = Math.floor(startAngle / 22.5);
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 4.2);
      const current = startAngle + delta * eased;
      currentAngleRef.current = current;
      setAngle(current);

      const studStep = Math.floor(current / 22.5);
      if (studStep !== lastStudStep) {
        lastStudStep = studStep;
        setActiveStud(((studStep % 16) + 16) % 16);
        sfx.playSpinTick();
        const deflection = Math.max(-28, Math.min(-10, -28 * (1 - t * 0.65)));
        setFlapperDeg(deflection);
      } else {
        setFlapperDeg((prev) => prev * 0.78);
      }

      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        currentAngleRef.current = targetRotation;
        setAngle(targetRotation);
        setFlapperDeg(0);
        if (wheelBoxRef.current) {
          const rect = wheelBoxRef.current.getBoundingClientRect();
          burst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.35, 'gold', 30);
        }
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [spinning, targetRotation, burst]);

  const showSpotlight = !spinning && winningWedgeIndex !== null;

  return (
    <div ref={wheelBoxRef} className="relative w-[152px] h-[152px] shrink-0 select-none overflow-visible">
      {/* Golden Spotlight Cone illuminating winning top wedge cleanly inside frame */}
      {showSpotlight && (
        <div
          className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 w-24 h-24 z-10 opacity-85 transition-opacity duration-300"
          style={{
            background:
              'conic-gradient(from 157deg at 50% 0%, rgba(254, 240, 138, 0.52) 0deg, rgba(251, 191, 36, 0.14) 46deg, transparent 48deg)',
            clipPath: 'polygon(50% 0%, 10% 100%, 90% 100%)',
          }}
        />
      )}

      {/* Spring-Loaded Brushed Gold Top Pointer Flapper */}
      <div
        className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-30 origin-[50%_20%]"
        style={{ transform: `translateX(-50%) rotate(${flapperDeg}deg)` }}
      >
        <svg viewBox="0 0 32 28" className="w-8 h-7 drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]">
          <defs>
            <linearGradient id="flapperGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF7B2" />
              <stop offset="50%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>
          </defs>
          <polygon
            points="16,25 4,4 28,4"
            fill="url(#flapperGold)"
            stroke="#78350F"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="8" r="3" fill="#451A03" stroke="#FEF08A" strokeWidth="1" />
        </svg>
      </div>

      {/* Brushed Antique-Gold Outer Bezel */}
      <div className="w-full h-full rounded-full p-[5px] bg-gradient-to-b from-[#FFF3B0] via-[#D97706] to-[#78350F] shadow-[0_12px_28px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.28)] relative overflow-hidden">
        {/* 16 Brass Rim Studs */}
        {Array.from({ length: 16 }).map((_, idx) => {
          const rad = (idx * 22.5 * Math.PI) / 180;
          const left = 50 + 47.2 * Math.sin(rad);
          const top = 50 - 47.2 * Math.cos(rad);
          const lit = idx === activeStud || (spinning && idx % 2 === activeStud % 2);
          return (
            <span
              key={idx}
              style={{ left: `${left}%`, top: `${top}%` }}
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full z-20 transition-all ${
                lit
                  ? 'bg-[#FFFBEB] shadow-[0_1px_4px_rgba(250,204,21,0.6)] scale-115'
                  : 'bg-amber-900/85 border border-amber-200/40'
              }`}
            />
          );
        })}

        {/* Rotating Jewel-Toned Wheel (strictly clipped inside circle) */}
        <div
          className="w-full h-full rounded-full overflow-hidden border-2 border-amber-950 relative bg-slate-950"
          style={{ transform: `rotate(${angle}deg)` }}
        >
          <svg viewBox="0 0 160 160" className="w-full h-full block">
            <defs>
              <radialGradient id="wheelCenterHub" cx="38%" cy="32%" r="65%">
                <stop offset="0%" stopColor="#FFFBEB" />
                <stop offset="48%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#78350F" />
              </radialGradient>
            </defs>

            {SPIN_WEDGES.map((w, i) => {
              const startDeg = i * 45 - 90;
              const endDeg = startDeg + 45;
              const rad1 = (startDeg * Math.PI) / 180;
              const rad2 = (endDeg * Math.PI) / 180;
              const x1 = 80 + 78 * Math.cos(rad1);
              const y1 = 80 + 78 * Math.sin(rad1);
              const x2 = 80 + 78 * Math.cos(rad2);
              const y2 = 80 + 78 * Math.sin(rad2);

              const midDeg = i * 45 + 22.5;
              const worldMid = (((midDeg + angle) % 360) + 360) % 360;
              const flipText = worldMid > 90 && worldMid < 270;
              const st = WEDGE_STYLES[i % WEDGE_STYLES.length];
              const isWinner = showSpotlight && winningWedgeIndex === i;

              return (
                <g key={w.id}>
                  <path
                    d={`M80,80 L${x1},${y1} A78,78 0 0,1 ${x2},${y2} Z`}
                    fill={isWinner ? st.accent : st.bg1}
                    stroke="#FDE047"
                    strokeOpacity={isWinner ? '1' : '0.62'}
                    strokeWidth={isWinner ? '2' : '1.2'}
                  />
                  <path
                    d={`M80,80 L${x1},${y1} A78,78 0 0,1 ${x2},${y2} Z`}
                    fill={st.bg2}
                    fillOpacity={isWinner ? '0.15' : '0.42'}
                  />

                  {/* Icon + Label oriented cleanly along wedge centerline */}
                  <g transform={`translate(80, 80) rotate(${midDeg})`}>
                    {/* Inline Crisp Vector Wedge Illustration at outer radius r=-55 */}
                    <g transform="translate(0, -55)">
                      {st.iconKind === 'gem' && (
                        <g>
                          <polygon
                            points="-5,-6 5,-6 8,-1 0,8 -8,-1"
                            fill={st.accent}
                            stroke="#FFFFFF"
                            strokeOpacity="0.85"
                            strokeWidth="0.9"
                            strokeLinejoin="round"
                          />
                          <polygon points="-4,-5.5 4,-5.5 2.5,-1.5 -2.5,-1.5" fill="#FFFFFF" fillOpacity="0.55" />
                        </g>
                      )}
                      {st.iconKind === 'box' && (
                        <g>
                          <rect
                            x="-7.5"
                            y="-3.5"
                            width="15"
                            height="10"
                            rx="2"
                            fill="#B45309"
                            stroke="#FEF08A"
                            strokeWidth="1"
                          />
                          <path
                            d="M-7.5 -2 C-7.5 -7 7.5 -7 7.5 -2 Z"
                            fill="#34D399"
                            stroke="#FEF08A"
                            strokeWidth="1"
                          />
                          <rect x="-2" y="-3" width="4" height="5" rx="0.8" fill="#FEF08A" />
                        </g>
                      )}
                    </g>

                    {/* Always-Upright Readable Value Label at r=-36 */}
                    <g transform={`translate(0, -36) ${flipText ? 'rotate(180)' : ''}`}>
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        fill={isWinner ? '#0F172A' : '#FFFFFF'}
                        fontSize="10.2"
                        fontWeight="900"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                      >
                        {w.shortLabel}
                      </text>
                    </g>
                  </g>
                </g>
              );
            })}

            <circle
              cx="80"
              cy="80"
              r="19"
              fill="url(#wheelCenterHub)"
              stroke="#78350F"
              strokeWidth="2.5"
            />
            <circle cx="80" cy="80" r="7" fill="#FEF08A" />
          </svg>
        </div>

        {/* Glossy Dome Specular Overlay */}
        <div
          className="pointer-events-none absolute inset-1.5 rounded-full"
          style={{
            background:
              'linear-gradient(150deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.03) 45%, rgba(0,0,0,0.3) 100%)',
          }}
        />
      </div>
    </div>
  );
};
