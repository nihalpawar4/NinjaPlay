import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ActiveTrialContext,
  BoxRewardResult,
  OnlinePlayer,
  PlayerProgress,
  RivalBountySpec,
} from '../types/game';
import {
  ForgeItemStatus,
  GAUNTLET_FINAL_GEMS,
  GAUNTLET_FINAL_SHARDS,
  GAUNTLET_RETRY_COST_GEMS,
  GAUNTLET_STAGE_WIN_GEMS,
  ensureDailyTrialsState,
  getDailyGauntletStages,
  getDailyRivalBounties,
  getForgeItems,
  getMsUntilMidnightLocal,
} from '../engine/trialsEngine';
import { formatCountdown, getTodayKey } from '../engine/rewardsEngine';
import { AvatarSvg } from '../assets/svg/AnimalAvatars';
import { BackRoundButton, GemsPill } from '../components/HudChrome';
import { CheckCircleIcon, GemIcon } from '../assets/svg/Icons';
import { NinjaPlayLogo } from '../assets/svg/BrandAndIcons';
import { RealisticLootBoxModel } from '../components/RoyalBoxArt';
import { FramelessUnboxingStage } from '../components/FramelessUnboxingStage';
import { sfx } from '../utils/sfx';

const HeartDiamondSvg: React.FC<{ active: boolean }> = ({ active }) => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
    <path
      d="M12 20.5 C12 20.5 3.5 14.8 3.5 8.8 C3.5 5.9 5.8 3.8 8.4 3.8 C10.2 3.8 11.4 4.8 12 5.9 C12.6 4.8 13.8 3.8 15.6 3.8 C18.2 3.8 20.5 5.9 20.5 8.8 C20.5 14.8 12 20.5 12 20.5 Z"
      fill={active ? 'url(#trialHeartGrad)' : '#1C1612'}
      stroke={active ? '#FECACA' : '#57432D'}
      strokeWidth="1.4"
    />
    <defs>
      <linearGradient id="trialHeartGrad" x1="5" y1="4" x2="19" y2="20" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FCA5A5" />
        <stop offset="45%" stopColor="#F97316" />
        <stop offset="100%" stopColor="#DC2626" />
      </linearGradient>
    </defs>
    {active && (
      <path d="M7.5 6.8 C8.5 6 10 6.3 10.6 7.4" stroke="#FFF1F2" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
    )}
  </svg>
);

const GoldenShardCrystalSvg: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="shardFacetA" x1="8" y1="3" x2="28" y2="33" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFBEB" />
        <stop offset="42%" stopColor="#FDE047" />
        <stop offset="80%" stopColor="#D97706" />
        <stop offset="100%" stopColor="#78350F" />
      </linearGradient>
    </defs>
    <polygon
      points="18,2 28,13 24,33 12,33 8,13"
      fill="url(#shardFacetA)"
      stroke="#FEF3C7"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <polygon points="18,2 28,13 18,17 12,11" fill="#FFFFFF" fillOpacity="0.42" />
    <polygon points="18,17 24,33 12,33" fill="#92400E" fillOpacity="0.45" />
    <polygon points="28,20 33,26 29,32 25,28" fill="#FBBF24" stroke="#FEF3C7" strokeWidth="1" />
  </svg>
);

const CornerFiligree: React.FC = () => (
  <>
    <svg viewBox="0 0 22 22" className="pointer-events-none absolute top-1.5 left-1.5 w-4 h-4 opacity-85" fill="none" aria-hidden="true">
      <path d="M2 16 V6 C2 3.5, 3.5 2, 6 2 H16" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="5.5" cy="5.5" r="1.6" fill="#FDE047" />
    </svg>
    <svg viewBox="0 0 22 22" className="pointer-events-none absolute top-1.5 right-1.5 w-4 h-4 opacity-85 -scale-x-100" fill="none" aria-hidden="true">
      <path d="M2 16 V6 C2 3.5, 3.5 2, 6 2 H16" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="5.5" cy="5.5" r="1.6" fill="#FDE047" />
    </svg>
    <svg viewBox="0 0 22 22" className="pointer-events-none absolute bottom-1.5 left-1.5 w-4 h-4 opacity-85 -scale-y-100" fill="none" aria-hidden="true">
      <path d="M2 16 V6 C2 3.5, 3.5 2, 6 2 H16" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="5.5" cy="5.5" r="1.6" fill="#FDE047" />
    </svg>
    <svg viewBox="0 0 22 22" className="pointer-events-none absolute bottom-1.5 right-1.5 w-4 h-4 opacity-85 scale-[-1]" fill="none" aria-hidden="true">
      <path d="M2 16 V6 C2 3.5, 3.5 2, 6 2 H16" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="5.5" cy="5.5" r="1.6" fill="#FDE047" />
    </svg>
  </>
);

const PadlockSvg: React.FC = () => (
  <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" aria-hidden="true">
    <path d="M6.5 9 V6.8 A3.5 3.5 0 0 1 13.5 6.8 V9" stroke="#94A3B8" strokeWidth="1.7" strokeLinecap="round" />
    <rect x="4.5" y="9" width="11" height="8.5" rx="2" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.4" />
  </svg>
);

const SunburstCrestSvg: React.FC = () => (
  <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" aria-hidden="true">
    <circle cx="14" cy="14" r="7.5" fill="#FEF08A" stroke="#78350F" strokeWidth="1.5" />
    <circle cx="14" cy="14" r="4" fill="#F59E0B" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
      <rect
        key={deg}
        x="13.1"
        y="2"
        width="1.8"
        height="3.5"
        rx="0.9"
        fill="#FFFBEB"
        transform={`rotate(${deg} 14 14)`}
      />
    ))}
  </svg>
);

export const TrialsScreen: React.FC<{
  progress: PlayerProgress;
  players?: OnlinePlayer[];
  onBack: () => void;
  onOpenShop: () => void;
  onStartTrialMatch: (ctx: ActiveTrialContext) => void;
  onRetryGauntlet: () => void;
  onForgeUnlock: (item: ForgeItemStatus) => BoxRewardResult | null;
  pendingGauntletVault?: { result: BoxRewardResult } | null;
  onClearGauntletVault?: () => void;
}> = ({
  progress,
  players = [],
  onBack,
  onOpenShop,
  onStartTrialMatch,
  onRetryGauntlet,
  onForgeUnlock,
  pendingGauntletVault,
  onClearGauntletVault,
}) => {
  const [countdownMs, setCountdownMs] = useState(() => getMsUntilMidnightLocal());
  const [showForgeVault, setShowForgeVault] = useState(false);
  const [unboxingData, setUnboxingData] = useState<{ result: BoxRewardResult } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdownMs(getMsUntilMidnightLocal());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (pendingGauntletVault?.result) {
      setUnboxingData({ result: pendingGauntletVault.result });
    }
  }, [pendingGauntletVault]);

  const todayKey = getTodayKey();
  const trials = useMemo(() => ensureDailyTrialsState(progress.trials, todayKey), [progress.trials, todayKey]);
  const stages = useMemo(() => getDailyGauntletStages(todayKey), [todayKey]);
  const bounties = useMemo(
    () => getDailyRivalBounties(todayKey, players, progress.playerId),
    [todayKey, players, progress.playerId]
  );
  const forgeItems = useMemo(() => getForgeItems(progress), [progress]);
  const featuredForge = forgeItems[0] ?? null;

  const activeStageMeta = stages[Math.min(4, Math.max(0, trials.gauntletStage - 1))];
  const completedCount = trials.gauntletCompletedToday ? 5 : trials.gauntletStage - 1;
  const lineFillPct = Math.min(100, (completedCount / 4) * 100);
  const needsRetryPurchase = !trials.gauntletCompletedToday && trials.gauntletLives <= 0;

  const handleGauntletAction = () => {
    sfx.click();
    if (needsRetryPurchase) {
      onRetryGauntlet();
      return;
    }
    const stageToPlay = trials.gauntletCompletedToday ? stages[0] : activeStageMeta;
    onStartTrialMatch({
      mode: 'gauntlet',
      runId: `g_${todayKey}_s${stageToPlay.stageIndex}_${Date.now()}`,
      stageIndex: stageToPlay.stageIndex,
      gameId: stageToPlay.gameId,
      level: stageToPlay.level,
      targetDesc: stageToPlay.targetDesc,
    });
  };

  const handleBountyDuel = (bounty: RivalBountySpec) => {
    if (trials.claimedBountyIds.includes(bounty.id)) return;
    sfx.click();
    onStartTrialMatch({
      mode: 'bounty',
      runId: `b_${bounty.id}_${Date.now()}`,
      bountyId: bounty.id,
      rivalName: bounty.rivalName,
      avatarId: bounty.avatarId,
      gameId: bounty.gameId,
      level: bounty.level,
      targetDesc: bounty.targetDesc,
      targetMetric: bounty.targetMetric,
      stakeGems: bounty.stakeGems,
      rewardGems: bounty.rewardGems,
    });
  };

  const handleForgeCraft = (item: ForgeItemStatus) => {
    if (!item.canForge) return;
    sfx.win();
    const res = onForgeUnlock(item);
    if (res) {
      setShowForgeVault(false);
      setUnboxingData({ result: res });
    }
  };

  return (
    <div className="relative flex flex-col h-full w-full overflow-hidden select-none">
      {/* FIXED TOP HUD HEADER */}
      <header className="shrink-0 pt-[max(12px,env(safe-area-inset-top))] px-4 pb-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BackRoundButton onClick={onBack} />
            <NinjaPlayLogo className="w-8 h-8 shrink-0 rounded-lg shadow" />
            <h1 className="font-display font-black text-[28px] leading-none tracking-wider text-embossed-gold truncate">
              TRIALS
            </h1>
          </div>
          <GemsPill gems={progress.gems} onAddClick={onOpenShop} />
        </div>

        {/* Centered Midnight Reset Timer Pill */}
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-950/80 border border-amber-300/35 backdrop-blur-md shadow">
            <svg viewBox="0 0 18 18" className="w-3.5 h-3.5 shrink-0" fill="none" aria-hidden="true">
              <circle cx="9" cy="9.5" r="6" stroke="#FBBF24" strokeWidth="1.5" />
              <path d="M9 6.2 V9.5 L11.4 11" stroke="#FEF08A" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span className="text-[11px] font-extrabold text-amber-100 tabular-nums tracking-wide">
              Resets {formatCountdown(countdownMs)}
            </span>
          </div>
        </div>
      </header>

      {/* SCROLLABLE MIDDLE TRIALS FEED ABOVE FLOATING BOTTOM NAV */}
      <div className="flex-1 overflow-y-auto ninja-scroll px-3.5 pt-1 pb-[112px] space-y-3.5">
        {/* SECTION 1 — DAILY 5-GAME GAUNTLET HERO CARD */}
        <section className="relative rounded-[22px] bg-gradient-to-b from-[#161D2E]/95 via-[#0E1420]/96 to-[#090D16]/98 border-2 border-[#C6933E]/70 p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(253,224,71,0.22)]">
          <CornerFiligree />

          {/* Header Row: Title + 3 Shared Coral Heart Lives */}
          <div className="relative z-10 flex items-center justify-between gap-2 mb-3.5">
            <h2 className="font-display font-black text-[21px] leading-none tracking-wide text-embossed-gold">
              5-GAME GAUNTLET
            </h2>
            <div className="flex items-center gap-1">
              {[0, 1, 2].map((i) => (
                <HeartDiamondSvg key={i} active={i < trials.gauntletLives} />
              ))}
            </div>
          </div>

          {/* 5-Node Interactive Relay Path */}
          <div className="relative z-10 px-1 py-1">
            {/* Connecting Track Bar */}
            <div className="pointer-events-none absolute top-[26px] left-7 right-7 h-[4px] rounded-full bg-slate-800 border border-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${lineFillPct}%`,
                  background: 'linear-gradient(90deg, #10B981 0%, #FDE047 60%, #F59E0B 100%)',
                  boxShadow: '0 0 12px rgba(250, 204, 21, 0.85)',
                }}
              />
            </div>

            <div className="relative grid grid-cols-5 gap-1">
              {stages.map((st) => {
                const isDone =
                  trials.gauntletCompletedToday || st.stageIndex < trials.gauntletStage;
                const isCurrent =
                  !trials.gauntletCompletedToday &&
                  st.stageIndex === trials.gauntletStage &&
                  trials.gauntletLives > 0;
                const isBoss = st.stageIndex === 5;

                return (
                  <div key={st.gameId} className="flex flex-col items-center text-center">
                    <div
                      className={`relative w-12 h-12 rounded-full flex items-center justify-center border-2 transition-all ${
                        isDone
                          ? 'bg-gradient-to-b from-slate-800 to-slate-950 border-emerald-500/75 shadow-md'
                          : isCurrent
                          ? 'bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#92400E] border-[#FDE68A] shadow-lg scale-105'
                          : isBoss
                          ? 'bg-gradient-to-b from-[#3A2812] to-[#1A1208] border-[#C6933E]/75'
                          : 'bg-gradient-to-b from-[#171C28] to-[#0D1119] border-white/20'
                      }`}
                    >
                      {isCurrent && (
                        <span className="pointer-events-none absolute -inset-1.5 rounded-full border border-amber-200/70 animate-pulse" />
                      )}
                      {isDone ? (
                        <CheckCircleIcon className="w-6 h-6" />
                      ) : isCurrent ? (
                        <SunburstCrestSvg />
                      ) : isBoss ? (
                        <RealisticLootBoxModel tier="royal" className="w-8 h-8" />
                      ) : (
                        <PadlockSvg />
                      )}
                    </div>

                    <span
                      className={`mt-1.5 text-[11px] font-extrabold leading-none ${
                        isCurrent
                          ? 'text-amber-200'
                          : isDone
                          ? 'text-emerald-300'
                          : 'text-slate-300/80'
                      }`}
                    >
                      {st.shortLabel}
                    </span>
                    <span className="mt-0.5 text-[9px] font-bold text-slate-400 leading-none">
                      Lv. {st.level}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Gauntlet Reward Summary Caption */}
          <p className="relative z-10 mt-3 mb-2.5 text-center text-[11.5px] font-extrabold tracking-wide text-amber-100/95">
            {trials.gauntletCompletedToday
              ? 'Today’s Gauntlet Cleared! Play Fresh Run for +3 Gems / Stage'
              : `• +${GAUNTLET_FINAL_GEMS} Gems • +${GAUNTLET_FINAL_SHARDS} Rare Shards • (+${GAUNTLET_STAGE_WIN_GEMS}/Stage)`}
          </p>

          {/* Primary Gauntlet CTA */}
          <div className="cta-aura-wrap relative z-10">
            <button
              type="button"
              onClick={handleGauntletAction}
              className="btn-gold-glow w-full py-2.5 rounded-2xl text-[20px] leading-none tracking-wider"
            >
              {trials.gauntletCompletedToday
                ? 'PLAY PRACTICE RUN'
                : needsRetryPurchase
                ? `RETRY RUN (${GAUNTLET_RETRY_COST_GEMS} GEMS)`
                : trials.gauntletStage === 1 && trials.gauntletLives === 3
                ? 'START GAUNTLET'
                : `CONTINUE STAGE ${trials.gauntletStage}`}
            </button>
          </div>
        </section>

        {/* SECTION 2 — RIVAL BOUNTIES (SKILL GEM DUELS) */}
        <section className="space-y-2">
          <div className="flex items-center justify-center gap-2">
            <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-amber-300/35" />
            <h2 className="font-display font-black text-xs tracking-[0.18em] text-amber-100 uppercase">
              RIVAL BOUNTIES
            </h2>
            <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-amber-300/35" />
          </div>

          <div className="space-y-2">
            {bounties.map((b) => {
              const claimed = trials.claimedBountyIds.includes(b.id);
              return (
                <div
                  key={b.id}
                  className={`relative rounded-2xl bg-[#0D1320]/94 border px-3 py-2 flex items-center justify-between gap-2.5 shadow-lg ${
                    claimed ? 'border-emerald-500/45 opacity-80' : 'border-[#C6933E]/55'
                  }`}
                >
                  {/* 3D Animal Portrait */}
                  <div className="w-12 h-12 rounded-full border-2 border-slate-300/45 overflow-hidden bg-slate-900 shrink-0 shadow">
                    <AvatarSvg avatarId={b.avatarId} />
                  </div>

                  {/* Rival Name & Game Benchmark */}
                  <div className="flex-1 min-w-0">
                    <p className="font-sans font-extrabold text-[15px] text-white leading-tight truncate">
                      {b.rivalName}
                    </p>
                    <p className="text-[11px] font-semibold text-amber-100/80 truncate mt-0.5">
                      {b.targetDesc}
                    </p>
                  </div>

                  {/* Stake -> Reward */}
                  <div className="shrink-0 text-right leading-tight">
                    <p className="text-[11px] font-bold text-slate-300 tabular-nums">
                      Stake {b.stakeGems}
                    </p>
                    <div className="inline-flex items-center justify-end gap-1 mt-0.5">
                      <GemIcon className="w-3.5 h-3.5" />
                      <span className="font-sans font-black text-xs text-emerald-300 tabular-nums">
                        +{b.rewardGems}
                      </span>
                    </div>
                  </div>

                  {/* Action CTA */}
                  {claimed ? (
                    <span className="shrink-0 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 font-display font-black text-xs tracking-wider text-emerald-300">
                      CLAIMED
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleBountyDuel(b)}
                      className="shrink-0 btn-gold-glow px-4 py-1.5 rounded-xl text-sm tracking-wider"
                    >
                      DUEL
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* SECTION 3 — RELIC SHARD FORGE ANCHOR */}
        <section className="pt-1">
          <div className="relative rounded-2xl bg-[#0D1320]/94 border border-[#C6933E]/60 px-3 pt-4 pb-2.5 shadow-lg">
            <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-[#131B2E] border border-[#C6933E]/65 font-display font-black text-[10px] tracking-[0.16em] text-amber-100 uppercase whitespace-nowrap">
              RELIC SHARD FORGE
            </span>

            {featuredForge ? (
              <div className="flex items-center gap-2.5">
                <GoldenShardCrystalSvg className="w-9 h-9 shrink-0 drop-shadow-md" />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-sans font-extrabold text-sm text-white truncate">
                      {featuredForge.name}
                    </span>
                    <span className="font-sans font-extrabold text-xs text-amber-200 tabular-nums shrink-0">
                      {featuredForge.currentShards} / {featuredForge.requiredShards} SHARDS
                    </span>
                  </div>

                  <div className="mt-1.5 h-2.5 w-full rounded-full bg-slate-950 border border-white/10 overflow-hidden p-[1px]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(4, featuredForge.pct)}%`,
                        background: 'linear-gradient(90deg, #B45309 0%, #FACC15 65%, #FEF08A 100%)',
                      }}
                    />
                  </div>
                </div>

                {featuredForge.canForge ? (
                  <button
                    type="button"
                    onClick={() => handleForgeCraft(featuredForge)}
                    className="shrink-0 btn-gold-glow px-3 py-1.5 rounded-xl text-xs tracking-wider"
                  >
                    FORGE NOW
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      setShowForgeVault(true);
                    }}
                    className="shrink-0 px-3.5 py-1.5 rounded-xl bg-gradient-to-b from-[#4B3621] to-[#23190E] border border-[#C6933E]/70 font-display font-black text-xs tracking-wider text-amber-100 hover:border-amber-200 active:scale-95 transition"
                  >
                    VAULT
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-300">
                  All Heroes &amp; Pets Unlocked!
                </span>
                <button
                  type="button"
                  onClick={() => {
                    sfx.click();
                    setShowForgeVault(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-800 border border-amber-300/45 font-display font-black text-xs text-amber-100"
                >
                  VAULT
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* SLIDE-UP RELIC SHARD FORGE VAULT SHEET (Portaled cleanly at z-[90] above BottomNav) */}
      {showForgeVault && (() => {
        const forgeSheet = (
          <div className="fixed inset-0 z-[90] max-w-[430px] w-full mx-auto flex flex-col justify-end overflow-hidden">
            <div
              onClick={() => {
                sfx.softTap();
                setShowForgeVault(false);
              }}
              className="absolute inset-0 bg-slate-950/78 backdrop-blur-sm"
            />

            <div className="relative z-10 w-full max-h-[82dvh] hud-panel rounded-t-3xl border-t border-amber-300/50 p-4 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] flex flex-col gap-3 animate-pop-in">
              <div className="w-10 h-1 rounded-full bg-slate-500/70 mx-auto shrink-0" />

              <div className="flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <GoldenShardCrystalSvg className="w-7 h-7" />
                  <div>
                    <h3 className="font-display font-black text-2xl leading-none text-embossed-gold">
                      RELIC SHARD FORGE
                    </h3>
                    <p className="text-[11px] font-semibold text-slate-300">
                      Collect Relic Shards from Gauntlets, Daily Box &amp; Vaults to craft Heroes and Pets.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sfx.click();
                    setShowForgeVault(false);
                  }}
                  className="w-8 h-8 rounded-full bg-slate-800 border border-slate-600 text-slate-200 font-black text-sm shrink-0"
                >
                  X
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto ninja-scroll space-y-2 pr-0.5 pb-2">
                {forgeItems.length === 0 ? (
                  <div className="rounded-2xl bg-slate-900/80 border border-emerald-400/40 p-4 text-center">
                    <p className="font-display font-black text-lg text-emerald-300">
                      ARMORY COMPLETE!
                    </p>
                    <p className="text-xs text-slate-300 mt-1">
                      Every Hero and Pet companion has been forged and unlocked.
                    </p>
                  </div>
                ) : (
                  forgeItems.map((item) => (
                    <div
                      key={item.key}
                      className={`rounded-2xl bg-slate-900/85 border p-2.5 flex items-center gap-3 ${
                        item.canForge ? 'border-amber-300/75 shadow-md' : 'border-slate-700/80'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-xl bg-slate-950/90 border border-white/15 flex items-center justify-center overflow-hidden shrink-0">
                        <img src={item.image} alt={item.name} className="w-10 h-10 object-contain" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display font-extrabold text-sm text-white truncate">
                            {item.name.toUpperCase()}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[8px] font-black text-amber-200 uppercase">
                            {item.targetType}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 mt-0.5">
                          <span>{item.rarity}</span>
                          <span className="tabular-nums text-amber-200">
                            {item.currentShards} / {item.requiredShards}
                          </span>
                        </div>
                        <div className="mt-1 h-2 w-full rounded-full bg-slate-950 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, item.pct)}%`,
                              background: item.canForge
                                ? 'linear-gradient(90deg, #10B981, #FDE047)'
                                : 'linear-gradient(90deg, #B45309, #F59E0B)',
                            }}
                          />
                        </div>
                      </div>
                      {item.canForge ? (
                        <button
                          type="button"
                          onClick={() => handleForgeCraft(item)}
                          className="shrink-0 btn-gold-glow px-3 py-1.5 rounded-xl text-xs tracking-wider"
                        >
                          FORGE NOW
                        </button>
                      ) : (
                        <span className="shrink-0 px-2.5 py-1 rounded-xl bg-slate-800 border border-slate-700 text-[10px] font-black text-slate-400">
                          {item.requiredShards - item.currentShards} LEFT
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        );
        return typeof document !== 'undefined' ? createPortal(forgeSheet, document.body) : forgeSheet;
      })()}

      {/* FRAMELESS UNBOXING OVERLAY FOR GAUNTLET VAULT OR RELIC FORGE */}
      {unboxingData && (
        <FramelessUnboxingStage
          tier={unboxingData.result.tier}
          result={unboxingData.result}
          progress={progress}
          onClose={() => {
            setUnboxingData(null);
            onClearGauntletVault?.();
          }}
        />
      )}
    </div>
  );
};
