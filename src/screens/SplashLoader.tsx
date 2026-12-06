import React, { useEffect, useState } from 'react';
import { NinjaPlayLogo } from '../assets/svg/NinjaPlayLogo';
import { ScenicBackdrop } from '../theme/ThemeProvider';
import { backend } from '../services/backend';
import { generateProceduralLevel } from '../engine/levelEngine';
import { PlayerProgress } from '../types/game';
import { sfx } from '../utils/sfx';

const TIPS = [
  'Tip: Open Surprise Boxes to unlock rare avatars and scenic themes',
  'Tip: Tap tiles in Bingo 25 to select, then hit CALL to claim bonus Gems',
  'Tip: Complete daily quests and 7-day streaks for Royal Chests',
  'Tip: Create a 6-character Room Code to play live synced matches with friends',
];

export const SplashLoader: React.FC<{
  onReady: (progress: PlayerProgress) => void;
}> = ({ onReady }) => {
  const [percent, setPercent] = useState(10);
  const [stageLabel, setStageLabel] = useState('Loading theme tokens & SVG registry...');
  const [loadedProgress, setLoadedProgress] = useState<PlayerProgress | null>(null);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const tipTimer = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % TIPS.length);
    }, 2600);
    return () => window.clearInterval(tipTimer);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const runBootPipeline = async () => {
      setStageLabel('Loading theme tokens & SVG asset registry...');
      setPercent(18);
      try {
        if (document.fonts?.ready) {
          await Promise.race([
            document.fonts.ready,
            new Promise((res) => setTimeout(res, 350)),
          ]);
        }
      } catch {
        // continue
      }
      if (cancelled) return;
      setPercent(32);

      setStageLabel('Initializing procedural level engine & WebAudio SFX...');
      await new Promise((res) => setTimeout(res, 180));
      generateProceduralLevel('bingo25', 1);
      generateProceduralLevel('bingo25', 9);
      generateProceduralLevel('monsoonlane', 1);
      sfx.isMuted();
      if (cancelled) return;
      setPercent(58);

      setStageLabel('Connecting player session, wallet & streak...');
      const playerProgress = await backend.initSession();
      if (cancelled) return;
      setPercent(82);

      setStageLabel('Syncing online presence & preloading Bingo 25...');
      await Promise.all([
        import('../games/bingo25/Bingo25Game'),
        new Promise((res) => setTimeout(res, 220)),
      ]);
      if (cancelled) return;
      setPercent(100);
      setStageLabel('Arcade courtyard ready!');
      setLoadedProgress(playerProgress);
    };

    runBootPipeline();
    return () => {
      cancelled = true;
    };
  }, []);

  const isComplete = percent >= 100 && loadedProgress !== null;

  // Staggered boot reveal thresholds across the courtyard squad
  const showCenterHero = percent >= 10;
  const showPets = percent >= 25;
  const showInnerFlank = percent >= 45;
  const showOuterFlank = percent >= 65;

  const dustMotes = [
    { left: '72%', bottom: '56px', delay: '0s', dur: '3.6s' },
    { left: '81%', bottom: '44px', delay: '0.9s', dur: '4.2s' },
    { left: '88%', bottom: '68px', delay: '1.7s', dur: '3.9s' },
    { left: '66%', bottom: '36px', delay: '2.2s', dur: '4.5s' },
    { left: '46%', bottom: '128px', delay: '0.6s', dur: '4.8s' },
    { left: '55%', bottom: '146px', delay: '1.4s', dur: '4.1s' },
  ];

  const handleStart = () => {
    if (!loadedProgress) return;
    sfx.win();
    onReady(loadedProgress);
  };

  return (
    <div className="relative flex flex-col justify-between h-full w-full overflow-hidden">
      <ScenicBackdrop theme="sunlit-courtyard" variant="splash" />

      {/* Compact Top Emblem & Title (~17% viewport height, zero wasted margin) */}
      <div className="relative z-40 shrink-0 flex flex-col items-center pt-3 px-4 text-center">
        <div className="relative mb-1 animate-float-slow">
          <div className="absolute -inset-2.5 rounded-3xl bg-lime-400/25 blur-xl" />
          <NinjaPlayLogo className="relative w-12 h-12 sm:w-14 sm:h-14 drop-shadow-[0_10px_18px_rgba(0,0,0,0.68)]" />
        </div>

        <h1 className="font-display font-black text-[40px] sm:text-[46px] leading-[0.86] tracking-tight text-embossed-gold">
          NINJAPLAY
        </h1>

        <div className="mt-1.5 px-4 py-0.5 rounded-full bg-gradient-to-r from-amber-950/90 via-amber-800/95 to-amber-950/90 border border-amber-300/70 shadow-lg">
          <span className="font-display font-extrabold text-[11px] tracking-[0.22em] text-amber-100 uppercase">
            ARCADE ADVENTURE AWAITS
          </span>
        </div>
      </div>

      {/* Large Heroic Center Squad Showcase (~50% viewport height, tight V-lineup, pointer-events-none) */}
      <div className="pointer-events-none relative z-10 flex-1 min-h-0 w-full flex items-end justify-center overflow-visible">
        <div className="relative w-full max-w-[420px] h-full">
          {/* Drifting golden dust motes near chest & sunlit courtyard */}
          {dustMotes.map((m, idx) => (
            <div
              key={idx}
              className="absolute z-20 w-1.5 h-1.5 rounded-full bg-amber-200 anim-splash-dust"
              style={{
                left: m.left,
                bottom: m.bottom,
                animationDelay: m.delay,
                animationDuration: m.dur,
              }}
            />
          ))}

          {/* Left Outer Flank (z-10): Mira Ranger */}
          <div
            className="absolute left-[calc(50%-124px)] sm:left-[calc(50%-146px)] bottom-[36px] z-10 origin-bottom transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              opacity: showOuterFlank ? 0.96 : 0,
              transform: showOuterFlank
                ? 'translate(-50%, 0px) scale(1)'
                : 'translate(-50%, 26px) scale(0.92)',
              transitionDelay: '180ms',
            }}
          >
            <div className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[56%] h-4 rounded-full bg-black/60 blur-md" />
            <div className="anim-splash-breath" style={{ animationDelay: '0.7s' }}>
              <img
                src="/assets/heroes/mira/angle_0.png"
                alt="Mira Ranger"
                draggable={false}
                className="h-[26dvh] max-h-[230px] min-h-[156px] w-auto object-contain select-none brightness-95 translate-y-[3.8%]"
                style={{
                  filter:
                    'drop-shadow(0 6px 14px rgba(0,0,0,0.65)) drop-shadow(0 0 8px rgba(52,211,153,0.18))',
                }}
              />
            </div>
          </div>

          {/* Right Outer Flank (z-10): Vayu Guardian */}
          <div
            className="absolute left-[calc(50%+124px)] sm:left-[calc(50%+146px)] bottom-[36px] z-10 origin-bottom transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              opacity: showOuterFlank ? 0.96 : 0,
              transform: showOuterFlank
                ? 'translate(-50%, 0px) scale(1)'
                : 'translate(-50%, 26px) scale(0.92)',
              transitionDelay: '240ms',
            }}
          >
            <div className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[56%] h-4 rounded-full bg-black/60 blur-md" />
            <div className="anim-splash-breath" style={{ animationDelay: '1.1s' }}>
              <img
                src="/assets/heroes/vayu/angle_0.png"
                alt="Vayu Guardian"
                draggable={false}
                className="h-[26dvh] max-h-[230px] min-h-[156px] w-auto object-contain select-none brightness-95 translate-y-[3.8%]"
                style={{
                  filter:
                    'drop-shadow(0 6px 14px rgba(0,0,0,0.65)) drop-shadow(0 0 8px rgba(251,146,60,0.2))',
                }}
              />
            </div>
          </div>

          {/* Left Inner Flank (z-20, tucked behind Kaze's right shoulder): Arjun Ronin */}
          <div
            className="absolute left-[calc(50%-68px)] sm:left-[calc(50%-84px)] bottom-[18px] z-20 origin-bottom transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              opacity: showInnerFlank ? 1 : 0,
              transform: showInnerFlank
                ? 'translate(-50%, 0px) scale(1)'
                : 'translate(-50%, 26px) scale(0.92)',
              transitionDelay: '120ms',
            }}
          >
            <div className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[58%] h-4 rounded-full bg-black/60 blur-md" />
            <div className="anim-splash-breath" style={{ animationDelay: '0.35s' }}>
              <img
                src="/assets/heroes/arjun/angle_0.png"
                alt="Arjun Ronin"
                draggable={false}
                className="h-[31dvh] max-h-[275px] min-h-[184px] w-auto object-contain select-none translate-y-[3.8%]"
                style={{
                  filter:
                    'drop-shadow(0 6px 14px rgba(0,0,0,0.65)) drop-shadow(0 0 10px rgba(251,191,36,0.24))',
                }}
              />
            </div>
          </div>

          {/* Right Inner Flank (z-20, tucked behind Kaze's left shoulder): Sora Kunoichi */}
          <div
            className="absolute left-[calc(50%+68px)] sm:left-[calc(50%+84px)] bottom-[20px] z-20 origin-bottom transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              opacity: showInnerFlank ? 1 : 0,
              transform: showInnerFlank
                ? 'translate(-50%, 0px) scale(1)'
                : 'translate(-50%, 26px) scale(0.92)',
              transitionDelay: '160ms',
            }}
          >
            <div className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[58%] h-4 rounded-full bg-black/60 blur-md" />
            <div className="anim-splash-breath" style={{ animationDelay: '0.85s' }}>
              <img
                src="/assets/heroes/sora/angle_0.png"
                alt="Sora Kunoichi"
                draggable={false}
                className="h-[31dvh] max-h-[275px] min-h-[184px] w-auto object-contain select-none translate-y-[3.8%]"
                style={{
                  filter:
                    'drop-shadow(0 6px 14px rgba(0,0,0,0.65)) drop-shadow(0 0 10px rgba(147,197,253,0.24))',
                }}
              />
            </div>
          </div>

          {/* Center Foreground Star Hero (z-30, largest): Kaze Ninja */}
          <div
            className="absolute left-1/2 bottom-[2px] z-30 origin-bottom transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              opacity: showCenterHero ? 1 : 0,
              transform: showCenterHero
                ? 'translate(-50%, 0px) scale(1)'
                : 'translate(-50%, 28px) scale(0.92)',
            }}
          >
            {/* Golden sunlit back-rim glow behind Kaze */}
            <div
              className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 w-52 h-52 rounded-full blur-2xl opacity-75"
              style={{
                background:
                  'radial-gradient(circle, rgba(253,224,71,0.48) 0%, rgba(245,158,11,0.16) 55%, transparent 78%)',
              }}
            />
            {/* Grounded stone contact shadow beneath boots */}
            <div className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[58%] h-5 rounded-full bg-black/65 blur-md" />
            <div className="anim-splash-breath">
              <img
                src="/assets/heroes/kaze/angle_0.png"
                alt="Kaze Ninja"
                draggable={false}
                className="relative h-[38dvh] max-h-[340px] min-h-[230px] w-auto object-contain select-none translate-y-[3.8%]"
                style={{
                  filter:
                    'drop-shadow(0 6px 14px rgba(0,0,0,0.68)) drop-shadow(0 0 14px rgba(251,191,36,0.28))',
                }}
              />
            </div>
          </div>

          {/* Glowing 3D Treasure Chest beside Ember Fox on Right Stone Ledge (z-[34]) */}
          <div
            className="absolute left-[calc(50%+124px)] sm:left-[calc(50%+144px)] bottom-[2px] z-[34] origin-bottom transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              opacity: showInnerFlank ? 1 : 0,
              transform: showInnerFlank
                ? 'translate(-50%, 0px) scale(1)'
                : 'translate(-50%, 18px) scale(0.9)',
              transitionDelay: '220ms',
            }}
          >
            <div className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[88%] h-4 rounded-full bg-black/50 blur-md" />
            <img
              src="/art/chest-3d.png"
              alt="Glowing Treasure Chest"
              draggable={false}
              className="relative h-[13.5dvh] max-h-[118px] min-h-[76px] w-auto object-contain select-none"
              style={{
                filter: 'drop-shadow(0 8px 16px rgba(0,0,0,0.62))',
              }}
            />
          </div>

          {/* Foreground Left Full-Body Natural Pet (z-[35]): Monsoon Rabbit */}
          <div
            className="absolute left-[calc(50%-62px)] sm:left-[calc(50%-72px)] bottom-[0px] z-[35] origin-bottom transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              opacity: showPets ? 1 : 0,
              transform: showPets
                ? 'translate(-50%, 0px) scale(1)'
                : 'translate(-50%, 18px) scale(0.9)',
              transitionDelay: '90ms',
            }}
          >
            <div className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[68%] h-3.5 rounded-full bg-black/65 blur-md" />
            <div className="anim-splash-rabbit-hop">
              <img
                src="/assets/pets/rabbit.png"
                alt="Monsoon Rabbit"
                draggable={false}
                className="h-[13dvh] max-h-[115px] min-h-[74px] w-auto object-contain select-none translate-y-[4.4%]"
                style={{ filter: 'drop-shadow(0 6px 14px rgba(0,0,0,0.65))' }}
              />
            </div>
          </div>

          {/* Foreground Right Full-Body Natural Pet (z-[35]): Ember Fox */}
          <div
            className="absolute left-[calc(50%+54px)] sm:left-[calc(50%+64px)] bottom-[0px] z-[35] origin-bottom transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              opacity: showPets ? 1 : 0,
              transform: showPets
                ? 'translate(-50%, 0px) scale(1)'
                : 'translate(-50%, 18px) scale(0.9)',
              transitionDelay: '130ms',
            }}
          >
            <div className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[68%] h-3.5 rounded-full bg-black/65 blur-md" />
            <div className="anim-splash-breath" style={{ animationDelay: '0.5s' }}>
              <img
                src="/assets/pets/fox.png"
                alt="Ember Fox"
                draggable={false}
                className="h-[14dvh] max-h-[122px] min-h-[78px] w-auto object-contain select-none translate-y-[4.4%]"
                style={{ filter: 'drop-shadow(0 6px 14px rgba(0,0,0,0.65))' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Boot Controls & Progress Bar (compact vertical spacing, zero clipping on 667px-932px) */}
      <div className="relative z-40 shrink-0 px-4 pt-2 pb-[max(14px,env(safe-area-inset-bottom))] space-y-1.5 bg-gradient-to-t from-slate-950/95 via-slate-950/85 to-transparent">
        <div className="cta-aura-wrap">
          <button
            type="button"
            onClick={handleStart}
            disabled={!isComplete}
            className={`btn-gold-glow w-full py-2.5 sm:py-3 rounded-2xl text-lg sm:text-xl tracking-wider ${
              !isComplete ? 'animate-pulse' : ''
            }`}
          >
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 fill-current">
              <polygon points="13,2 3,8 13,14" />
            </svg>
            <span>{isComplete ? 'START ADVENTURE' : 'PREPARING COURTYARD'}</span>
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 fill-current">
              <polygon points="3,2 13,8 3,14" />
            </svg>
          </button>
        </div>

        <p className="text-center font-display font-extrabold text-[10px] tracking-[0.26em] text-amber-200/95 uppercase leading-none pt-0.5">
          PLAY &bull; SYNC &bull; COLLECT
        </p>

        {/* Rounded Emerald Progress Bar */}
        <div className="space-y-0.5">
          <div className="relative h-5 w-full rounded-full bg-slate-950/90 border border-amber-300/40 p-0.5 shadow-inner overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300 ease-out relative overflow-hidden"
              style={{
                width: `${percent}%`,
                background: 'linear-gradient(90deg, #16A34A 0%, #22C55E 55%, #84CC16 100%)',
                boxShadow: '0 0 14px rgba(132, 204, 22, 0.75)',
              }}
            >
              <div className="absolute inset-x-1 top-0.5 h-1 rounded-full bg-white/38" />
            </div>
            <span className="absolute inset-0 flex items-center justify-center font-sans font-extrabold text-[11px] text-white tabular-nums drop-shadow">
              {percent}%
            </span>
          </div>
          <p className="text-center text-[10px] font-semibold text-emerald-200/95 leading-tight">
            {stageLabel}
          </p>
        </div>

        <p className="text-center text-[11px] leading-tight text-amber-100/90 font-medium px-2 min-h-[24px] flex items-center justify-center">
          {TIPS[tipIndex]}
        </p>
        <p className="text-center text-[9.5px] font-semibold tracking-[0.18em] text-[#DAB36C]/80 uppercase">
          Built by Nihal Pawar
        </p>
      </div>
    </div>
  );
};
