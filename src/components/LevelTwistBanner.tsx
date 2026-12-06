import React, { useEffect, useState } from 'react';
import { LevelTwistSpec } from '../types/game';

/**
 * Non-blocking 2.2s upper-center toast banner announcing the active level's
 * mechanical twist or Milestone Boss Stage when gameplay begins.
 */
export const LevelTwistBanner: React.FC<{
  level: number;
  twist: LevelTwistSpec;
  isBossLevel?: boolean;
  triggerKey?: string | number;
}> = ({ level, twist, isBossLevel = false, triggerKey = level }) => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>('visible');

  const showBanner = twist.id !== 'classic' || isBossLevel;

  useEffect(() => {
    if (!showBanner) {
      setPhase('hidden');
      return;
    }
    setPhase('visible');
    const fadeTimer = window.setTimeout(() => setPhase('fading'), 1850);
    const hideTimer = window.setTimeout(() => setPhase('hidden'), 2200);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [level, showBanner, triggerKey, twist.id]);

  if (!showBanner || phase === 'hidden') return null;

  return (
    <div
      className={`pointer-events-none absolute top-[94px] inset-x-3 z-30 flex justify-center transition-all duration-350 ${
        phase === 'fading' ? 'opacity-0 -translate-y-2' : 'opacity-100 translate-y-0'
      }`}
    >
      <div className="max-w-[374px] rounded-2xl bg-[#0E131E]/92 backdrop-blur-md border border-[#DAB36C]/70 px-3.5 py-2 shadow-[0_12px_28px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.1)] text-center">
        <p className="font-display font-black text-xs tracking-[0.14em] text-[#FDE68A] uppercase leading-tight">
          LEVEL {level} &bull; {twist.title}
          {twist.secondaryTwist ? ` + ${twist.secondaryTwist.title}` : ''}
        </p>
        <p className="text-[11px] font-semibold text-slate-200 leading-snug mt-0.5">
          {twist.description}
          {twist.secondaryTwist ? ` • ${twist.secondaryTwist.description}` : ''}
        </p>
      </div>
    </div>
  );
};

/**
 * Compact matte obsidian-and-gold Twist Pill displayed above primary CTA buttons
 * in GameLaunchModal and WorldMap.
 */
export const LevelTwistPill: React.FC<{
  twist: LevelTwistSpec;
  isBossLevel?: boolean;
  compact?: boolean;
}> = ({ twist, isBossLevel = false, compact = false }) => (
  <div
    className={`rounded-xl px-3 ${compact ? 'py-1.5' : 'py-2'} bg-[#121826]/95 border flex items-center justify-between gap-2 ${
      isBossLevel
        ? 'border-[#FDE68A]/65 shadow-[0_0_16px_rgba(218,179,108,0.16)]'
        : 'border-[#DAB36C]/45'
    }`}
  >
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span
          className={`text-[10px] font-black tracking-[0.14em] uppercase ${
            isBossLevel ? 'text-[#FDE68A]' : 'text-[#DAB36C]'
          }`}
        >
          {twist.badgeText}
        </span>
        {twist.secondaryTwist && (
          <span className="text-[9px] font-extrabold tracking-wider uppercase px-1.5 py-0.5 rounded bg-[#2A1F10] border border-[#DAB36C]/45 text-[#FDE68A]">
            + {twist.secondaryTwist.title}
          </span>
        )}
      </div>
      <p className="text-[11px] font-semibold text-slate-300 truncate leading-snug mt-0.5">
        {twist.description}
        {twist.secondaryTwist ? ` • ${twist.secondaryTwist.description}` : ''}
      </p>
    </div>
    {isBossLevel && (
      <span className="shrink-0 px-2 py-0.5 rounded-lg bg-[#3A2C1D] border border-[#FDE68A]/55 text-[9px] font-black tracking-widest text-[#FDE68A] uppercase">
        BOSS
      </span>
    )}
  </div>
);
