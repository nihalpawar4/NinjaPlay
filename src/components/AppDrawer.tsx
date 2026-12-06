import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { PlayerProgress, ThemeId } from '../types/game';
import { AvatarSvg } from '../assets/svg/AnimalAvatars';
import {
  ChestIcon,
  CrownIcon,
  GemIcon,
  MapCompassIcon,
  QuestScrollIcon,
  SoundIcon,
  SpinWheelIcon,
  StarIcon,
  StreakCalendarIcon,
  TrophyIcon,
} from '../assets/svg/Icons';
import {
  getPlayPassShortBadgeLabel,
  hasGoldPassCrest,
  isPlayPassActive,
} from '../services/playPassService';
import { PlayPassCrestBadge } from './PlayPassModal';
import { THEME_CATALOG } from '../theme/ThemeProvider';
import { useGameContext } from '../context/GameContext';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useControlModePreference } from '../hooks/useGameTouchControls';
import {
  canClaimDailyBox,
  canClaimStreakToday,
  formatCountdown,
  getDailyBoxCooldownRemainingMs,
  getNinjaRank,
  getSpinCooldownRemainingMs,
  getTotalStars,
} from '../engine/rewardsEngine';
import { sfx } from '../utils/sfx';

const THEME_SHORT_LABELS: Record<ThemeId, string> = {
  'sunlit-courtyard': 'Courtyard',
  'emerald-jungle': 'Jungle',
  'twilight-lanterns': 'Twilight',
  'obsidian-stealth': 'Obsidian',
};

export const AppDrawer: React.FC<{
  progress: PlayerProgress;
  onClose: () => void;
  onOpenStreakSheet: () => void;
  onTriggerDailyBox: () => void;
  onOpenDailySpin: () => void;
  onOpenQuestsSheet: () => void;
  onOpenWorldMap: () => void;
  onOpenShopThemes?: () => void;
  onOpenInstallApp?: () => void;
  onOpenLandingPage?: () => void;
  onOpenPlayPass?: () => void;
  onToggleSound: () => void;
  onSignOut?: () => void;
}> = ({
  progress,
  onClose,
  onOpenStreakSheet,
  onTriggerDailyBox,
  onOpenDailySpin,
  onOpenQuestsSheet,
  onOpenWorldMap,
  onOpenShopThemes,
  onOpenInstallApp,
  onOpenLandingPage,
  onOpenPlayPass,
  onToggleSound,
  onSignOut,
}) => {
  const { setActiveTheme } = useGameContext();
  const { isStandalone, installLabel } = usePwaInstall();
  const [controlMode, setControlMode] = useControlModePreference();
  const [entered, setEntered] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [spinCooldownMs, setSpinCooldownMs] = useState(() =>
    getSpinCooldownRemainingMs(progress)
  );
  const [boxCooldownMs, setBoxCooldownMs] = useState(() =>
    getDailyBoxCooldownRemainingMs(progress)
  );

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setEntered(true));
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      setSpinCooldownMs(getSpinCooldownRemainingMs(progress));
      setBoxCooldownMs(getDailyBoxCooldownRemainingMs(progress));
    }, 1000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(timer);
    };
  }, [progress]);

  const passBadgeLabel = getPlayPassShortBadgeLabel(progress.playPass, nowMs);
  const passActive = isPlayPassActive(progress.playPass, nowMs);

  const streakReady = canClaimStreakToday(progress);
  const dailyBoxReady = canClaimDailyBox(progress);
  const freeSpinReady = spinCooldownMs === 0;
  const readyQuests = progress.quests.filter(
    (q) => !q.claimed && q.progress >= q.target
  ).length;
  const totalStars = getTotalStars(progress);
  const rank = getNinjaRank(totalStars);

  const runAction = (fn: () => void) => {
    sfx.click();
    onClose();
    fn();
  };

  const drawer = (
    <div className="fixed inset-0 z-[90] max-w-[430px] w-full mx-auto flex justify-end overflow-hidden">
      {/* Blurred Dimmed Backdrop */}
      <div
        onClick={() => {
          sfx.softTap();
          onClose();
        }}
        className={`absolute inset-0 bg-slate-950/75 backdrop-blur-sm transition-opacity duration-300 ${
          entered ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Spring Slide-In Right Panel */}
      <aside
        className={`relative z-10 w-[82%] max-w-[320px] h-full hud-panel rounded-l-3xl border-l border-amber-300/35 flex flex-col overflow-hidden transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          entered ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Drawer Header */}
        <div className="shrink-0 p-4 pt-[max(16px,env(safe-area-inset-top))] border-b border-white/10 bg-slate-900/60 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-12 h-12 rounded-full border-2 border-amber-300 overflow-hidden shrink-0 shadow-lg">
                <AvatarSvg avatarId={progress.avatarId} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="font-display font-black text-xl text-white leading-none truncate">
                    {progress.playerName}
                  </p>
                  {hasGoldPassCrest(progress.playPass, nowMs) && <PlayPassCrestBadge compact />}
                </div>
                <p className="text-[11px] font-extrabold text-amber-300 mt-0.5 truncate">
                  {rank.title}
                </p>
                {progress.email && (
                  <p className="text-[10px] font-semibold text-slate-400 truncate mt-0.5">
                    {progress.email}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                sfx.click();
                onClose();
              }}
              aria-label="Close drawer"
              className="w-8 h-8 rounded-full bg-slate-800 border border-slate-600 text-slate-200 font-black text-sm shrink-0 hover:border-amber-300"
            >
              X
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/90 border border-amber-300/35 flex-1 justify-center">
              <StarIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[11px] font-extrabold text-amber-200 tabular-nums whitespace-nowrap">
                {totalStars} Stars
              </span>
            </div>
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/90 border border-amber-300/25 flex-1 justify-center">
              <TrophyIcon className="w-3 h-3 shrink-0" />
              <span className="text-[11px] font-extrabold text-white tabular-nums whitespace-nowrap">
                {progress.wins} Wins
              </span>
            </div>
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/85 border border-emerald-400/45 shrink-0">
              <GemIcon className="w-3.5 h-3.5" />
              <span className="text-xs font-extrabold text-white tabular-nums">
                {progress.gems.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Scrollable Organized Action Rows */}
        <div className="flex-1 min-h-0 overflow-y-auto ninja-scroll p-3 pb-[max(24px,env(safe-area-inset-bottom))] space-y-2">
          <button
            type="button"
            onClick={() => runAction(onOpenStreakSheet)}
            className="w-full rounded-2xl bg-slate-900/80 border border-white/10 hover:border-amber-300/60 p-2.5 flex items-center justify-between gap-2 transition hover:scale-[1.01] active:scale-[0.98]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <StreakCalendarIcon className="w-7 h-7 shrink-0" />
              <span className="font-display font-bold text-base tracking-wide text-white truncate">
                7-Day Login Streak
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider shrink-0 ${
                streakReady
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {streakReady ? 'CLAIM' : `DAY ${progress.streakDay}/7`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => runAction(onTriggerDailyBox)}
            className="w-full rounded-2xl bg-slate-900/80 border border-white/10 hover:border-emerald-400/60 p-2.5 flex items-center justify-between gap-2 transition hover:scale-[1.01] active:scale-[0.98]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ChestIcon tier="jade" className="w-7 h-7 shrink-0" />
              <span className="font-display font-bold text-base tracking-wide text-white truncate">
                Daily Free Supply Box
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider shrink-0 tabular-nums ${
                dailyBoxReady
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-amber-200'
              }`}
            >
              {dailyBoxReady ? 'READY' : formatCountdown(boxCooldownMs)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => runAction(onOpenDailySpin)}
            className="w-full rounded-2xl bg-slate-900/80 border border-white/10 hover:border-amber-300/60 p-2.5 flex items-center justify-between gap-2 transition hover:scale-[1.01] active:scale-[0.98]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <SpinWheelIcon className="w-7 h-7 shrink-0" />
              <span className="font-display font-bold text-base tracking-wide text-white truncate">
                Daily Spin Wheel
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider shrink-0 tabular-nums ${
                freeSpinReady
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-amber-200'
              }`}
            >
              {freeSpinReady ? 'FREE' : formatCountdown(spinCooldownMs)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => runAction(onOpenQuestsSheet)}
            className="w-full rounded-2xl bg-slate-900/80 border border-white/10 hover:border-amber-300/60 p-2.5 flex items-center justify-between gap-2 transition hover:scale-[1.01] active:scale-[0.98]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <QuestScrollIcon className="w-7 h-7 shrink-0" />
              <span className="font-display font-bold text-base tracking-wide text-white truncate">
                Daily Quests
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider shrink-0 ${
                readyQuests > 0
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-800 text-amber-200'
              }`}
            >
              {readyQuests}/{progress.quests.length} Ready
            </span>
          </button>

          <button
            type="button"
            onClick={() => runAction(onOpenWorldMap)}
            className="w-full rounded-2xl bg-slate-900/80 border border-white/10 hover:border-sky-400/60 p-2.5 flex items-center justify-between gap-2 transition hover:scale-[1.01] active:scale-[0.98]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <MapCompassIcon className="w-7 h-7 shrink-0" />
              <span className="font-display font-bold text-base tracking-wide text-white truncate">
                World Map
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[9px] font-black text-sky-200 shrink-0">
              150 LV
            </span>
          </button>

          {onOpenPlayPass && (
            <button
              type="button"
              onClick={() => runAction(onOpenPlayPass)}
              className="w-full rounded-2xl bg-gradient-to-r from-[#2A1E0C]/90 via-slate-900/90 to-[#1F1709]/90 border border-[#DAB36C]/50 hover:border-[#FDE68A] p-2.5 flex items-center justify-between gap-2 transition hover:scale-[1.01] active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CrownIcon className="w-7 h-7 shrink-0" />
                <span className="font-display font-bold text-base tracking-wide text-[#FDE68A] truncate">
                  PLAY PASS
                </span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider shrink-0 tabular-nums ${
                  passActive
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#2A1F10] border border-[#DAB36C]/55 text-[#FDE68A]'
                }`}
              >
                {passBadgeLabel ?? '20–33% OFF'}
              </span>
            </button>
          )}

          {/* Compact 4-Pill Scenic Theme Switcher */}
          <div className="rounded-2xl bg-slate-900/80 border border-white/10 p-2.5 space-y-2">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
              Scenic Themes
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {THEME_CATALOG.map((theme) => {
                const active = progress.activeTheme === theme.id;
                const owned = progress.unlockedThemes.includes(theme.id) || theme.price === 0;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => {
                      if (!owned) {
                        setActiveTheme(theme.id);
                        if (onOpenShopThemes) {
                          onClose();
                          onOpenShopThemes();
                        }
                        return;
                      }
                      setActiveTheme(theme.id);
                    }}
                    className={`rounded-xl px-2 py-1.5 border flex items-center justify-between gap-1 text-left transition ${
                      active
                        ? 'bg-amber-500/20 border-amber-300 text-amber-100'
                        : !owned
                          ? 'bg-slate-950/50 border-slate-800 text-slate-400 hover:border-amber-300/45'
                          : 'bg-slate-950/65 border-slate-700/80 text-slate-300 hover:border-amber-300/50'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/35 shrink-0"
                        style={{ background: theme.previewSwatch }}
                      />
                      <span className="text-[10px] font-extrabold truncate">
                        {THEME_SHORT_LABELS[theme.id]}
                      </span>
                    </span>
                    {!owned && (
                      <span className="text-[9px] font-black text-amber-300/90 shrink-0 tabular-nums">
                        {theme.price >= 1000
                          ? `${(theme.price / 1000).toFixed(theme.price % 1000 === 0 ? 0 : 1)}K`
                          : theme.price}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inline Sound & Music Row */}
          <div className="rounded-2xl bg-slate-900/80 border border-white/10 p-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <SoundIcon className="w-5 h-5" muted={progress.soundMuted} />
              <span className="font-display font-bold text-base tracking-wide text-white">
                Sound &amp; Music
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleSound}
              className={`px-3 py-1 rounded-xl font-display font-black text-xs tracking-wider transition ${
                progress.soundMuted
                  ? 'bg-slate-800 border border-slate-600 text-slate-300'
                  : 'btn-emerald-glow !py-1'
              }`}
            >
              {progress.soundMuted ? 'MUTED' : 'ON'}
            </button>
          </div>

          {/* Game Controls Mode Toggle */}
          <div className="rounded-2xl bg-slate-900/80 border border-white/10 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                Game Controls
              </span>
              <span className="text-[10px] font-bold text-slate-300">
                {controlMode === 'touch' ? 'Full-Screen Touch (Default)' : 'Classic Arrow Buttons'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  setControlMode('touch');
                }}
                className={`rounded-xl px-2 py-1.5 border text-[10px] font-extrabold transition ${
                  controlMode === 'touch'
                    ? 'bg-[#DAB36C]/20 border-[#DAB36C] text-amber-100'
                    : 'bg-slate-950/65 border-slate-700/80 text-slate-300 hover:border-amber-300/50'
                }`}
              >
                Full-Screen Touch (Default)
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  setControlMode('classic');
                }}
                className={`rounded-xl px-2 py-1.5 border text-[10px] font-extrabold transition ${
                  controlMode === 'classic'
                    ? 'bg-[#DAB36C]/20 border-[#DAB36C] text-amber-100'
                    : 'bg-slate-950/65 border-slate-700/80 text-slate-300 hover:border-amber-300/50'
                }`}
              >
                Classic Arrow Buttons
              </button>
            </div>
          </div>

          {/* Install App & Web Landing Quick Actions (hidden when running standalone PWA/APK) */}
          {!isStandalone && (onOpenInstallApp || onOpenLandingPage) && (
            <div className="space-y-1.5">
              {onOpenInstallApp && (
                <button
                  type="button"
                  onClick={() => runAction(onOpenInstallApp)}
                  className="w-full rounded-2xl bg-gradient-to-r from-amber-500/20 to-emerald-500/15 border border-amber-300/45 hover:border-amber-300 p-2.5 flex items-center justify-between gap-2 transition active:scale-[0.98]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0 text-amber-300" fill="none" aria-hidden="true">
                      <rect x="3" y="4" width="18" height="13" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
                      <path d="M8 20H16M12 17V20" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                      <path d="M12 7.5V13.5M9.5 11L12 13.5L14.5 11" stroke="#34D399" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span className="font-display font-bold text-sm tracking-wide text-amber-100 truncate">
                      {installLabel}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-black shrink-0">
                    APP
                  </span>
                </button>
              )}
              {onOpenLandingPage && (
                <button
                  type="button"
                  onClick={() => runAction(onOpenLandingPage)}
                  className="w-full rounded-2xl bg-slate-900/80 border border-white/10 hover:border-amber-300/50 py-2 px-3 flex items-center justify-between text-xs font-extrabold text-slate-300 hover:text-amber-200 transition"
                >
                  <div className="text-left">
                    <span className="block">Back to Home Page</span>
                    <span className="block text-[10px] font-semibold text-slate-400">
                      Landing Page / Download
                    </span>
                  </div>
                  <span className="text-amber-300">&rarr;</span>
                </button>
              )}
            </div>
          )}

          {onSignOut && (
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onClose();
                onSignOut();
              }}
              className="w-full rounded-2xl bg-rose-950/45 border border-rose-400/45 hover:border-rose-300 py-2.5 px-3 flex items-center justify-center gap-2 text-xs font-display font-black tracking-widest text-rose-200 transition active:scale-[0.98]"
            >
              SIGN OUT
            </button>
          )}

          <p className="pt-2 text-center text-[10px] font-semibold tracking-wider text-slate-400/85">
            NinjaPlay v1.0 &bull; Built by Nihal Pawar
          </p>
        </div>
      </aside>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(drawer, document.body) : drawer;
};
