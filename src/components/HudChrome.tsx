import React, { useEffect, useState } from 'react';
import { MainTabId } from '../types/game';
import {
  BackArrowIcon,
  GamesNavIcon,
  GemIcon,
  HomeNavIcon,
  OnlineNavIcon,
  RewardsNavIcon,
  SoundIcon,
  TrophyIcon,
} from '../assets/svg/Icons';
import { sfx } from '../utils/sfx';
import { RollingCounter } from './RollingCounter';
import { useFlyingGems } from './FlyingGemsOverlay';
import { getGemBalance, subscribeGemLedger } from '../services/gemLedger';

export const GemsPill: React.FC<{
  gems: number;
  onAddClick?: () => void;
}> = ({ gems, onAddClick }) => {
  const { pendingVisualDelta, walletPulseTick, spendNotification } = useFlyingGems();
  const [ledgerBalance, setLedgerBalance] = useState<number>(() => getGemBalance());
  const [pulsing, setPulsing] = useState(false);

  useEffect(() => {
    setLedgerBalance(getGemBalance());
    return subscribeGemLedger((bal) => setLedgerBalance(bal));
  }, []);

  useEffect(() => {
    if (walletPulseTick === 0) return;
    setPulsing(true);
    const t = window.setTimeout(() => setPulsing(false), 180);
    return () => window.clearTimeout(t);
  }, [walletPulseTick]);

  const trueGems = Math.max(0, Number.isFinite(ledgerBalance) ? ledgerBalance : gems);
  const displayedGems = Math.max(0, trueGems - pendingVisualDelta);

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        data-hud-control="true"
        data-gem-target="wallet"
        onClick={() => {
          sfx.click();
          onAddClick?.();
        }}
        className={`hud-panel flex items-center gap-1.5 rounded-full pl-2 pr-1 py-1 shadow-lg transition-all duration-150 ${
          pulsing
            ? 'scale-[1.08] border-emerald-400 shadow-[0_6px_16px_rgba(0,0,0,0.5)]'
            : 'hover:border-amber-300/50'
        }`}
      >
        <GemIcon className="w-5 h-5 shrink-0" />
        <RollingCounter
          value={displayedGems}
          className="font-sans font-extrabold text-sm text-white tracking-tight px-0.5"
        />
        <span className="w-6 h-6 rounded-full bg-gradient-to-b from-lime-400 to-emerald-600 border border-lime-200/70 flex items-center justify-center text-white font-black text-base leading-none shadow-[0_2px_0_#064E3B]">
          +
        </span>
      </button>

      {spendNotification && (
        <span
          key={spendNotification.id}
          className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-rose-500/95 border border-rose-200/80 text-[11px] font-black text-white shadow-[0_4px_12px_rgba(244,63,94,0.65)] whitespace-nowrap anim-spend-float z-20"
        >
          -{spendNotification.amount}
        </span>
      )}
    </div>
  );
};

export const OnlineCountPill: React.FC<{
  count: number;
  onClick?: () => void;
}> = ({ count, onClick }) => (
  <button
    type="button"
    data-hud-control="true"
    onClick={() => {
      sfx.softTap();
      onClick?.();
    }}
    className="hud-panel inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-slate-100 hover:border-emerald-400/60 transition"
  >
    <span className="relative flex h-2 w-2">
      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
    </span>
    <span className="tabular-nums">{count} Online</span>
  </button>
);

export const BackRoundButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    type="button"
    data-hud-control="true"
    onClick={() => {
      sfx.click();
      onClick();
    }}
    aria-label="Go back"
    className="w-10 h-10 rounded-full bg-gradient-to-b from-amber-500 to-amber-800 border-2 border-amber-200/75 shadow-[0_3px_0_#451A03,0_6px_12px_rgba(0,0,0,0.45)] flex items-center justify-center active:translate-y-[2px] transition"
  >
    <BackArrowIcon className="w-5 h-5" />
  </button>
);

export const PauseHudButton: React.FC<{
  onClick: () => void;
  sizeClass?: string;
  ariaLabel?: string;
}> = ({ onClick, sizeClass = 'w-8 h-8', ariaLabel = 'Pause game' }) => (
  <button
    type="button"
    data-hud-control="true"
    onClick={(e) => {
      e.stopPropagation();
      sfx.click();
      onClick();
    }}
    aria-label={ariaLabel}
    className={`rounded-full bg-gradient-to-b from-[#4B3926] via-[#2A1F14] to-[#140E08] border border-[#D9A74A]/80 text-[#FDE68A] flex items-center justify-center shadow-[0_3px_10px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(254,240,138,0.35)] hover:border-amber-200 active:scale-95 transition shrink-0 ${sizeClass}`}
  >
    <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
      <rect x="3.5" y="3" width="3" height="10" rx="1" />
      <rect x="9.5" y="3" width="3" height="10" rx="1" />
    </svg>
  </button>
);

export const SoundHudButton: React.FC<{
  muted: boolean;
  onToggle: () => void;
  sizeClass?: string;
}> = ({ muted, onToggle, sizeClass = 'w-8 h-8' }) => (
  <button
    type="button"
    data-hud-control="true"
    onClick={(e) => {
      e.stopPropagation();
      onToggle();
    }}
    aria-label={muted ? 'Unmute sound' : 'Mute sound'}
    className={`rounded-full bg-gradient-to-b from-[#4B3926] via-[#2A1F14] to-[#140E08] border border-[#D9A74A]/80 flex items-center justify-center shadow-[0_3px_10px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(254,240,138,0.35)] hover:border-amber-200 active:scale-95 transition shrink-0 ${sizeClass}`}
  >
    <SoundIcon className="w-4 h-4" muted={muted} />
  </button>
);

export const SoundToggleButton: React.FC<{
  muted: boolean;
  onToggle: () => void;
}> = ({ muted, onToggle }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
    className="hud-icon-btn w-9 h-9 rounded-xl flex items-center justify-center"
  >
    <SoundIcon className="w-4 h-4" muted={muted} />
  </button>
);

const NAV_ITEMS: Array<{ id: MainTabId; label: string }> = [
  { id: 'home', label: 'HOME' },
  { id: 'trials', label: 'TRIALS' },
  { id: 'games', label: 'GAMES' },
  { id: 'rewards', label: 'REWARDS' },
  { id: 'ranks', label: 'RANKS' },
];

export const BottomNavBar: React.FC<{
  activeTab: MainTabId;
  onSelectTab: (tab: MainTabId) => void;
  hasRewardBadge?: boolean;
}> = ({ activeTab, onSelectTab, hasRewardBadge }) => {
  const renderIcon = (id: MainTabId) => {
    switch (id) {
      case 'home':
        return <HomeNavIcon className="w-8 h-8 sm:w-9 sm:h-9" />;
      case 'games':
        return <GamesNavIcon className="w-8 h-8 sm:w-9 sm:h-9" />;
      case 'trials':
        return <OnlineNavIcon className="w-8 h-8 sm:w-9 sm:h-9" />;
      case 'rewards':
        return <RewardsNavIcon className="w-8 h-8 sm:w-9 sm:h-9" />;
      case 'ranks':
        return <TrophyIcon className="w-8 h-8 sm:w-9 sm:h-9" />;
    }
  };

  return (
    <nav className="relative z-30 shrink-0 nav-dock-2026 rounded-t-3xl px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <div className="grid grid-cols-5 gap-1">
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                sfx.click();
                onSelectTab(item.id);
              }}
              className={`group relative flex flex-col items-center justify-center py-1 rounded-2xl transition-all duration-200 ${
                active
                  ? 'bg-gradient-to-b from-amber-400/20 via-amber-500/10 to-transparent border border-amber-300/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]'
                  : 'border border-transparent opacity-80 hover:opacity-100 hover:bg-white/5'
              }`}
            >
              {active && (
                <span className="absolute -top-1.5 inset-x-3 h-[3px] rounded-full bg-gradient-to-r from-amber-200 via-amber-400 to-amber-200" />
              )}
              <div
                className={`relative transition-transform duration-200 ${
                  active ? 'scale-110 -translate-y-0.5' : 'group-hover:scale-105'
                }`}
              >
                {active && (
                  <span className="pointer-events-none absolute -inset-2 rounded-full bg-amber-400/30 blur-md" />
                )}
                <div className="relative drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]">
                  {renderIcon(item.id)}
                </div>
                {item.id === 'rewards' && hasRewardBadge && (
                  <span className="absolute -top-0.5 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 border border-white shadow" />
                )}
              </div>
              <span
                className={`mt-0.5 font-display font-extrabold text-[11px] tracking-wider transition-colors ${
                  active ? 'text-amber-300' : 'text-slate-300'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
