import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { PlayerProgress } from '../types/game';
import { NinjaPlayLogo } from '../assets/svg/NinjaPlayLogo';
import { CrownIcon, GemIcon, ShieldStarIcon } from '../assets/svg/Icons';
import {
  PLAY_PASS_PLANS,
  UPCOMING_PASS_PERKS,
  UpcomingPassPerk,
  formatPlayPassCountdown,
  getPlayPassRemainingMs,
  isPlayPassActive,
  isWelcomeTrialActive,
} from '../services/playPassService';
import { sfx } from '../utils/sfx';

const PerkIconSvg: React.FC<{ icon: UpcomingPassPerk['icon'] }> = ({ icon }) => {
  if (icon === 'worlds') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#FDE68A]" fill="none" aria-hidden="true">
        <path
          d="M12 3 L20 7.5 V16.5 L12 21 L4 16.5 V7.5 Z"
          stroke="currentColor"
          strokeWidth="1.8"
          fill="rgba(218,179,108,0.16)"
        />
        <path d="M12 12 L20 7.5 M12 12 L4 7.5 M12 12 V21" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }
  if (icon === 'variants') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#FDE68A]" fill="none" aria-hidden="true">
        <path
          d="M12 3 L15.2 8.2 L21 9.5 L16.8 14 L17.6 20 L12 17.2 L6.4 20 L7.2 14 L3 9.5 L8.8 8.2 Z"
          stroke="currentColor"
          strokeWidth="1.7"
          fill="rgba(218,179,108,0.18)"
        />
      </svg>
    );
  }
  if (icon === 'clan') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#FDE68A]" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="6" stroke="currentColor" strokeWidth="1.8" fill="rgba(218,179,108,0.16)" />
        <path d="M12 2 V6 M12 18 V22 M2 12 H6 M18 12 H22 M5 5 L8 8 M16 16 L19 19 M19 5 L16 8 M8 16 L5 19" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }
  if (icon === 'heart') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#FDE68A]" fill="none" aria-hidden="true">
        <path
          d="M12 20.5 C12 20.5 4 15.2 4 9.2 C4 6.4 6.2 4.3 8.8 4.3 C10.4 4.3 11.4 5.1 12 6.2 C12.6 5.1 13.6 4.3 15.2 4.3 C17.8 4.3 20 6.4 20 9.2 C20 15.2 12 20.5 12 20.5 Z"
          stroke="currentColor"
          strokeWidth="1.7"
          fill="rgba(218,179,108,0.2)"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#FDE68A]" fill="none" aria-hidden="true">
      <rect x="3" y="6" width="18" height="12" rx="3" stroke="currentColor" strokeWidth="1.8" fill="rgba(218,179,108,0.16)" />
      <path d="M7 10.5 H17 M7 13.8 H13.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
};

export const PlayPassCrestBadge: React.FC<{ label?: string; compact?: boolean }> = ({
  label = 'PASS',
  compact = false,
}) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-b from-[#FDE68A] via-[#D97706] to-[#78350F] border border-[#FEF08A]/80 text-[#221102] font-display font-black tracking-wider uppercase shadow ${
      compact ? 'px-1.5 py-[1px] text-[8.5px]' : 'px-2 py-0.5 text-[9.5px]'
    }`}
  >
    <CrownIcon className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
    <span>{label}</span>
  </span>
);

export const PlayPassModal: React.FC<{
  isOpen: boolean;
  progress: PlayerProgress;
  onClose: () => void;
  onPurchasePlan: (planId: 'day' | 'week') => Promise<{ ok: boolean; error?: string }>;
  onOpenGemStore?: () => void;
}> = ({ isOpen, progress, onClose, onPurchasePlan, onOpenGemStore }) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyPlan, setBusyPlan] = useState<'day' | 'week' | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  if (!isOpen) return null;

  const pass = progress.playPass;
  const active = isPlayPassActive(pass, nowMs);
  const inTrial = isWelcomeTrialActive(pass, nowMs);
  const remMs = getPlayPassRemainingMs(pass, nowMs);
  const countdown = formatPlayPassCountdown(remMs);

  const dayPlan = PLAY_PASS_PLANS.day;
  const weekPlan = PLAY_PASS_PLANS.week;

  const handleBuy = async (planId: 'day' | 'week') => {
    if (busyPlan) return;
    sfx.click();
    setFeedback(null);
    setBusyPlan(planId);
    const res = await onPurchasePlan(planId);
    setBusyPlan(null);
    if (res.ok) {
      sfx.win();
      setFeedback({
        ok: true,
        text: `${PLAY_PASS_PLANS[planId].title} activated! All Heroes, Pets & Themes unlocked.`,
      });
    } else {
      sfx.error();
      setFeedback({
        ok: false,
        text: res.error ?? 'Unable to activate Play Pass right now.',
      });
    }
  };

  const content = (
    <div className="fixed inset-0 z-[90] max-w-[430px] w-full mx-auto flex items-center justify-center bg-black/82 backdrop-blur-md p-3 pb-[max(20px,env(safe-area-inset-bottom))] select-none">
      <div className="relative w-full max-w-[398px] max-h-[88dvh] flex flex-col rounded-[26px] bg-gradient-to-b from-[#171E2E] via-[#0E131E] to-[#080C14] border-2 border-[#DAB36C]/70 shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.1)] overflow-hidden animate-pop-in">
        {/* Header */}
        <div className="shrink-0 px-4 pt-3.5 pb-2.5 border-b border-[#DAB36C]/25 bg-[#0C111C]/95 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <NinjaPlayLogo className="w-10 h-10 shrink-0 drop-shadow-md" />
            <div className="min-w-0">
              <h2 className="font-display font-black text-2xl tracking-wide text-embossed-gold leading-none truncate">
                NINJAPLAY PASS
              </h2>
              <p className="text-[10px] font-extrabold tracking-[0.18em] text-[#DAB36C] uppercase mt-1 truncate">
                ALL HEROES &bull; PETS &bull; THEMES
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sfx.click();
              onClose();
            }}
            aria-label="Close NinjaPlay Pass"
            className="w-8 h-8 rounded-full bg-[#1C2333] border border-[#DAB36C]/45 text-[#FDE68A] font-black text-sm shrink-0 hover:border-[#FDE68A]"
          >
            X
          </button>
        </div>

        {/* Scrollable Pass Plans + Upcoming Exclusives */}
        <div className="flex-1 min-h-0 overflow-y-auto ninja-scroll px-3.5 py-3 space-y-3.5">
          {/* Active Pass Status Bar */}
          <div className="rounded-2xl bg-[#0A0F19] border border-[#DAB36C]/40 px-3 py-2 flex items-center justify-between gap-2 shadow-inner">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldStarIcon className="w-6 h-6 shrink-0" />
              <span className="font-display font-black text-xs sm:text-sm tracking-wide text-[#FDE68A] uppercase truncate">
                {inTrial
                  ? 'FREE 10-MIN PASS ACTIVE'
                  : active
                  ? pass?.type === 'week'
                    ? '1-WEEK PASS ACTIVE'
                    : '1-DAY PASS ACTIVE'
                  : 'UNLOCK ALL 6 HEROES & PETS'}
              </span>
            </div>
            {active ? (
              <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#161D2C] border border-[#DAB36C]/45 font-sans font-black text-xs text-white tabular-nums">
                {countdown}
              </span>
            ) : (
              <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-900 border border-emerald-400/40 text-[11px] font-extrabold text-emerald-300 tabular-nums">
                <GemIcon className="w-3 h-3" />
                {progress.gems.toLocaleString()}
              </span>
            )}
          </div>

          {inTrial && (
            <p className="text-[11px] font-semibold text-amber-200/90 text-center leading-snug px-2">
              Explore all Heroes, Pets &amp; Themes free! Paid passes unlock with earned Gems after your 10-min welcome pass finishes.
            </p>
          )}

          {/* Side-by-Side 1-Day & 1-Week Pass Plans */}
          <div className="grid grid-cols-2 gap-2.5 pt-2">
            {/* Plan 1: 1-DAY PASS */}
            <div className="relative rounded-2xl bg-[#101624] border border-[#DAB36C]/38 p-3 pt-4 flex flex-col justify-between text-center shadow-lg">
              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-gradient-to-b from-[#6B4E23] to-[#2B1D0A] border border-[#DAB36C]/60 text-[9px] font-black tracking-wider text-[#FDE68A] uppercase">
                20% OFF
              </span>

              <div>
                <p className="font-display font-black text-lg text-white leading-tight mt-1">
                  1-DAY PASS
                </p>
                <p className="text-[10.5px] font-semibold text-slate-300 mt-0.5">
                  {dayPlan.subtitle}
                </p>
                <div className="mt-2.5 flex items-center justify-center gap-1.5">
                  <span className="text-xs font-bold text-slate-400 line-through tabular-nums">
                    {dayPlan.originalPrice.toLocaleString()}
                  </span>
                  <GemIcon className="w-4 h-4 shrink-0" />
                  <span className="font-display font-black text-xl text-white tabular-nums leading-none">
                    {dayPlan.price.toLocaleString()}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={busyPlan !== null || inTrial}
                onClick={() => handleBuy('day')}
                className={`mt-3 w-full py-2 rounded-xl font-display font-black text-sm tracking-wider transition ${
                  inTrial
                    ? 'bg-slate-800/85 border border-slate-600/60 text-slate-400 cursor-not-allowed'
                    : 'bg-gradient-to-b from-[#7B5A2D] to-[#4B3214] border border-[#DAB36C]/65 text-[#FFF7E2] hover:brightness-110 active:scale-[0.98]'
                }`}
              >
                {busyPlan === 'day' ? 'ACTIVATING...' : 'ACTIVATE'}
              </button>
            </div>

            {/* Plan 2: 1-WEEK PASS */}
            <div className="relative rounded-2xl bg-gradient-to-b from-[#231B0E] via-[#131823] to-[#0D1119] border-2 border-[#FDE68A]/75 p-3 pt-4 flex flex-col justify-between text-center shadow-[0_10px_28px_rgba(218,179,108,0.18)]">
              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-gradient-to-b from-[#FDE68A] via-[#D97706] to-[#92400E] border border-[#FEF08A] text-[8.5px] font-black tracking-wider text-[#261202] uppercase shadow">
                33% OFF &bull; BEST VALUE
              </span>

              <div>
                <div className="flex justify-center mt-0.5 mb-1">
                  <CrownIcon className="w-7 h-7 drop-shadow" />
                </div>
                <p className="font-display font-black text-lg text-[#FDE68A] leading-tight">
                  1-WEEK PASS
                </p>
                <p className="text-[10.5px] font-semibold text-amber-100/85 mt-0.5">
                  {weekPlan.subtitle}
                </p>
                <div className="mt-2 flex items-center justify-center gap-1.5">
                  <span className="text-xs font-bold text-slate-400 line-through tabular-nums">
                    {weekPlan.originalPrice.toLocaleString()}
                  </span>
                  <GemIcon className="w-4 h-4 shrink-0" />
                  <span className="font-display font-black text-xl text-white tabular-nums leading-none">
                    {weekPlan.price.toLocaleString()}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={busyPlan !== null || inTrial}
                onClick={() => handleBuy('week')}
                className={`mt-3 w-full py-2 rounded-xl text-sm tracking-wider transition ${
                  inTrial
                    ? 'bg-slate-800/85 border border-slate-600/60 text-slate-400 cursor-not-allowed font-display font-black'
                    : 'btn-gold-glow !py-2'
                }`}
              >
                {busyPlan === 'week' ? 'ACTIVATING...' : 'UNLOCK PASS'}
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`rounded-xl px-3 py-2 text-xs font-bold text-center border ${
                feedback.ok
                  ? 'bg-emerald-950/75 border-emerald-400/55 text-emerald-200'
                  : 'bg-rose-950/75 border-rose-400/55 text-rose-200'
              }`}
            >
              <p>{feedback.text}</p>
              {!feedback.ok && onOpenGemStore && !inTrial && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenGemStore();
                  }}
                  className="mt-1 underline text-[#FDE68A] font-extrabold"
                >
                  Open Gem Treasury
                </button>
              )}
            </div>
          )}

          {/* UPCOMING • PLAY PASS EXCLUSIVE */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2">
              <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[#DAB36C]/45" />
              <span className="text-[10px] font-black tracking-[0.18em] text-[#DAB36C] uppercase whitespace-nowrap">
                UPCOMING &bull; PLAY PASS EXCLUSIVE
              </span>
              <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[#DAB36C]/45" />
            </div>

            <div className="space-y-1.5">
              {UPCOMING_PASS_PERKS.map((perk) => (
                <div
                  key={perk.id}
                  className="rounded-xl bg-[#0D121D] border border-[#DAB36C]/28 px-3 py-2 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#1A2030] border border-[#DAB36C]/35 flex items-center justify-center shrink-0">
                      <PerkIconSvg icon={perk.icon} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-sans font-extrabold text-xs text-white leading-tight truncate">
                        {perk.title}
                      </p>
                      <p className="text-[10px] font-medium text-slate-300 leading-snug line-clamp-2 mt-0.5">
                        {perk.description}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded-md bg-[#2A1F10] border border-[#DAB36C]/45 text-[8.5px] font-black tracking-wider text-[#FDE68A] uppercase whitespace-nowrap">
                    PASS ONLY
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 py-2 border-t border-[#DAB36C]/20 bg-[#070B12]/95 flex items-center justify-center gap-1.5 text-[10px] font-extrabold tracking-widest text-slate-300 uppercase">
          <CrownIcon className="w-3.5 h-3.5" />
          <span>PASS CREST INCLUDED ON LEADERBOARD &amp; COURTYARD</span>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

export const WelcomePassExpiredModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onOpenPlayPass: () => void;
}> = ({ isOpen, onClose, onOpenPlayPass }) => {
  if (!isOpen) return null;

  const modal = (
    <div className="fixed inset-0 z-[95] max-w-[430px] w-full mx-auto flex items-center justify-center bg-black/84 backdrop-blur-md p-4 select-none">
      <div className="w-full max-w-[360px] rounded-3xl bg-gradient-to-b from-[#171E2E] to-[#090D16] border-2 border-[#DAB36C]/70 p-5 text-center space-y-3.5 shadow-[0_24px_56px_rgba(0,0,0,0.85)] animate-pop-in">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#271E10] border border-[#DAB36C]/55 flex items-center justify-center">
          <GemIcon className="w-8 h-8" />
        </div>
        <h3 className="font-display font-black text-2xl text-embossed-gold leading-tight">
          FREE PLAY PASS ENDED
        </h3>
        <p className="text-xs sm:text-sm font-medium text-slate-200 leading-relaxed">
          Your 10-Minute Free Play Pass has ended! Your wallet is now set to{' '}
          <span className="font-extrabold text-[#FDE68A]">100 Starter Gems</span>. Earn Gems in
          Games &amp; Trials or unlock a 1-Day or 1-Week Play Pass.
        </p>
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onClose();
              onOpenPlayPass();
            }}
            className="btn-gold-glow w-full py-2.5 rounded-2xl text-sm tracking-wider"
          >
            VIEW PLAY PASS PLANS
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.softTap();
              onClose();
            }}
            className="w-full py-2 rounded-xl bg-slate-900 border border-white/15 text-xs font-extrabold text-slate-300 hover:text-white transition"
          >
            CONTINUE WITH 100 GEMS
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
