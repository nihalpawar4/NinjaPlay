import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BoxRewardResult, BoxTier, PlayerProgress } from '../types/game';
import {
  CheckCircleIcon,
  GemIcon,
  QuestScrollIcon,
  StreakCalendarIcon,
} from '../assets/svg/Icons';
import { RealisticLootBoxModel } from './RoyalBoxArt';
import { useFlyingGems } from './FlyingGemsOverlay';
import {
  STREAK_REWARDS,
  canClaimStreakToday,
  formatCountdown,
  getDailyBoxCooldownRemainingMs,
  rollSurpriseBox,
} from '../engine/rewardsEngine';
import { sfx } from '../utils/sfx';

export const StreakSheet: React.FC<{
  progress: PlayerProgress;
  onClose: () => void;
  onClaimStreak: (chestResult?: BoxRewardResult) => void;
  onLaunchChestUnboxing: (tier: BoxTier, result: BoxRewardResult) => void;
}> = ({ progress, onClose, onClaimStreak, onLaunchChestUnboxing }) => {
  const { triggerGemFlight } = useFlyingGems();
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const streakClaimable = canClaimStreakToday(progress);
  const activeDayNumber =
    Math.min(7, (progress.streakDay % 7) + (streakClaimable ? 1 : 0)) || 7;

  const handleStreakTap = (
    e: React.MouseEvent<HTMLButtonElement>,
    item: (typeof STREAK_REWARDS)[number]
  ) => {
    if (!streakClaimable || item.day !== activeDayNumber) return;
    sfx.win();
    if (item.type === 'gift' || item.type === 'royal') {
      const boxTier: BoxTier = item.type === 'royal' ? 'jade' : 'paper';
      const chestResult = rollSurpriseBox(
        boxTier,
        progress.unlockedAvatars,
        progress.unlockedThemes,
        progress.unlockedHeroes,
        progress.unlockedPets
      );
      onClaimStreak(chestResult);
      onClose();
      onLaunchChestUnboxing(boxTier, chestResult);
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      triggerGemFlight(
        rect.left + rect.width * 0.5,
        rect.top + rect.height * 0.4,
        item.gems,
        { variant: 'amethyst' }
      );
      onClaimStreak();
    }
  };

  const sheet = (
    <div className="fixed inset-0 z-[90] max-w-[430px] w-full mx-auto flex flex-col justify-end overflow-hidden">
      <div
        onClick={() => {
          sfx.softTap();
          onClose();
        }}
        className={`absolute inset-0 bg-slate-950/75 backdrop-blur-sm transition-opacity duration-300 ${
          entered ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        className={`relative z-10 w-full max-h-[82dvh] overflow-y-auto ninja-scroll hud-panel rounded-t-3xl border-t border-amber-300/45 p-4 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] space-y-3 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          entered ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="w-10 h-1 rounded-full bg-slate-500/70 mx-auto" />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <StreakCalendarIcon className="w-7 h-7" />
            <div>
              <h2 className="font-display font-black text-2xl leading-none text-embossed-gold">
                7-DAY LOGIN STREAK
              </h2>
              <p className="text-[11px] font-semibold text-slate-300">
                {streakClaimable
                  ? `Day ${activeDayNumber} reward ready to claim!`
                  : `Come back tomorrow for Day ${Math.min(7, (progress.streakDay % 7) + 1)}!`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-slate-800 border border-slate-600 text-slate-200 font-black text-sm"
          >
            X
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {STREAK_REWARDS.map((item) => {
            const claimed =
              item.day <= progress.streakDay &&
              !(streakClaimable && item.day === activeDayNumber);
            const isToday = streakClaimable && item.day === activeDayNumber;

            return (
              <button
                key={item.day}
                type="button"
                disabled={!isToday}
                onClick={(e) => handleStreakTap(e, item)}
                className={`${
                  item.day === 7 ? 'col-span-2' : ''
                } rounded-2xl p-2.5 flex flex-col items-center justify-between border transition-all ${
                  isToday
                    ? 'bg-amber-400/15 border-amber-300/80 shadow-[0_6px_16px_rgba(0,0,0,0.45)] hover:scale-[1.03] active:scale-95 cursor-pointer'
                    : claimed
                    ? 'bg-slate-900/75 border-emerald-500/45'
                    : item.day === 7
                    ? 'bg-indigo-950/75 border-purple-400/55'
                    : 'bg-slate-900/65 border-slate-700/75'
                }`}
              >
                <div className="w-full flex items-center justify-between text-[10px] font-extrabold text-slate-300">
                  <span>DAY {item.day}</span>
                  {isToday && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-[8px] font-black text-white">
                      CLAIM
                    </span>
                  )}
                </div>

                <div className="my-1.5">
                  {claimed ? (
                    <CheckCircleIcon className="w-8 h-8" />
                  ) : item.type === 'royal' ? (
                    <RealisticLootBoxModel tier="jade" className="w-10 h-10" />
                  ) : item.type === 'gift' ? (
                    <RealisticLootBoxModel tier="paper" className="w-10 h-10" />
                  ) : (
                    <GemIcon variant="amethyst" className="w-8 h-8" />
                  )}
                </div>

                <span className="font-display font-black text-xs tracking-wider text-amber-200 leading-none">
                  {claimed ? 'CLAIMED' : item.type === 'gems' ? `${item.label} GEMS` : `${item.label} BOX`}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
};

export const DailyQuestsSheet: React.FC<{
  progress: PlayerProgress;
  onClose: () => void;
  onClaimQuest: (questId: string) => void;
}> = ({ progress, onClose, onClaimQuest }) => {
  const { triggerGemFlight } = useFlyingGems();
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const sheet = (
    <div className="fixed inset-0 z-[90] max-w-[430px] w-full mx-auto flex flex-col justify-end overflow-hidden">
      <div
        onClick={() => {
          sfx.softTap();
          onClose();
        }}
        className={`absolute inset-0 bg-slate-950/75 backdrop-blur-sm transition-opacity duration-300 ${
          entered ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        className={`relative z-10 w-full max-h-[82dvh] flex flex-col hud-panel rounded-t-3xl border-t border-amber-300/45 p-4 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] space-y-3 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          entered ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="w-10 h-1 rounded-full bg-slate-500/70 mx-auto" />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QuestScrollIcon className="w-7 h-7" />
            <h2 className="font-display font-black text-2xl text-embossed-gold leading-none">
              DAILY QUESTS
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-slate-800 border border-slate-600 text-slate-200 font-black text-sm"
          >
            X
          </button>
        </div>

        <div className="space-y-2.5 max-h-[55dvh] overflow-y-auto ninja-scroll pr-0.5">
          {progress.quests.map((q) => {
            const ready = q.progress >= q.target && !q.claimed;
            return (
              <div
                key={q.id}
                className="rounded-2xl bg-slate-900/85 border border-slate-700/80 p-3 flex items-center justify-between gap-2.5"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-display font-extrabold text-base text-white leading-tight">
                    {q.title.toUpperCase()}
                  </p>
                  <p className="text-[11px] text-slate-300">{q.description}</p>
                  <div className="mt-1.5 h-2 w-full rounded-full bg-slate-950 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-lime-400 transition-all"
                      style={{
                        width: `${Math.min(100, (q.progress / q.target) * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-amber-200 tabular-nums">
                    {q.progress} / {q.target}
                  </span>
                </div>
                {q.claimed ? (
                  <CheckCircleIcon className="w-7 h-7 shrink-0" />
                ) : ready ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      triggerGemFlight(
                        rect.left + rect.width * 0.5,
                        rect.top + rect.height * 0.5,
                        q.gemReward
                      );
                      onClaimQuest(q.id);
                    }}
                    className="btn-gold-glow px-3 py-1.5 rounded-xl text-xs shrink-0"
                  >
                    <GemIcon className="w-3.5 h-3.5" />+{q.gemReward}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-800 border border-slate-700 text-xs font-extrabold text-amber-300 shrink-0">
                    <GemIcon className="w-3.5 h-3.5" />+{q.gemReward}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
};

export const DailyBoxPreviewSheet: React.FC<{
  progress: PlayerProgress;
  onClose: () => void;
}> = ({ progress, onClose }) => {
  const [remainingMs, setRemainingMs] = useState(() =>
    getDailyBoxCooldownRemainingMs(progress)
  );
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setEntered(true));
    const timer = window.setInterval(() => {
      setRemainingMs(getDailyBoxCooldownRemainingMs(progress));
    }, 1000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(timer);
    };
  }, [progress]);

  const sheet = (
    <div className="fixed inset-0 z-[90] max-w-[430px] w-full mx-auto flex flex-col justify-end overflow-hidden">
      <div
        onClick={() => {
          sfx.softTap();
          onClose();
        }}
        className={`absolute inset-0 bg-slate-950/75 backdrop-blur-sm transition-opacity duration-300 ${
          entered ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        className={`relative z-10 w-full max-h-[82dvh] overflow-y-auto ninja-scroll hud-panel rounded-t-3xl border-t border-emerald-400/45 p-5 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] text-center space-y-3 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          entered ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="w-10 h-1 rounded-full bg-slate-500/70 mx-auto" />
        <div className="flex justify-center pt-1 relative">
          <div
            className="pointer-events-none absolute inset-0 mx-auto w-28 h-28 rounded-full blur-2xl opacity-50"
            style={{ background: 'radial-gradient(circle, #10B981 0%, transparent 72%)' }}
          />
          <RealisticLootBoxModel tier="paper" className="relative w-24 h-24" />
        </div>
        <h3 className="font-display font-black text-2xl text-embossed-gold leading-none">
          DAILY SUPPLY RELIC
        </h3>
        <p className="text-xs font-semibold text-slate-300">
          Today&apos;s free 24h Supply Relic has been claimed! Opens again with 12–28 Gems, 1–2 Relic Shards, and a 0.4% Ultra-Rare Hero/Pet drop.
        </p>
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-900 border border-amber-300/40 text-xs font-black text-amber-200 tabular-nums">
          NEXT RELIC IN {formatCountdown(remainingMs)}
        </div>
        <button
          type="button"
          onClick={() => {
            sfx.click();
            onClose();
          }}
          className="btn-gold-glow w-full py-2.5 rounded-2xl text-base"
        >
          CLOSE
        </button>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
};
