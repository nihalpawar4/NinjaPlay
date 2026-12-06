import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ActiveMatchRecovery,
  GameId,
  PlayerProgress,
  RivalModeConfig,
  RoomFormat,
  UpcomingWorldMeta,
} from '../types/game';
import { ActiveMatchRejoinBanner } from '../components/ActiveMatchRejoinBanner';
import { NinjaPlayLogo } from '../assets/svg/NinjaPlayLogo';
import { GameArtwork } from '../assets/svg/GameArtwork';
import { CheckCircleIcon, MapCompassIcon, PadlockIcon } from '../assets/svg/Icons';
import { BackRoundButton, GemsPill, OnlineCountPill } from '../components/HudChrome';
import { HowToPlayModal } from '../components/HowToPlayModal';
import { GameLaunchModal, LaunchModalTab } from '../components/GameLaunchModal';
import { useOptionalGameContext } from '../context/GameContext';
import { GAME_WORLD_BIOMES } from '../engine/levelEngine';
import { GAMES_CATALOG, UPCOMING_WORLDS } from '../games/registry';
import { backend } from '../services/backend';
import { sfx } from '../utils/sfx';

const NotifyBellSvg: React.FC<{ active?: boolean }> = ({ active }) => (
  <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" fill="none" aria-hidden="true">
    <path
      d="M10 3 C7.5 3, 5.8 4.8, 5.8 7.6 V11 L4.2 13.5 H15.8 L14.2 11 V7.6 C14.2 4.8, 12.5 3, 10 3 Z"
      fill={active ? '#FEF08A' : 'none'}
      stroke={active ? '#FEF08A' : 'currentColor'}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path
      d="M8.3 14.5 C8.6 15.6, 9.2 16.2, 10 16.2 C10.8 16.2, 11.4 15.6, 11.7 14.5"
      stroke={active ? '#FEF08A' : 'currentColor'}
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

const UpcomingStepGraphic: React.FC<{ idx: number; accent: string }> = ({ idx, accent }) => {
  if (idx === 0) {
    return (
      <svg viewBox="0 0 40 40" className="w-9 h-9 shrink-0" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="34" height="34" rx="10" fill="rgba(15,23,42,0.9)" stroke={accent} strokeWidth="1.5" strokeOpacity="0.65" />
        <circle cx="20" cy="20" r="8" stroke={accent} strokeWidth="2" />
        <path d="M20 13 V27 M13 20 H27" stroke="#FEF08A" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (idx === 1) {
    return (
      <svg viewBox="0 0 40 40" className="w-9 h-9 shrink-0" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="34" height="34" rx="10" fill="rgba(15,23,42,0.9)" stroke={accent} strokeWidth="1.5" strokeOpacity="0.65" />
        <path d="M10 26 C15 14, 24 14, 30 22" stroke="#FEF08A" strokeWidth="2" strokeLinecap="round" />
        <circle cx="30" cy="22" r="3.5" fill={accent} />
        <circle cx="10" cy="26" r="2.8" fill="#FDE047" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" className="w-9 h-9 shrink-0" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="34" height="34" rx="10" fill="rgba(15,23,42,0.9)" stroke={accent} strokeWidth="1.5" strokeOpacity="0.65" />
      <path d="M12 27 L20 11 L28 27 Z" stroke="#FDE047" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="20" cy="21.5" r="2.5" fill={accent} />
    </svg>
  );
};

export const GamesHub: React.FC<{
  progress: PlayerProgress;
  onlineCount: number;
  recoverableMatch?: ActiveMatchRecovery | null;
  rejoinBusy?: boolean;
  onRejoinActiveMatch?: (rec: ActiveMatchRecovery) => void;
  onLeaveActiveMatch?: (rec: ActiveMatchRecovery) => void;
  selectedGame: GameId;
  onSelectGame: (gameId: GameId) => void;
  onBack: () => void;
  onOpenShop: () => void;
  onOpenOnline: () => void;
  onCreateRoom: (gameId: GameId, format?: RoomFormat, level?: number) => Promise<void> | void;
  onJoinRoomCode?: (code: string) => Promise<boolean>;
  onStartSoloLevel?: (gameId: GameId, level: number) => void;
  onStartRivalDuel?: (gameId: GameId, level: number, rival: RivalModeConfig) => void;
  onPlaySoloMap: (gameId: GameId) => void;
  launcherRequest?: { gameId: GameId; mode: LaunchModalTab } | null;
  onClearLauncherRequest?: () => void;
}> = ({
  progress,
  onlineCount,
  recoverableMatch,
  rejoinBusy,
  onRejoinActiveMatch,
  onLeaveActiveMatch,
  selectedGame,
  onSelectGame,
  onBack,
  onOpenShop,
  onOpenOnline,
  onCreateRoom,
  onJoinRoomCode,
  onStartSoloLevel,
  onStartRivalDuel,
  onPlaySoloMap,
  launcherRequest,
  onClearLauncherRequest,
}) => {
  const gameCtx = useOptionalGameContext();
  const [filter, setFilter] = useState<'all' | 'solo' | 'friends'>('all');
  const [guideGameId, setGuideGameId] = useState<GameId | null>(null);
  const [launcherState, setLauncherState] = useState<{
    gameId: GameId;
    mode: LaunchModalTab;
  } | null>(null);
  const [previewWorld, setPreviewWorld] = useState<UpcomingWorldMeta | null>(null);
  const [wishlistBusyId, setWishlistBusyId] = useState<string | null>(null);
  const [localWishlist, setLocalWishlist] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!launcherRequest) return;
    setLauncherState({ gameId: launcherRequest.gameId, mode: launcherRequest.mode });
    onClearLauncherRequest?.();
  }, [launcherRequest, onClearLauncherRequest]);

  const openLauncher = (gameId: GameId, mode: LaunchModalTab = 'solo') => {
    sfx.click();
    onSelectGame(gameId);
    setLauncherState({ gameId, mode });
  };

  const isWorldNotified = (worldId: string) =>
    worldId in localWishlist ? localWishlist[worldId] : Boolean(progress.wishlist?.[worldId]);

  const handleToggleWishlist = async (world: UpcomingWorldMeta) => {
    if (wishlistBusyId === world.id) return;
    const nextVal = !isWorldNotified(world.id);
    setWishlistBusyId(world.id);
    sfx.click();
    setLocalWishlist((prev) => ({ ...prev, [world.id]: nextVal }));
    gameCtx?.updateProgress((prev) => ({
      ...prev,
      wishlist: {
        ...(prev.wishlist ?? {}),
        [world.id]: nextVal,
      },
    }));
    await backend.setWishlistNotify(world.id, nextVal).catch(() => {});
    setWishlistBusyId(null);
  };

  const filteredGames = GAMES_CATALOG.filter((g) => {
    if (filter === 'all') return true;
    if (filter === 'solo') return g.mode === 'solo' || g.mode === 'both';
    return g.mode === 'friends' || g.mode === 'both';
  });

  const featuredGame = filteredGames[0] ?? GAMES_CATALOG[0];
  const gridGames = filteredGames.slice(1);

  const renderCard = (game: (typeof GAMES_CATALOG)[number], isWide: boolean) => {
    const selected = selectedGame === game.id;
    const lv = progress.gameLevels[game.id] ?? 1;
    const biome = GAME_WORLD_BIOMES[game.id];

    return (
      <div
        key={game.id}
        role="button"
        tabIndex={0}
        onClick={() => openLauncher(game.id, 'solo')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openLauncher(game.id, 'solo');
          }
        }}
        className={`group relative overflow-hidden rounded-2xl text-left transition-all cursor-pointer ${
          isWide ? 'col-span-2 h-[142px]' : 'h-[146px]'
        } ${
          selected
            ? 'border border-[#EAB308]/85 shadow-[0_10px_24px_rgba(0,0,0,0.52)]'
            : 'border border-[#DAB36C]/35 hover:border-[#DAB36C]/80'
        }`}
      >
        <GameArtwork gameId={game.id} wide={isWide} className="absolute inset-0 w-full h-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090C14]/95 via-[#090C14]/35 to-[#090C14]/25" />

        {/* Level Badge */}
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-[#090D16]/85 border border-[#DAB36C]/45 text-[10px] font-extrabold text-amber-200 tabular-nums">
          Lv. {lv}
        </span>

        {/* Live Playable Pill */}
        <span
          className={`absolute top-2 right-2 px-2 py-0.5 rounded-lg text-[9px] font-black tracking-wider uppercase ${
            game.playablePhase === 1
              ? 'bg-emerald-700/95 text-white border border-emerald-300/35'
              : 'bg-slate-900/85 text-slate-300 border border-white/15'
          }`}
        >
          {game.playablePhase === 1 ? 'PLAYABLE' : 'PHASE 5'}
        </span>

        {/* Clean Title + Crisp Studio Action Bar (PLAY | MAP | ?) */}
        <div className="absolute inset-x-0 bottom-0 p-2 flex flex-col gap-1.5">
          <div className="min-w-0">
            <p className="font-display font-black text-[15px] tracking-wide text-white text-embossed-white uppercase leading-none truncate">
              {game.name}
            </p>
            <p className="text-[9px] font-bold tracking-[0.14em] text-[#DAB36C]/85 uppercase truncate mt-0.5">
              {biome.subtitle}
            </p>
          </div>

          <div
            className="flex items-center gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => openLauncher(game.id, 'solo')}
              className="btn-gold-glow flex-1 !py-1.5 px-2.5 rounded-xl text-xs tracking-[0.08em]"
            >
              PLAY
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onSelectGame(game.id);
                onPlaySoloMap(game.id);
              }}
              aria-label={`Open ${game.name} World Map`}
              title="World Map"
              className="h-7 px-2 rounded-xl bg-gradient-to-b from-[#3A2C1D] to-[#1D150D] border border-[#DAB36C]/55 flex items-center justify-center gap-1 text-[10px] font-display font-black tracking-wider text-[#FDE68A] hover:border-[#FDE68A] transition shrink-0"
            >
              <MapCompassIcon className="w-3.5 h-3.5" />
              {isWide && <span>MAP</span>}
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.click();
                setGuideGameId(game.id);
              }}
              aria-label={`How to play ${game.name}`}
              title="How to Play"
              className="w-7 h-7 rounded-xl bg-gradient-to-b from-[#3A2C1D] to-[#1D150D] border border-[#DAB36C]/55 flex items-center justify-center font-display font-black text-xs text-[#FDE68A] hover:border-[#FDE68A] transition shrink-0"
            >
              ?
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="relative flex flex-col justify-between h-full w-full px-3 pt-2.5 pb-[104px] overflow-hidden">
      {/* Header */}
      <div className="relative z-20 flex items-center justify-between gap-2">
        <BackRoundButton onClick={onBack} />
        <div className="flex items-center gap-1.5">
          <NinjaPlayLogo className="w-9 h-9" />
          <span className="font-display font-black text-2xl tracking-wide text-embossed-gold">
            NINJAPLAY
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <GemsPill gems={progress.gems} onAddClick={onOpenShop} />
          <OnlineCountPill count={onlineCount} onClick={onOpenOnline} />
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

      {/* Filter Bar */}
      <div className="relative z-20 mt-2 flex justify-center">
        <div className="hud-panel inline-flex items-center gap-1 rounded-full p-1">
          {(
            [
              { id: 'all', label: 'ALL GAMES' },
              { id: 'solo', label: 'SOLO' },
              { id: 'friends', label: 'FRIENDS' },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  sfx.softTap();
                  setFilter(f.id);
                }}
                className={`px-4 py-1 rounded-full font-display font-extrabold text-sm tracking-wider transition ${
                  active
                    ? 'btn-gold-glow !py-1'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Games Grid Container (5 Live Worlds + 5 Upcoming Adventure Worlds) */}
      <div className="relative z-10 flex-1 my-2 hud-panel rounded-3xl p-2.5 overflow-y-auto ninja-scroll space-y-3.5">
        <div className="grid grid-cols-2 gap-2.5">
          {featuredGame && renderCard(featuredGame, true)}
          {gridGames.map((g) => renderCard(g, false))}
        </div>

        {/* Ornate Gold Section Divider */}
        <div className="flex items-center gap-2 pt-1">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-amber-300/45 to-amber-300/45" />
          <span className="font-display font-black text-[11px] tracking-[0.18em] text-amber-200 uppercase whitespace-nowrap">
            UPCOMING WORLDS &bull; COMING SOON
          </span>
          <div className="h-px flex-1 bg-gradient-to-l from-transparent via-amber-300/45 to-amber-300/45" />
        </div>

        {/* 5 Upcoming Adventure Worlds */}
        <div className="space-y-2.5 pb-1">
          {UPCOMING_WORLDS.map((world) => {
            const notified = isWorldNotified(world.id);
            return (
              <div
                key={world.id}
                className="relative overflow-hidden rounded-2xl bg-slate-950/88 border border-amber-300/35 hover:border-amber-300/70 transition shadow-lg"
              >
                {/* Studio Artwork Banner */}
                <div className="relative h-28 w-full overflow-hidden">
                  <img
                    src={world.bannerImage}
                    alt={world.name}
                    className="w-full h-full object-cover opacity-90"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/25 to-slate-950/35" />

                  {/* Genre Pill Top-Left */}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-slate-950/85 border border-white/15 text-[10px] font-extrabold text-sky-200 tracking-wide">
                    {world.genre}
                  </span>

                  {/* Amber Padlock COMING SOON Pill Top-Right */}
                  <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-400/95 text-slate-950 font-display font-black text-[9.5px] tracking-wider uppercase shadow">
                    <PadlockIcon className="w-3 h-3 text-slate-950" />
                    COMING SOON
                  </span>

                  <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2">
                    <p className="font-display font-black text-base tracking-wide text-white text-embossed-white uppercase leading-none truncate">
                      {world.name}
                    </p>
                    {notified && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/60 text-[9px] font-black text-emerald-200 shrink-0">
                        <CheckCircleIcon className="w-3 h-3" />
                        NOTIFY ON
                      </span>
                    )}
                  </div>
                </div>

                {/* Concise Synopsis & Preview Action */}
                <div className="p-2.5 flex items-center justify-between gap-2.5 bg-slate-950/90">
                  <p className="text-[11px] text-slate-300 leading-snug line-clamp-2 flex-1">
                    {world.tagline}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      setPreviewWorld(world);
                    }}
                    className="btn-gold-glow !py-1.5 px-3.5 rounded-xl text-xs tracking-wider shrink-0"
                  >
                    PREVIEW
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Studio Launch Bar */}
      <div className="relative z-20 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => openLauncher(selectedGame, 'room')}
          className="py-2.5 rounded-2xl bg-gradient-to-b from-[#3A2C1D] to-[#1D150D] border border-[#DAB36C]/55 font-display font-black text-base tracking-wider text-[#FDE68A] hover:border-[#FDE68A] transition shadow-[0_6px_16px_rgba(0,0,0,0.45)]"
        >
          TEAM ROOM
        </button>
        <button
          type="button"
          onClick={() => openLauncher(selectedGame, 'solo')}
          className="btn-gold-glow py-2.5 rounded-2xl text-lg tracking-wider"
        >
          PLAY NOW
        </button>
      </div>

      {guideGameId && (
        <HowToPlayModal gameId={guideGameId} onClose={() => setGuideGameId(null)} />
      )}

      {launcherState && (
        <GameLaunchModal
          isOpen={true}
          gameId={launcherState.gameId}
          initialMode={launcherState.mode}
          progress={progress}
          onClose={() => setLauncherState(null)}
          onStartSolo={(gid, lv) => {
            if (onStartSoloLevel) onStartSoloLevel(gid, lv);
            else onPlaySoloMap(gid);
          }}
          onStartRival={(gid, lv, rival) => {
            if (onStartRivalDuel) onStartRivalDuel(gid, lv, rival);
            else onPlaySoloMap(gid);
          }}
          onCreateRoom={async (gid, fmt, lv) => {
            await onCreateRoom(gid, fmt, lv);
          }}
          onJoinRoom={async (code) => {
            if (onJoinRoomCode) return onJoinRoomCode(code);
            return false;
          }}
          onOpenWorldMap={(gid) => onPlaySoloMap(gid)}
        />
      )}

      {/* Portaled Upcoming World Preview Sheet (z-[90] strictly above BottomNav) */}
      {previewWorld &&
        createPortal(
          <div className="fixed inset-0 z-[90] max-w-[430px] w-full mx-auto flex items-end sm:items-center justify-center bg-black/82 backdrop-blur-md p-3 pb-[max(24px,env(safe-area-inset-bottom))]">
            <div className="hud-panel w-full max-w-[390px] max-h-[85dvh] rounded-3xl border border-amber-300/45 overflow-hidden flex flex-col animate-pop-in">
              {/* Banner Header */}
              <div className="relative h-40 w-full shrink-0 overflow-hidden">
                <img
                  src={previewWorld.bannerImage}
                  alt={previewWorld.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-black/30" />

                <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-slate-950/85 border border-white/20 text-[10px] font-extrabold text-sky-200 tracking-wide">
                  {previewWorld.genre}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    sfx.click();
                    setPreviewWorld(null);
                  }}
                  aria-label="Close preview"
                  className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-950/85 border border-slate-500 text-xs font-black text-white hover:border-amber-300"
                >
                  X
                </button>

                <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                  <div>
                    <h2 className="font-display font-black text-2xl leading-none text-embossed-gold uppercase">
                      {previewWorld.name}
                    </h2>
                    <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-amber-400/95 text-slate-950 font-display font-black text-[9px] tracking-widest uppercase">
                      <PadlockIcon className="w-2.5 h-2.5 text-slate-950" />
                      COMING SOON
                    </span>
                  </div>
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto ninja-scroll p-4 space-y-3">
                <p className="text-xs text-slate-200 leading-relaxed">
                  {previewWorld.tagline}
                </p>

                <div className="space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300">
                    3-STEP GAMEPLAY PREVIEW
                  </p>
                  {previewWorld.steps.map((step, i) => (
                    <div
                      key={step.title}
                      className="rounded-2xl bg-slate-900/90 border border-amber-300/25 p-2.5 flex items-center gap-3"
                    >
                      <UpcomingStepGraphic idx={i} accent={previewWorld.accentColor} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-black text-amber-300 tabular-nums">
                            0{i + 1}
                          </span>
                          <p className="font-display font-black text-sm text-white tracking-wide truncate">
                            {step.title}
                          </p>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                          {step.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sticky Footer: NOTIFY ME Toggle (Firebase RTDB Wishlist) + Close */}
              <div className="shrink-0 p-3.5 border-t border-white/10 bg-slate-950/95 grid grid-cols-2 gap-2.5">
                {(() => {
                  const notified = isWorldNotified(previewWorld.id);
                  const busy = wishlistBusyId === previewWorld.id;
                  return (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleWishlist(previewWorld)}
                      className={`py-2.5 px-3 rounded-2xl font-display font-black text-xs tracking-wider flex items-center justify-center gap-1.5 transition ${
                        notified
                          ? 'bg-emerald-950/60 border-2 border-emerald-500/75 text-emerald-200'
                          : 'btn-gold-glow !py-2.5 text-xs'
                      }`}
                    >
                      <NotifyBellSvg active={notified} />
                      <span>{notified ? 'NOTIFY ON' : 'NOTIFY ME'}</span>
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => {
                    sfx.click();
                    setPreviewWorld(null);
                  }}
                  className="py-2.5 px-3 rounded-2xl bg-slate-800 border border-slate-600 font-display font-black text-xs tracking-wider text-slate-100 hover:border-amber-300/60"
                >
                  BACK TO ARCADE
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
