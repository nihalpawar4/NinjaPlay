import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ActiveMatchRecovery, GameId, MainTabId, PlayerProgress } from '../types/game';
import { ActiveMatchRejoinBanner } from '../components/ActiveMatchRejoinBanner';
import { AvatarSvg } from '../assets/svg/AnimalAvatars';
import { HeroPedestalStage } from '../components/HeroPedestalStage';
import { RollingCounter } from '../components/RollingCounter';
import { GameArtwork } from '../assets/svg/GameArtwork';
import {
  CheckCircleIcon,
  FriendsIcon,
  GemIcon,
  HamburgerIcon,
  QuestScrollIcon,
  ShopAwningIcon,
  SpinWheelIcon,
  StarIcon,
  TrophyIcon,
} from '../assets/svg/Icons';
import { GemsPill, OnlineCountPill, SoundToggleButton } from '../components/HudChrome';
import { useFlyingGems } from '../components/FlyingGemsOverlay';
import { GAMES_CATALOG } from '../games/registry';
import {
  getNinjaRank,
  getSpinCooldownRemainingMs,
  getTotalStars,
} from '../engine/rewardsEngine';
import {
  getPlayPassShortBadgeLabel,
  hasGoldPassCrest,
  isPlayPassActive,
} from '../services/playPassService';
import { PlayPassCrestBadge } from '../components/PlayPassModal';
import { sfx } from '../utils/sfx';

export type ShopModalTab = 'gems' | 'heroes' | 'pets' | 'boxes' | 'themes' | 'settings';

export const HomeHub: React.FC<{
  progress: PlayerProgress;
  onlineCount: number;
  recoverableMatch?: ActiveMatchRecovery | null;
  rejoinBusy?: boolean;
  onRejoinActiveMatch?: (rec: ActiveMatchRecovery) => void;
  onLeaveActiveMatch?: (rec: ActiveMatchRecovery) => void;
  onNavigateTab: (tab: MainTabId) => void;
  onOpenOnline?: () => void;
  onOpenShop: (initialTab?: ShopModalTab) => void;
  onOpenCreateRoom: () => void;
  onQuickSelectGame: (gameId: GameId) => void;
  onClaimQuest: (questId: string) => void;
  onToggleSound: () => void;
  onOpenDailySpin?: () => void;
  onOpenDrawer?: () => void;
  onOpenQuests?: () => void;
  onOpenPlayPass?: () => void;
}> = ({
  progress,
  onlineCount,
  recoverableMatch,
  rejoinBusy,
  onRejoinActiveMatch,
  onLeaveActiveMatch,
  onNavigateTab,
  onOpenOnline,
  onOpenShop,
  onOpenCreateRoom,
  onQuickSelectGame,
  onClaimQuest,
  onToggleSound,
  onOpenDailySpin,
  onOpenDrawer,
  onOpenQuests,
  onOpenPlayPass,
}) => {
    const [showQuestsModal, setShowQuestsModal] = useState(false);
    const [passNowMs, setPassNowMs] = useState(() => Date.now());
    const { triggerGemFlight } = useFlyingGems();

    React.useEffect(() => {
      if (!isPlayPassActive(progress.playPass)) return;
      setPassNowMs(Date.now());
      const id = window.setInterval(() => setPassNowMs(Date.now()), 1000);
      return () => window.clearInterval(id);
    }, [progress.playPass]);

    const passBadgeLabel = getPlayPassShortBadgeLabel(progress.playPass, passNowMs);
    const hasPassCrest = hasGoldPassCrest(progress.playPass, passNowMs);

    const totalStars = getTotalStars(progress);
    const rank = getNinjaRank(totalStars);
    const freeSpinReady = getSpinCooldownRemainingMs(progress) === 0;
    const claimableQuests = progress.quests.filter((q) => !q.claimed && q.progress >= q.target).length;
    const uncompletedQuests = progress.quests.filter((q) => !q.claimed).length;

    return (
      <div className="relative flex flex-col justify-between h-full w-full px-3 pt-2 pb-[104px] overflow-hidden">
        {/* TOP HUD */}
        <div className="relative z-20 shrink-0 flex items-start justify-between gap-2">
          {/* Player Avatar + Stars & Wins Rank Bar */}
          <div className="flex flex-col gap-1 max-w-[54%]">
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onOpenShop('heroes');
              }}
              className="hud-panel flex items-center gap-2 rounded-2xl p-1 pr-3 text-left hover:border-amber-300/60 transition"
            >
              <div className="w-11 h-11 rounded-full border-2 border-amber-300/80 shadow-md overflow-hidden shrink-0">
                <AvatarSvg avatarId={progress.avatarId} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1 min-w-0">
                  <p className="font-sans font-extrabold text-sm text-white leading-tight truncate">
                    {progress.playerName}
                  </p>
                  {hasPassCrest && <PlayPassCrestBadge compact />}
                </div>
                <p className="text-[11px] font-bold text-amber-300 leading-tight truncate">
                  {rank.title}
                </p>
              </div>
            </button>

            <div className="hud-panel h-5 w-[166px] rounded-full bg-slate-950/90 border border-amber-300/40 px-2.5 flex items-center justify-between gap-2 shadow">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-amber-200 tabular-nums">
                <StarIcon className="w-3.5 h-3.5 shrink-0" />
                <RollingCounter value={totalStars} /> Stars
              </span>
              <span className="w-px h-2.5 bg-amber-300/25" />
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-300 tabular-nums">
                <TrophyIcon className="w-3 h-3 shrink-0" />
                {progress.wins} Wins
              </span>
            </div>

            {onOpenPlayPass && (
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  onOpenPlayPass();
                }}
                className="w-max max-w-full px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#3B2A10] via-[#1C160C] to-[#2C1F0C] border border-[#DAB36C]/60 hover:border-[#FDE68A] text-[9.5px] font-black tracking-wider text-[#FDE68A] uppercase tabular-nums shadow transition"
              >
                {passBadgeLabel ?? 'NINJAPLAY PASS'}
              </button>
            )}
          </div>

          {/* Right Wallet + Hamburger Menu + Online + Daily Spin */}
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-1.5">
              <SoundToggleButton muted={progress.soundMuted} onToggle={onToggleSound} />
              <GemsPill gems={progress.gems} onAddClick={() => onOpenShop('heroes')} />
              {onOpenDrawer && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.click();
                    onOpenDrawer();
                  }}
                  aria-label="Open menu drawer"
                  className="hud-icon-btn w-9 h-9 rounded-full flex items-center justify-center"
                >
                  <HamburgerIcon className="w-5 h-5" />
                </button>
              )}
            </div>

            <OnlineCountPill
              count={onlineCount}
              onClick={() => (onOpenOnline ? onOpenOnline() : onNavigateTab('ranks'))}
            />

            <button
              type="button"
              onClick={() => {
                sfx.click();
                if (onOpenDailySpin) {
                  onOpenDailySpin();
                } else {
                  onNavigateTab('rewards');
                }
              }}
              className="hud-panel flex items-center gap-2 rounded-2xl px-2.5 py-1.5 hover:border-amber-300/70 transition active:translate-y-0.5"
            >
              <SpinWheelIcon className={`w-9 h-9 ${freeSpinReady ? 'animate-spin' : ''}`} />
              <div className="flex flex-col items-center">
                <span className="font-display font-black text-[12px] tracking-wider text-white leading-none">
                  DAILY SPIN
                </span>
                <span
                  className={`mt-1 px-2.5 py-0.5 rounded-full text-[9px] font-black tracking-wider ${freeSpinReady
                    ? 'bg-gradient-to-b from-lime-400 to-emerald-600 text-white shadow-[0_2px_8px_rgba(0,0,0,0.45)] border border-lime-200/40'
                    : 'bg-slate-800 text-amber-200 border border-slate-600'
                    }`}
                >
                  {freeSpinReady ? 'FREE' : 'OPEN'}
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* ACTIVE MATCH REJOIN BANNER */}
        {recoverableMatch && onRejoinActiveMatch && onLeaveActiveMatch && (
          <ActiveMatchRejoinBanner
            recovery={recoverableMatch}
            busy={rejoinBusy}
            onRejoin={onRejoinActiveMatch}
            onLeave={onLeaveActiveMatch}
          />
        )}

        {/* MIDDLE STAGE: CLEAN DECLUTTERED RAILS + 360° HERO & LIFELIKE PET PEDESTAL */}
        <div className="relative z-10 flex-1 min-h-0 flex items-center justify-between my-0.5">
          {/* Left Vertical Rail (Shop shortcut) */}
          <div className="flex flex-col gap-2 sm:gap-2.5 z-30 shrink-0">
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onOpenShop('heroes');
              }}
              className="hud-icon-btn w-[56px] sm:w-[60px] h-[60px] sm:h-[64px] py-1 rounded-2xl flex flex-col items-center justify-center gap-0.5"
            >
              <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 border-2 border-white text-[10px] font-black flex items-center justify-center shadow z-10">
                6
              </span>
              <ShopAwningIcon className="w-8 h-8 sm:w-9 sm:h-9" />
              <span className="font-display font-extrabold text-[9.5px] sm:text-[10px] leading-none tracking-wider text-slate-100">
                SHOP
              </span>
            </button>
          </div>

          {/* Center 360° Hand-Rotatable 3D Hero + Full-Body Jumping Pet + Treasure Chest */}
          <div className="flex-1 min-w-0 h-full relative flex items-end justify-center">
            <HeroPedestalStage
              heroId={progress.equippedHero}
              petId={progress.equippedPet}
              activeTheme={progress.activeTheme}
              onChestTap={() => onNavigateTab('rewards')}
            />
          </div>

          {/* Right Vertical Rail (Quest & Friend shortcuts) */}
          <div className="flex flex-col gap-2 sm:gap-2.5 z-30 shrink-0">
            <button
              type="button"
              onClick={() => {
                sfx.click();
                if (onOpenQuests) {
                  onOpenQuests();
                } else {
                  setShowQuestsModal(true);
                }
              }}
              className="hud-icon-btn w-[56px] sm:w-[60px] h-[60px] sm:h-[64px] py-1 rounded-2xl flex flex-col items-center justify-center gap-0.5"
            >
              {uncompletedQuests > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 border-2 border-white text-[10px] font-black flex items-center justify-center shadow z-10">
                  {claimableQuests > 0 ? claimableQuests : uncompletedQuests}
                </span>
              )}
              <QuestScrollIcon className="w-8 h-8 sm:w-9 sm:h-9" />
              <span className="font-display font-extrabold text-[9.5px] sm:text-[10px] leading-none tracking-wider text-slate-100">
                QUEST
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.click();
                onOpenCreateRoom();
              }}
              className="hud-icon-btn w-[56px] sm:w-[60px] h-[60px] sm:h-[64px] py-1 rounded-2xl flex flex-col items-center justify-center gap-0.5"
            >
              <FriendsIcon className="w-8 h-8 sm:w-9 sm:h-9" />
              <span className="font-display font-extrabold text-[9.5px] sm:text-[10px] leading-none tracking-wider text-slate-100">
                FRIEND
              </span>
            </button>
          </div>
        </div>

        {/* QUICK 5-GAME STRIP & PRIMARY CTA */}
        <div className="relative z-20 shrink-0 space-y-2">
          <div className="hud-panel rounded-2xl px-2 py-1.5">
            <div className="grid grid-cols-5 gap-1.5">
              {GAMES_CATALOG.map((g) => {
                const isPlayable = g.playablePhase === 1;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      sfx.click();
                      onQuickSelectGame(g.id);
                    }}
                    className="group flex flex-col items-center text-center"
                  >
                    <div
                      className={`relative w-full aspect-square rounded-xl overflow-hidden border transition ${isPlayable
                        ? 'border-amber-300/75 shadow-md'
                        : 'border-white/20 group-hover:border-amber-300/60'
                        }`}
                    >
                      <GameArtwork gameId={g.id} compact />
                      {isPlayable && (
                        <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-emerald-500 text-[7px] font-black text-white shadow">
                          LIVE
                        </span>
                      )}
                    </div>
                    <span className="mt-1 text-[9px] font-bold text-slate-100 leading-tight truncate w-full drop-shadow">
                      {g.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="cta-aura-wrap">
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onNavigateTab('games');
              }}
              className="btn-gold-glow w-full py-3 rounded-2xl text-[26px] leading-none"
            >
              PLAY GAMES
            </button>
          </div>
        </div>

        {/* DAILY QUESTS MODAL (Portaled z-[90] above BottomNav) */}
        {showQuestsModal && (() => {
          const modal = (
            <div className="fixed inset-0 z-[90] max-w-[430px] w-full mx-auto flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 pb-[max(24px,env(safe-area-inset-bottom))]">
              <div className="hud-panel w-full max-w-[380px] max-h-[82dvh] flex flex-col rounded-3xl overflow-hidden animate-pop-in">
                <div className="flex items-center justify-between px-4 py-3 border-b border-amber-300/20 bg-slate-900/70 shrink-0">
                  <div className="flex items-center gap-2">
                    <QuestScrollIcon className="w-6 h-6" />
                    <h2 className="font-display font-black text-xl text-embossed-gold">
                      DAILY QUESTS
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      setShowQuestsModal(false);
                    }}
                    className="w-8 h-8 rounded-full bg-slate-800 border border-slate-600 text-slate-200 font-black text-sm"
                  >
                    X
                  </button>
                </div>
                <div className="p-3 space-y-2.5 overflow-y-auto ninja-scroll">
                  {progress.quests.map((q) => {
                    const ready = q.progress >= q.target && !q.claimed;
                    return (
                      <div
                        key={q.id}
                        className="rounded-2xl bg-slate-900/80 border border-slate-700/80 p-3 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-display font-extrabold text-base text-white leading-tight">
                            {q.title.toUpperCase()}
                          </p>
                          <p className="text-[11px] text-slate-300">{q.description}</p>
                          <div className="mt-1.5 h-2 w-full rounded-full bg-slate-950 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-lime-400 transition-all"
                              style={{ width: `${Math.min(100, (q.progress / q.target) * 100)}%` }}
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
          return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
        })()}
      </div>
    );
  };
