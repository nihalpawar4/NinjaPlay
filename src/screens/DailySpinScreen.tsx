import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BoxRewardResult, BoxTier, PlayerProgress } from '../types/game';
import {
  LUCKY_SPIN_TARGET,
  RESPIN_COST_GEMS,
  SPIN_WEDGES,
  SpinWedge,
  formatCountdown,
  getSpinCooldownRemainingMs,
  pickWeightedSpinWedge,
  rollSurpriseBox,
} from '../engine/rewardsEngine';
import { BackRoundButton, GemsPill } from '../components/HudChrome';
import { GemIcon, NinjaPlayLogo } from '../assets/svg/BrandAndIcons';
import { RealisticLootBoxModel } from '../components/RoyalBoxArt';
import { FramelessUnboxingStage } from '../components/FramelessUnboxingStage';
import { useGameContext } from '../context/GameContext';
import { useParticleBurst } from '../components/ParticleBurst';
import { sfx } from '../utils/sfx';

type SpinPhase = 'idle' | 'pullback' | 'spinning' | 'won';

interface WedgeVisualStyle {
  gradStart: string;
  gradMid: string;
  gradEnd: string;
  glow: string;
  kind: 'box' | 'gem';
}

// 8 jewel-toned wedges clockwise from 12 o'clock matching prestige wheel weights
const WEDGE_STYLES: WedgeVisualStyle[] = [
  { gradStart: '#047857', gradMid: '#064E3B', gradEnd: '#022C22', glow: '#4ADE80', kind: 'box' }, // 0: JADE BOX (1.5%)
  { gradStart: '#2563EB', gradMid: '#1E3A8A', gradEnd: '#091538', glow: '#60A5FA', kind: 'gem' }, // 1: +10
  { gradStart: '#D97706', gradMid: '#92400E', gradEnd: '#451A03', glow: '#FBBF24', kind: 'gem' }, // 2: +15
  { gradStart: '#059669', gradMid: '#065F46', gradEnd: '#022C22', glow: '#34D399', kind: 'gem' }, // 3: +25
  { gradStart: '#1D4ED8', gradMid: '#1E3A8A', gradEnd: '#0B163A', glow: '#38BDF8', kind: 'gem' }, // 4: +40
  { gradStart: '#B45309', gradMid: '#78350F', gradEnd: '#3F1803', glow: '#FACC15', kind: 'gem' }, // 5: +65
  { gradStart: '#7E22CE', gradMid: '#581C87', gradEnd: '#260644', glow: '#E879F9', kind: 'gem' }, // 6: +120 Jackpot
  { gradStart: '#475569', gradMid: '#334155', gradEnd: '#0F172A', glow: '#CBD5E1', kind: 'box' }, // 7: PAPER BOX (4.5%)
];

const LIGHT_MOTES = [
  { left: '14%', top: '24%', size: 4, opacity: 0.7 },
  { left: '84%', top: '28%', size: 3, opacity: 0.65 },
  { left: '22%', top: '52%', size: 3, opacity: 0.5 },
  { left: '88%', top: '62%', size: 4, opacity: 0.7 },
  { left: '12%', top: '76%', size: 3, opacity: 0.55 },
  { left: '78%', top: '44%', size: 2.5, opacity: 0.6 },
];

export const DailySpinScreen: React.FC<{
  progress: PlayerProgress;
  onClose: () => void;
  onOpenShop: () => void;
  onRecordFreeSpinStart: () => void;
  onCommitSpinOutcome: (wedge: SpinWedge, txId?: string) => { luckyTriggered: boolean };
  onCommitBoxReward: (result: BoxRewardResult, txId?: string) => void;
  onNotify: (msg: string) => void;
}> = ({
  progress,
  onClose,
  onOpenShop,
  onRecordFreeSpinStart,
  onCommitSpinOutcome,
  onCommitBoxReward,
  onNotify,
}) => {
  const { spendGems, triggerGemFlight, reservePendingGems } = useGameContext();
  const { burst } = useParticleBurst();

  const progressRef = useRef(progress);
  progressRef.current = progress;

  const [spinPhase, setSpinPhase] = useState<SpinPhase>('idle');
  const [cooldownMs, setCooldownMs] = useState(() => getSpinCooldownRemainingMs(progress));
  const [winningIndex, setWinningIndex] = useState<number | null>(null);
  const [ledTick, setLedTick] = useState(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [luckyOverride, setLuckyOverride] = useState<number | null>(null);
  const [openingBox, setOpeningBox] = useState<{
    tier: BoxTier;
    result: BoxRewardResult;
    autoOpen?: boolean;
    isLuckyBonus?: boolean;
  } | null>(null);
  const [queuedLuckyBonus, setQueuedLuckyBonus] = useState(false);

  const wheelWrapRef = useRef<HTMLDivElement | null>(null);
  const wheelDiscRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<HTMLDivElement | null>(null);
  const angleRef = useRef<number>(0);
  const spinPhaseRef = useRef<SpinPhase>('idle');
  const rafRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);
  const spinSeqRef = useRef<number>(0);
  const activeSpinKeyRef = useRef<string>('spin_0');

  // Pointer drag / flick-to-spin state
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    lastAngleDeg: number;
    cumulativeDelta: number;
    angularVelDegPerMs: number;
    lastTime: number;
    startWheelAngle: number;
  }>({
    active: false,
    pointerId: -1,
    lastAngleDeg: 0,
    cumulativeDelta: 0,
    angularVelDegPerMs: 0,
    lastTime: 0,
    startWheelAngle: 0,
  });

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    setCooldownMs(getSpinCooldownRemainingMs(progress));
    const timer = window.setInterval(() => {
      setCooldownMs(getSpinCooldownRemainingMs(progressRef.current));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [progress]);

  // Idle / Win LED bezel timer (3-mode light show)
  useEffect(() => {
    if (spinPhase === 'pullback' || spinPhase === 'spinning') return;
    const ms = spinPhase === 'won' ? 140 : 280;
    const id = window.setInterval(() => {
      setLedTick((t) => (t + 1) % 32);
    }, ms);
    return () => window.clearInterval(id);
  }, [spinPhase]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const applyWheelTransform = useCallback((deg: number) => {
    angleRef.current = deg;
    if (wheelDiscRef.current) {
      wheelDiscRef.current.style.transform = `rotate(${deg.toFixed(3)}deg)`;
    }
  }, []);

  const applyPointerTransform = useCallback((deg: number) => {
    if (pointerRef.current) {
      pointerRef.current.style.transform = `translateX(-50%) rotate(${deg.toFixed(2)}deg)`;
    }
  }, []);

  const launchBonusPaperBox = useCallback(() => {
    const latest = progressRef.current;
    const bonusResult = rollSurpriseBox(
      'paper',
      latest.unlockedAvatars,
      latest.unlockedThemes,
      latest.unlockedHeroes,
      latest.unlockedPets
    );
    onCommitBoxReward(bonusResult, `spin_lucky_box_${activeSpinKeyRef.current}`);
    setOpeningBox({ tier: 'paper', result: bonusResult, autoOpen: false, isLuckyBonus: true });
  }, [onCommitBoxReward]);

  const getTopWedgeCoords = useCallback(() => {
    const rect = wheelWrapRef.current?.getBoundingClientRect();
    if (!rect) {
      return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.34 };
    }
    return {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.2,
    };
  }, []);

  const handleSettle = useCallback(
    (wedge: SpinWedge, index: number) => {
      spinPhaseRef.current = 'won';
      setSpinPhase('won');
      setWinningIndex(index);
      sfx.win();

      const origin = getTopWedgeCoords();
      burst(origin.x, origin.y, 'gold', 38);

      // Reserve gems visually right before committing so FlyingGems counts wallet up smoothly on impact
      if (!wedge.bonusBox && wedge.gems > 0) {
        reservePendingGems(wedge.gems);
      }

      const { luckyTriggered } = onCommitSpinOutcome(wedge, `spin_win_${activeSpinKeyRef.current}`);

      if (luckyTriggered) {
        setLuckyOverride(LUCKY_SPIN_TARGET);
      }

      if (wedge.bonusBox) {
        const tier = wedge.bonusBox;
        setStatusNote(`JACKPOT! Launching ${wedge.label.toUpperCase()}...`);
        if (luckyTriggered) {
          setQueuedLuckyBonus(true);
        }
        scheduleTimeout(() => {
          const latest = progressRef.current;
          const boxResult = rollSurpriseBox(
            tier,
            latest.unlockedAvatars,
            latest.unlockedThemes,
            latest.unlockedHeroes,
            latest.unlockedPets
          );
          onCommitBoxReward(boxResult, `spin_box_${activeSpinKeyRef.current}`);
          setOpeningBox({ tier, result: boxResult, autoOpen: true });
          spinPhaseRef.current = 'idle';
          setSpinPhase('idle');
        }, 650);
      } else if (wedge.gems > 0) {
        setStatusNote(`+${wedge.gems} GEMS WON!`);
        triggerGemFlight(origin.x, origin.y, wedge.gems, {
          alreadyReserved: true,
          variant: wedge.gems >= 65 ? 'gold' : 'emerald',
        });

        if (luckyTriggered) {
          scheduleTimeout(() => {
            setStatusNote(`LUCKY BONUS ${LUCKY_SPIN_TARGET}/${LUCKY_SPIN_TARGET}! Opening Paper Box...`);
            launchBonusPaperBox();
            spinPhaseRef.current = 'idle';
            setSpinPhase('idle');
          }, 1150);
        } else {
          scheduleTimeout(() => {
            spinPhaseRef.current = 'idle';
            setSpinPhase('idle');
          }, 1350);
        }
      } else {
        spinPhaseRef.current = 'idle';
        setSpinPhase('idle');
      }
    },
    [
      burst,
      getTopWedgeCoords,
      launchBonusPaperBox,
      onCommitBoxReward,
      onCommitSpinOutcome,
      reservePendingGems,
      scheduleTimeout,
      triggerGemFlight,
    ]
  );

  const startSpin = useCallback(
    (boostExtraRotations = 0) => {
      if (spinPhaseRef.current !== 'idle' || openingBox) return;

      spinSeqRef.current += 1;
      const spinKey = `${Date.now()}_${spinSeqRef.current}`;
      activeSpinKeyRef.current = spinKey;

      const useFree = getSpinCooldownRemainingMs(progressRef.current) === 0;
      if (!useFree) {
        const paid = spendGems(
          RESPIN_COST_GEMS,
          `Need ${RESPIN_COST_GEMS} Gems to spin again`,
          `spin_cost_${spinKey}`
        );
        if (!paid) {
          setStatusNote(`Not enough Gems (${RESPIN_COST_GEMS} needed)`);
          onNotify(`Not enough Gems — need ${RESPIN_COST_GEMS} Gems`);
          // Snap back gently if wheel was dragged slightly
          applyWheelTransform(angleRef.current);
          return;
        }
      } else {
        // Persist timestamp immediately before pullback so reload cannot exploit infinite free spins
        onRecordFreeSpinStart();
      }

      setWinningIndex(null);
      setStatusNote(null);

      const { wedge, index } = pickWeightedSpinWedge();
      // Wedge `i` sits at center `i * 45deg`; keep random landing offset safely within [-8.5, +8.5]deg
      const safeMicroOffset = (Math.random() - 0.5) * 17;
      const targetMod = (((360 - index * 45 + safeMicroOffset) % 360) + 360) % 360;

      const startAngle = angleRef.current;
      const pullAngle = startAngle - 14;
      const pullMod = ((pullAngle % 360) + 360) % 360;
      const deltaMod = (targetMod - pullMod + 360) % 360;

      const rotations = 5 + Math.floor(Math.random() * 3) + (boostExtraRotations > 0 ? 1 : 0);
      const totalForwardTravel = rotations * 360 + deltaMod;
      const finalAngle = pullAngle + totalForwardTravel;

      spinPhaseRef.current = 'pullback';
      setSpinPhase('pullback');

      const pullbackMs = 180;
      const spinMs = 4600;
      const startTime = performance.now();
      let prevFrameTime = startTime;
      let lastPegStep = Math.floor((pullAngle + 11.25) / 22.5);
      let flapperAngle = 0;
      let flapperVel = 0;

      const step = (now: number) => {
        const dt = Math.min(0.032, Math.max(0.001, (now - prevFrameTime) / 1000));
        prevFrameTime = now;
        const elapsed = now - startTime;

        if (elapsed < pullbackMs) {
          const pt = elapsed / pullbackMs;
          // Smooth anticipation pullback (-14deg)
          const easedPull = Math.sin((pt * Math.PI) / 2);
          const cur = startAngle - 14 * easedPull;
          applyWheelTransform(cur);
          // Pointer tilts gently forward as wheel winds counter-clockwise
          applyPointerTransform(Math.min(7, easedPull * 6.5));
          lastPegStep = Math.floor((cur + 11.25) / 22.5);
          rafRef.current = window.requestAnimationFrame(step);
          return;
        }

        if (spinPhaseRef.current !== 'spinning') {
          spinPhaseRef.current = 'spinning';
          setSpinPhase('spinning');
        }

        const forwardElapsed = elapsed - pullbackMs;
        const t = Math.min(1, forwardElapsed / spinMs);
        // Smooth easeOutQuint deceleration curve
        const eased = 1 - Math.pow(1 - t, 5);
        const speedNorm = Math.pow(1 - t, 4);
        const cur = pullAngle + totalForwardTravel * eased;
        applyWheelTransform(cur);

        // 16-peg crossing trigger at 11.25deg offsets around outer bezel
        const pegStep = Math.floor((cur + 11.25) / 22.5);
        if (pegStep > lastPegStep) {
          lastPegStep = pegStep;
          setLedTick(((pegStep % 16) + 16) % 16);
          sfx.playSpinTick(speedNorm);
          // Impulse kick counter-clockwise: -28deg peak tapering to -12deg near stop
          const targetKick = -12 - speedNorm * 16;
          flapperAngle = Math.min(flapperAngle, targetKick);
          flapperVel = Math.min(flapperVel, -180 - speedNorm * 280);
        }

        // Real damped spring solver on top flapper
        const springAccel = -310 * flapperAngle - 22 * flapperVel;
        flapperVel += springAccel * dt;
        flapperAngle = Math.max(-32, Math.min(8, flapperAngle + flapperVel * dt));
        applyPointerTransform(flapperAngle);

        if (t < 1) {
          rafRef.current = window.requestAnimationFrame(step);
        } else {
          applyWheelTransform(finalAngle);
          applyPointerTransform(0);
          rafRef.current = null;
          handleSettle(wedge, index);
        }
      };

      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = window.requestAnimationFrame(step);
    },
    [
      applyPointerTransform,
      applyWheelTransform,
      handleSettle,
      onNotify,
      onRecordFreeSpinStart,
      openingBox,
      spendGems,
    ]
  );

  // Interactive clockwise flick/drag-to-spin around wheel center
  const getPointerPolarAngle = (clientX: number, clientY: number): number => {
    const rect = wheelWrapRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (spinPhaseRef.current !== 'idle' || openingBox) return;
    if ((e.target as HTMLElement)?.closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastAngleDeg: getPointerPolarAngle(e.clientX, e.clientY),
      cumulativeDelta: 0,
      angularVelDegPerMs: 0,
      lastTime: performance.now(),
      startWheelAngle: angleRef.current,
    };
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || spinPhaseRef.current !== 'idle') return;
    const curPolar = getPointerPolarAngle(e.clientX, e.clientY);
    let diff = curPolar - dragRef.current.lastAngleDeg;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;

    const now = performance.now();
    const dt = Math.max(4, now - dragRef.current.lastTime);
    dragRef.current.angularVelDegPerMs = diff / dt;
    dragRef.current.lastAngleDeg = curPolar;
    dragRef.current.lastTime = now;
    dragRef.current.cumulativeDelta += diff;

    // Gentle tactile preview tracking before launch threshold
    if (Math.abs(dragRef.current.cumulativeDelta) > 2) {
      applyWheelTransform(angleRef.current + diff * 0.72);
    }
  };

  const handleWheelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const totalCw = dragRef.current.cumulativeDelta;
    const vel = dragRef.current.angularVelDegPerMs;

    // Clockwise swipe or fast flick launches wheel physics immediately
    if (totalCw > 12 || vel > 0.16) {
      startSpin(vel > 0.45 ? 1 : 0);
    }
  };

  const handleUnboxingClose = () => {
    const justFinishedLuckyBonus = openingBox?.isLuckyBonus;
    setOpeningBox(null);

    if (justFinishedLuckyBonus) {
      setLuckyOverride(null);
      return;
    }

    if (queuedLuckyBonus) {
      setQueuedLuckyBonus(false);
      setStatusNote(`LUCKY BONUS ${LUCKY_SPIN_TARGET}/${LUCKY_SPIN_TARGET}! Opening Paper Box...`);
      scheduleTimeout(() => {
        launchBonusPaperBox();
      }, 220);
    } else {
      setLuckyOverride(null);
    }
  };

  const freeSpinReady = cooldownMs === 0;
  const luckyDisplay =
    luckyOverride !== null ? luckyOverride : Math.min(LUCKY_SPIN_TARGET, progress.luckySpinCount ?? 0);
  const isBusy = spinPhase !== 'idle';

  return (
    <div className="fixed inset-0 z-[75] max-w-[430px] w-full mx-auto flex flex-col justify-between overflow-hidden pt-[max(14px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] px-3.5 select-none">
      {/* Twilight Temple Scenic Backdrop + Radial Spotlight Vignette */}
      <img
        src="/art/theme-twilight-lanterns.jpg"
        alt=""
        className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-105 brightness-75"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(251, 191, 36, 0.16) 0%, rgba(10, 15, 28, 0.72) 55%, rgba(5, 8, 16, 0.94) 100%)',
        }}
      />

      {/* Ambient Floating Golden Temple Dust Motes */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {LIGHT_MOTES.map((m, i) => (
          <span
            key={i}
            style={{
              left: m.left,
              top: m.top,
              width: `${m.size}px`,
              height: `${m.size}px`,
              opacity: m.opacity,
              animationDelay: `${i * 0.55}s`,
            }}
            className="absolute rounded-full bg-amber-200 anim-splash-dust"
          />
        ))}
      </div>

      {/* 1. TOP HUD BAR */}
      <div className="relative z-20 shrink-0 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BackRoundButton
            onClick={() => {
              if (spinPhase === 'pullback' || spinPhase === 'spinning') return;
              onClose();
            }}
          />
          <NinjaPlayLogo className="w-9 h-9 shrink-0 rounded-xl shadow-lg" />
          <h1 className="font-display font-black text-[26px] leading-none tracking-wider text-embossed-gold truncate">
            DAILY SPIN
          </h1>
        </div>

        <GemsPill gems={progress.gems} onAddClick={onOpenShop} />
      </div>

      {/* 2. STATUS PILL */}
      <div className="relative z-20 shrink-0 flex flex-wrap items-center justify-center gap-1.5 mt-1">
        <div className="hud-panel rounded-full px-3.5 py-1 flex items-center gap-2 border border-amber-300/30">
          {freeSpinReady ? (
            <>
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
              </span>
              <span className="font-display font-black text-xs tracking-widest text-white">
                1 FREE SPIN READY
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex rounded-full h-2 w-2 bg-amber-400" />
              <span className="font-display font-extrabold text-xs tracking-wider text-amber-200 tabular-nums">
                NEXT FREE SPIN &bull; {formatCountdown(cooldownMs)}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Status Reward Banner */}
      {statusNote && (
        <div className="relative z-20 shrink-0 flex justify-center -mb-1 mt-0.5">
          <span className="px-3.5 py-0.5 rounded-full bg-amber-500/25 border border-amber-300/70 text-[11px] font-black tracking-wide text-amber-100 shadow-lg">
            {statusNote}
          </span>
        </div>
      )}

      {/* 3. CENTERPIECE FULL-SIZE 60 FPS WHEEL */}
      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center py-1">
        {/* Ambient Rotating Radial Temple Rays behind wheel */}
        <div
          className="pointer-events-none absolute w-[min(98vw,410px)] h-[min(98vw,410px)] rounded-full opacity-45"
          style={{
            background:
              'radial-gradient(circle, rgba(251,191,36,0.28) 0%, rgba(245,158,11,0.08) 48%, transparent 72%)',
          }}
        />
        <div className="pointer-events-none absolute w-[min(92vw,390px)] h-[min(92vw,390px)] opacity-30 anim-rays-spin">
          <svg viewBox="0 0 120 120" className="w-full h-full">
            {Array.from({ length: 12 }).map((_, i) => (
              <polygon
                key={i}
                points="60,60 54,0 66,0"
                fill="#FDE68A"
                fillOpacity="0.22"
                transform={`rotate(${i * 30} 60 60)`}
              />
            ))}
          </svg>
        </div>

        {/* Interactive Wheel Frame Container */}
        <div
          ref={wheelWrapRef}
          onPointerDown={handleWheelPointerDown}
          onPointerMove={handleWheelPointerMove}
          onPointerUp={handleWheelPointerUp}
          onPointerCancel={handleWheelPointerUp}
          style={{
            width: 'clamp(246px, min(86vw, 45dvh), 356px)',
            height: 'clamp(246px, min(86vw, 45dvh), 356px)',
          }}
          className="relative shrink-0 touch-none cursor-grab active:cursor-grabbing"
        >
          {/* Golden Winning Spotlight Cone at 12 o'clock */}
          {spinPhase === 'won' && winningIndex !== null && (
            <div
              className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 w-[48%] h-[52%] z-20 transition-opacity duration-300"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 8%, rgba(254,240,138,0.62) 0%, rgba(251,191,36,0.18) 55%, transparent 78%)',
                clipPath: 'polygon(50% 0%, 6% 100%, 94% 100%)',
              }}
            />
          )}

          {/* Sculptural Gold & Ruby Jeweled Top Pointer Flapper (Spring Physics) */}
          <div
            ref={pointerRef}
            style={{
              transform: 'translateX(-50%) rotate(0deg)',
              transformOrigin: '50% 22%',
            }}
            className="pointer-events-none absolute -top-3.5 left-1/2 z-40 w-12 h-14"
          >
            <svg
              viewBox="0 0 48 56"
              className="w-full h-full drop-shadow-[0_6px_10px_rgba(0,0,0,0.75)]"
            >
              <defs>
                <linearGradient id="spinFlapperGold" x1="8" y1="2" x2="40" y2="52" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFBEB" />
                  <stop offset="28%" stopColor="#FDE047" />
                  <stop offset="68%" stopColor="#D97706" />
                  <stop offset="100%" stopColor="#78350F" />
                </linearGradient>
                <linearGradient id="spinFlapperRuby" x1="18" y1="10" x2="30" y2="36" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FDA4AF" />
                  <stop offset="40%" stopColor="#E11D48" />
                  <stop offset="100%" stopColor="#881337" />
                </linearGradient>
              </defs>
              {/* Ornate outer arrow shield */}
              <path
                d="M12 10 C12 4.5 17 2 24 2 C31 2 36 4.5 36 10 L36 22 L43 22 L24 53 L5 22 L12 22 Z"
                fill="url(#spinFlapperGold)"
                stroke="#451A03"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path
                d="M15 11 L15 24 L10.5 24 L24 47 L37.5 24 L33 24 L33 11 C33 7.2 29 5.5 24 5.5 C19 5.5 15 7.2 15 11 Z"
                fill="none"
                stroke="#FEF9C3"
                strokeOpacity="0.65"
                strokeWidth="1.2"
              />
              {/* Dual Crimson Ruby Inlay Gems */}
              <polygon
                points="24,8 29,14 24,20 19,14"
                fill="url(#spinFlapperRuby)"
                stroke="#FFF1F2"
                strokeWidth="1"
              />
              <polygon
                points="24,23 28.5,29 24,36 19.5,29"
                fill="url(#spinFlapperRuby)"
                stroke="#FFF1F2"
                strokeWidth="1"
              />
            </svg>
          </div>

          {/* Brushed Antique-Gold Outer Bezel Frame */}
          <div
            className="w-full h-full rounded-full p-[7%] relative shadow-[0_18px_46px_rgba(0,0,0,0.85),0_0_32px_rgba(245,158,11,0.38)]"
            style={{
              background:
                'conic-gradient(from 30deg, #FDE68A, #B45309, #FEF08A, #78350F, #F59E0B, #FEF9C3, #92400E, #FDE68A)',
              border: '2px solid rgba(255, 248, 200, 0.72)',
            }}
          >
            {/* Inner Gold Rim Chamfer */}
            <div className="pointer-events-none absolute inset-[2.2%] rounded-full border border-[#451A03]/70" />

            {/* 16 Warm Pearl Amber LED Bulbs (positioned at 11.25 + k * 22.5deg flanking top flapper) */}
            {Array.from({ length: 16 }).map((_, idx) => {
              const deg = idx * 22.5 + 11.25;
              const rad = (deg * Math.PI) / 180;
              const left = 50 + 46.6 * Math.sin(rad);
              const top = 50 - 46.6 * Math.cos(rad);

              let lit = false;
              let soft = false;
              if (spinPhase === 'won') {
                lit = ledTick % 2 === 0 ? idx % 2 === 0 : idx % 2 === 1;
              } else if (spinPhase === 'spinning' || spinPhase === 'pullback') {
                const head = ledTick % 16;
                const dist = (head - idx + 16) % 16;
                lit = dist <= 2;
                soft = dist === 3 || dist === 4;
              } else {
                const waveHead = ledTick % 16;
                lit = idx === waveHead || idx === (waveHead + 8) % 16;
                soft =
                  idx === (waveHead + 1) % 16 ||
                  idx === (waveHead + 9) % 16;
              }

              return (
                <span
                  key={idx}
                  style={{ left: `${left}%`, top: `${top}%` }}
                  className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-[9px] h-[9px] sm:w-[10.5px] sm:h-[10.5px] rounded-full z-30 transition-all duration-150 ${
                    lit
                      ? 'bg-gradient-to-b from-[#FFFBEB] via-[#FDE047] to-[#F59E0B] scale-115 border border-white'
                      : soft
                      ? 'bg-amber-300/85 border border-amber-100/70'
                      : 'bg-amber-950/90 border border-amber-300/45 shadow-inner'
                  }`}
                />
              );
            })}

            {/* Rotating Wheel Disc (60 FPS transform via wheelDiscRef) */}
            <div className="w-full h-full rounded-full overflow-hidden border-[3px] border-[#451A03] shadow-[inset_0_0_24px_rgba(0,0,0,0.85)] bg-slate-950 relative">
              <div
                ref={wheelDiscRef}
                style={{ transform: 'rotate(0deg)' }}
                className="w-full h-full relative will-change-transform"
              >
                {/* SVG Jewel Wedges + Filigree Flourishes + Gold Divider Spokes */}
                <svg viewBox="0 0 360 360" className="w-full h-full block">
                  <defs>
                    {SPIN_WEDGES.map((w, i) => {
                      const st = WEDGE_STYLES[i];
                      return (
                        <radialGradient
                          key={`wg-${w.id}`}
                          id={`ds-wg-${i}`}
                          cx="50%"
                          cy="50%"
                          r="52%"
                        >
                          <stop offset="22%" stopColor={st.gradEnd} />
                          <stop offset="68%" stopColor={st.gradMid} />
                          <stop offset="100%" stopColor={st.gradStart} />
                        </radialGradient>
                      );
                    })}
                  </defs>

                  {SPIN_WEDGES.map((w, i) => {
                    // Center wedge i at angle (i * 45) deg from 12 o'clock (-90 in SVG)
                    const centerSvgDeg = i * 45 - 90;
                    const startDeg = centerSvgDeg - 22.5;
                    const endDeg = centerSvgDeg + 22.5;
                    const rad1 = (startDeg * Math.PI) / 180;
                    const rad2 = (endDeg * Math.PI) / 180;
                    const R = 179;
                    const x1 = 180 + R * Math.cos(rad1);
                    const y1 = 180 + R * Math.sin(rad1);
                    const x2 = 180 + R * Math.cos(rad2);
                    const y2 = 180 + R * Math.sin(rad2);

                    const isWinner = spinPhase === 'won' && winningIndex === i;

                    return (
                      <g key={w.id} transform={`rotate(0 180 180)`}>
                        <path
                          d={`M180,180 L${x1.toFixed(2)},${y1.toFixed(2)} A${R},${R} 0 0,1 ${x2.toFixed(2)},${y2.toFixed(2)} Z`}
                          fill={`url(#ds-wg-${i})`}
                          stroke="#FDE047"
                          strokeWidth={isWinner ? '3' : '2'}
                        />
                        {isWinner && (
                          <path
                            d={`M180,180 L${x1.toFixed(2)},${y1.toFixed(2)} A${R},${R} 0 0,1 ${x2.toFixed(2)},${y2.toFixed(2)} Z`}
                            fill="#FEF08A"
                            fillOpacity="0.22"
                          />
                        )}
                        {/* Gold filigree ornamental rim flourishes inside each wedge */}
                        <g transform={`rotate(${i * 45} 180 180)`} opacity="0.58">
                          <path
                            d="M126,34 Q142,24 156,36 M234,34 Q218,24 204,36"
                            fill="none"
                            stroke="#FDE68A"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                          />
                          <circle cx="180" cy="18" r="2.2" fill="#FEF08A" />
                        </g>
                      </g>
                    );
                  })}

                  {/* Outer recessed inner gold ring inside wheel face */}
                  <circle
                    cx="180"
                    cy="180"
                    r="174"
                    fill="none"
                    stroke="#FBBF24"
                    strokeOpacity="0.65"
                    strokeWidth="2.5"
                  />
                </svg>

                {/* Crisp Hardware-Accelerated 3D Chests & Faceted Gems Inside Each Wedge */}
                {SPIN_WEDGES.map((w, i) => {
                  const isWinner = spinPhase === 'won' && winningIndex === i;
                  return (
                    <div
                      key={`item-${w.id}`}
                      style={{ transform: `rotate(${i * 45}deg)` }}
                      className="pointer-events-none absolute inset-0"
                    >
                      <div
                        className={`absolute top-[6%] left-1/2 -translate-x-1/2 flex flex-col items-center justify-start w-[26%] transition-transform duration-300 ${
                          isWinner ? 'scale-[1.18]' : 'scale-100'
                        }`}
                      >
                        {w.bonusBox ? (
                          <>
                            <RealisticLootBoxModel
                              tier={w.bonusBox}
                              className="w-10 h-10 sm:w-11 sm:h-11 drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)]"
                            />
                            <span className="mt-0.5 font-display font-black text-[10px] sm:text-[11px] leading-none tracking-wider text-amber-100 text-center drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)] whitespace-nowrap">
                              {w.shortLabel}
                            </span>
                          </>
                        ) : (
                          <>
                            <GemIcon
                              variant={w.gems >= 65 ? 'gold' : 'emerald'}
                              className="w-8 h-8 sm:w-9 sm:h-9 drop-shadow-[0_4px_8px_rgba(0,0,0,0.7)]"
                            />
                            <span
                              className={`mt-1 font-display font-black text-sm sm:text-base leading-none tracking-wide tabular-nums drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)] ${
                                w.gems >= 120 ? 'text-amber-300' : 'text-white'
                              }`}
                            >
                              {w.shortLabel}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Center Medallion Hub (Tappable Spin Trigger) */}
              <button
                type="button"
                disabled={isBusy}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  startSpin(0);
                }}
                aria-label="Spin wheel"
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-[23%] h-[23%] rounded-full p-[4px] bg-gradient-to-b from-[#FFFBEB] via-[#F59E0B] to-[#78350F] shadow-[0_6px_18px_rgba(0,0,0,0.85),0_0_16px_rgba(250,204,21,0.45)] active:scale-95 transition-transform focus:outline-none"
              >
                <div className="w-full h-full rounded-full bg-gradient-to-b from-slate-800 via-slate-950 to-black border border-amber-300/70 flex items-center justify-center">
                  <svg viewBox="0 0 36 36" className="w-[62%] h-[62%]" fill="none">
                    <path
                      d="M9 17 A9 9 0 0 1 25.5 11.5"
                      stroke="#FDE047"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <polygon points="27,7.5 28.5,14.5 21.5,12.5" fill="#FEF08A" />
                    <path
                      d="M27 19 A9 9 0 0 1 10.5 24.5"
                      stroke="#F59E0B"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <polygon points="9,28.5 7.5,21.5 14.5,23.5" fill="#FBBF24" />
                  </svg>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. LUCKY BONUS MILESTONE PROGRESS BAR + PAPER CHEST */}
      <div className="relative z-20 shrink-0 w-full max-w-[330px] mx-auto pt-1 pb-1">
        <div className="text-center mb-1">
          <span
            className={`font-display font-black text-xs sm:text-sm tracking-[0.14em] uppercase drop-shadow ${
              luckyDisplay >= LUCKY_SPIN_TARGET ? 'text-amber-300' : 'text-amber-100'
            }`}
          >
            LUCKY BONUS {luckyDisplay} / {LUCKY_SPIN_TARGET}
          </span>
        </div>

        <div className="relative flex items-center">
          <div
            className={`hud-panel w-full h-5 rounded-full p-1 pr-9 border transition-all duration-300 ${
              luckyDisplay >= LUCKY_SPIN_TARGET
                ? 'border-amber-200 shadow-lg'
                : 'border-amber-300/45'
            }`}
          >
            <div
              className="h-full rounded-full transition-all duration-500 ease-out"
              style={{
                width: `${Math.min(100, (luckyDisplay / LUCKY_SPIN_TARGET) * 100)}%`,
                background: 'linear-gradient(90deg, #F59E0B 0%, #FACC15 55%, #FEF08A 100%)',
              }}
            />
          </div>

          <div className="pointer-events-none absolute -right-1 top-1/2 -translate-y-1/2">
            <div className="pointer-events-none absolute -inset-1.5 rounded-full bg-slate-300/30 blur-md" />
            <RealisticLootBoxModel
              tier="paper"
              className="relative w-11 h-11 sm:w-12 sm:h-12 drop-shadow-[0_6px_10px_rgba(0,0,0,0.75)]"
            />
          </div>
        </div>
      </div>

      {/* 5. BOTTOM CTA DOCK & GOLDEN ORNAMENTAL DIVIDER */}
      <div className="relative z-20 shrink-0 w-full max-w-[320px] mx-auto pt-1 space-y-1.5">
        {/* Fine Gold Diamond Divider Matching Reference */}
        <div className="flex items-center justify-center gap-2 opacity-85">
          <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-amber-300/80" />
          <svg viewBox="0 0 28 12" className="w-7 h-3">
            <polygon points="14,1 20,6 14,11 8,6" fill="#FDE047" />
            <circle cx="3" cy="6" r="1.4" fill="#FBBF24" />
            <circle cx="25" cy="6" r="1.4" fill="#FBBF24" />
          </svg>
          <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-amber-300/80" />
        </div>

        <div className="cta-aura-wrap">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => startSpin(0)}
            className="btn-gold-glow w-full py-3 rounded-2xl text-[26px] sm:text-[28px] leading-none tracking-wider"
          >
            {isBusy
              ? 'SPINNING...'
              : freeSpinReady
              ? 'SPIN FREE'
              : `SPIN • ${RESPIN_COST_GEMS} GEMS`}
          </button>
        </div>

        <p className="text-center text-[11px] font-extrabold tracking-wide text-amber-200/90 drop-shadow">
          {freeSpinReady
            ? `Extra Spin • ${RESPIN_COST_GEMS} Gems`
            : `Next Free Spin Ready Tomorrow • ${formatCountdown(cooldownMs)}`}
        </p>
      </div>

      {/* FRAMELESS PROPELLING UNBOXING STAGE (z-[85] via #ninja-overlay-root) */}
      {openingBox && (
        <FramelessUnboxingStage
          tier={openingBox.tier}
          result={openingBox.result}
          progress={progress}
          autoOpen={openingBox.autoOpen}
          onClose={handleUnboxingClose}
        />
      )}
    </div>
  );
};
