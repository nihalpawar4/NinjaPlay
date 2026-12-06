import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GameId, GameRoom, PlayerProgress, RoomFormat } from '../types/game';
import { GemIcon, TrophyIcon } from '../assets/svg/Icons';
import { ChestIcon, NinjaPlayLogo } from '../assets/svg/BrandAndIcons';
import { RollingCounter } from './RollingCounter';
import { GemsPill } from './HudChrome';
import { useFlyingGems } from './FlyingGemsOverlay';
import { backend } from '../services/backend';
import { getServerNow } from '../services/presenceService';
import { asArray } from '../utils/rtdbSafe';
import { getEffectiveHostUid, sortRoomPlayersDeterministically } from '../utils/playerIdentity';
import { sfx } from '../utils/sfx';

export interface MatchResultOverlayProps {
  won: boolean;
  title: string;
  subtitle: string;
  stars: number;
  gemsEarned: number;
  statLabel: string;
  statValue: string;
  statSublabel?: string;
  gameId?: GameId;
  level?: number;
  progress: PlayerProgress;
  room?: GameRoom | null;
  primaryActionLabel: string;
  onPrimaryAction: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  onPlayVsBot?: (gameId: GameId, level: number) => void;
  onCreateNewRoom?: (gameId: GameId, level: number, roomFormat?: RoomFormat) => void;
  onReturnToLobby?: (room: GameRoom) => void;
  onExitHome: () => void;
  exitHomeLabel?: string;
}

const DUST_PARTICLES = [
  { left: '16%', top: '26%', size: 4, delay: '0s' },
  { left: '82%', top: '22%', size: 3, delay: '0.4s' },
  { left: '28%', top: '42%', size: 3, delay: '0.8s' },
  { left: '72%', top: '38%', size: 4, delay: '0.25s' },
  { left: '20%', top: '66%', size: 3, delay: '1.1s' },
  { left: '84%', top: '58%', size: 3.5, delay: '0.6s' },
];

const SculptedGoldStar: React.FC<{
  filled: boolean;
  className?: string;
}> = ({ filled, className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="resStarGoldTop" x1="12" y1="6" x2="52" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFBEB" />
        <stop offset="35%" stopColor="#FDE047" />
        <stop offset="72%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#92400E" />
      </linearGradient>
      <linearGradient id="resStarDark" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#3B3022" />
        <stop offset="100%" stopColor="#16110B" />
      </linearGradient>
    </defs>
    <path
      d="M32 5 L39.8 20.9 L57.4 23.4 L44.7 35.8 L47.7 53.3 L32 45 L16.3 53.3 L19.3 35.8 L6.6 23.4 L24.2 20.9 Z"
      fill={filled ? 'url(#resStarGoldTop)' : 'url(#resStarDark)'}
      stroke={filled ? '#FEF3C7' : '#6B563A'}
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    {filled && (
      <path
        d="M32 10 L37.2 21.8 L22 25.5 Z"
        fill="#FFFFFF"
        opacity="0.32"
      />
    )}
  </svg>
);

const LaurelBranch: React.FC<{ mirror?: boolean }> = ({ mirror = false }) => (
  <svg
    viewBox="0 0 72 90"
    className={`w-14 h-[72px] shrink-0 ${mirror ? '-scale-x-100' : ''}`}
    fill="none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="laurelGold" x1="10" y1="8" x2="62" y2="82" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="50%" stopColor="#D97706" />
        <stop offset="100%" stopColor="#78350F" />
      </linearGradient>
    </defs>
    <path
      d="M58 80 C30 68, 18 42, 24 12"
      stroke="url(#laurelGold)"
      strokeWidth="3"
      strokeLinecap="round"
    />
    {[
      { d: 'M24 14 C14 14, 10 22, 20 26 C26 24, 27 18, 24 14 Z' },
      { d: 'M21 27 C10 28, 7 37, 18 41 C24 38, 25 32, 21 27 Z' },
      { d: 'M23 41 C12 44, 10 53, 21 56 C27 52, 27 46, 23 41 Z' },
      { d: 'M29 55 C19 60, 19 69, 30 70 C35 65, 34 59, 29 55 Z' },
      { d: 'M40 67 C32 74, 34 82, 45 81 C48 76, 45 70, 40 67 Z' },
      { d: 'M28 19 C34 11, 41 12, 37 22 C33 25, 29 24, 28 19 Z' },
      { d: 'M28 34 C35 27, 42 29, 38 39 C33 41, 29 39, 28 34 Z' },
      { d: 'M32 49 C39 43, 46 46, 41 55 C36 56, 32 54, 32 49 Z' },
    ].map((leaf, i) => (
      <path
        key={i}
        d={leaf.d}
        fill="url(#laurelGold)"
        stroke="#451A03"
        strokeWidth="1"
      />
    ))}
  </svg>
);

/**
 * Shared 2026 Frameless End-of-Match Victory & Defeat Overlay:
 * - Sculpted 3-star arc above bronze-and-gold laurel VICTORY crest
 * - Live top-right GemsPill wallet target receiving 350ms delayed Bezier crystal flight
 * - Three translucent obsidian-gold stat cards with highlighted center emerald GEMS EARNED pill & ZERO XP
 * - Live chapter Milestone Stars progress bar + unclipped bottom CTA stack
 */
export const MatchResultOverlay: React.FC<MatchResultOverlayProps> = ({
  won,
  title,
  subtitle,
  stars,
  gemsEarned,
  statLabel,
  statValue,
  statSublabel,
  gameId,
  level,
  progress,
  room,
  primaryActionLabel,
  onPrimaryAction,
  secondaryActionLabel,
  onSecondaryAction,
  onPlayVsBot,
  onCreateNewRoom,
  onReturnToLobby,
  onExitHome,
  exitHomeLabel = 'WORLD MAP',
}) => {
  const { triggerGemFlight, clearPendingDelta } = useFlyingGems();
  const gemPillRef = useRef<HTMLDivElement | null>(null);
  const flightTriggeredRef = useRef(false);
  const launchingRematchIdRef = useRef<string | null>(null);
  const [rematchBusy, setRematchBusy] = useState(false);
  const [localOpponentGoneFallback, setLocalOpponentGoneFallback] = useState(false);
  const [nowMs, setNowMs] = useState(() => getServerNow());

  const isMultiplayerRoom = Boolean(room?.code);
  const rematch = isMultiplayerRoom ? room?.rematch ?? null : null;
  const sortedRoomPlayers = useMemo(
    () => (room ? sortRoomPlayersDeterministically(asArray(room.players)) : []),
    [room]
  );
  const connectedHumans = useMemo(
    () =>
      sortedRoomPlayers.filter(
        (p) => p.connected !== false && !p.isBotControlled && !p.isBot
      ),
    [sortedRoomPlayers]
  );
  const effectiveHostUid = useMemo(
    () => getEffectiveHostUid(sortedRoomPlayers),
    [sortedRoomPlayers]
  );
  const myRematchResponse = rematch?.responses?.[progress.playerId];
  const acceptedHumanCount = useMemo(() => {
    if (!rematch) return 0;
    return connectedHumans.filter((p) => rematch.responses?.[p.id] === 'accepted').length;
  }, [connectedHumans, rematch]);

  useEffect(() => {
    if (!rematch || rematch.status !== 'pending' || !room?.code) return;
    setNowMs(getServerNow());
    const id = window.setInterval(() => {
      const t = getServerNow();
      setNowMs(t);
      if (t >= rematch.expiresAt) {
        window.clearInterval(id);
        void backend.respondToRematch(
          room.code,
          progress.playerId,
          progress.playerName,
          'rejected',
          'timeout'
        );
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [progress.playerId, progress.playerName, rematch, room?.code]);

  useEffect(() => {
    if (!room?.code || !rematch || rematch.status !== 'pending') return;
    if (connectedHumans.length < 2) return;
    const allAccepted = connectedHumans.every(
      (p) => rematch.responses?.[p.id] === 'accepted'
    );
    if (!allAccepted) return;
    if (progress.playerId !== effectiveHostUid) return;
    if (launchingRematchIdRef.current === rematch.requestId) return;
    launchingRematchIdRef.current = rematch.requestId;
    void backend.launchAcceptedRematch(room.code, rematch.requestId);
  }, [connectedHumans, effectiveHostUid, progress.playerId, rematch, room?.code]);

  const handleRequestRematch = async () => {
    if (!room?.code || rematchBusy) return;
    sfx.click();
    if (connectedHumans.filter((p) => p.id !== progress.playerId).length === 0) {
      setLocalOpponentGoneFallback(true);
      return;
    }
    setRematchBusy(true);
    try {
      await backend.requestRematch(room.code, {
        uid: progress.playerId,
        name: progress.playerName,
      });
    } finally {
      setRematchBusy(false);
    }
  };

  const handleAcceptRematch = async () => {
    if (!room?.code || !rematch || rematchBusy) return;
    sfx.reward();
    setRematchBusy(true);
    try {
      await backend.respondToRematch(
        room.code,
        progress.playerId,
        progress.playerName,
        'accepted'
      );
      if (connectedHumans.length >= 2) {
        const othersAccepted = connectedHumans
          .filter((p) => p.id !== progress.playerId)
          .every((p) => rematch.responses?.[p.id] === 'accepted');
        if (othersAccepted) {
          void backend.launchAcceptedRematch(room.code, rematch.requestId);
        }
      }
    } finally {
      setRematchBusy(false);
    }
  };

  const handleDeclineRematch = async () => {
    if (!room?.code || rematchBusy) return;
    sfx.click();
    setRematchBusy(true);
    try {
      await backend.respondToRematch(
        room.code,
        progress.playerId,
        progress.playerName,
        'rejected',
        'declined'
      );
    } finally {
      setRematchBusy(false);
    }
  };

  const handleCancelPendingRematch = async () => {
    if (!room?.code || rematchBusy) return;
    sfx.click();
    setRematchBusy(true);
    try {
      await backend.cancelRematch(room.code, progress.playerId, progress.playerName, false);
    } finally {
      setRematchBusy(false);
    }
  };

  const leaveCleanlyWithPendingCheck = () => {
    clearPendingDelta();
    if (room?.code && rematch?.status === 'pending') {
      void backend.cancelRematch(room.code, progress.playerId, progress.playerName, true);
    }
  };

  const launchGemFlightNow = () => {
    if (flightTriggeredRef.current || gemsEarned <= 0) return;
    flightTriggeredRef.current = true;
    const rect = gemPillRef.current?.getBoundingClientRect();
    const ox = rect ? rect.left + rect.width * 0.5 : window.innerWidth * 0.5;
    const oy = rect ? rect.top + rect.height * 0.5 : window.innerHeight * 0.52;
    triggerGemFlight(ox, oy, gemsEarned, {
      alreadyReserved: true,
      variant: won ? 'gold' : 'emerald',
    });
  };

  useEffect(() => {
    if (gemsEarned <= 0) return;
    const t = window.setTimeout(() => {
      launchGemFlightNow();
    }, 350);
    return () => {
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [won, gemsEarned]);

  useEffect(() => {
    return () => {
      clearPendingDelta();
    };
  }, [clearPendingDelta]);

  const chapterStars = useMemo(() => {
    if (gameId && level) {
      const chapterIdx = Math.floor((Math.max(1, level) - 1) / 5);
      const startLv = chapterIdx * 5 + 1;
      let sum = 0;
      for (let i = 0; i < 5; i++) {
        sum += progress.levelStars[`${gameId}:${startLv + i}`] ?? 0;
      }
      return Math.min(15, sum);
    }
    const total = Object.values(progress.levelStars ?? {}).reduce((a, b) => a + b, 0);
    if (total === 0) return 0;
    const mod = total % 15;
    return mod === 0 ? 15 : mod;
  }, [gameId, level, progress.levelStars]);

  const milestonePct = Math.min(100, Math.round((chapterStars / 15) * 100));

  const overlay = (
    <div className="pointer-events-auto fixed inset-0 z-[80] max-w-[430px] w-full mx-auto flex flex-col justify-between overflow-hidden pt-[max(14px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))] px-4 select-none">
      {/* Blurred Sunlight Courtyard Backdrop + Radial Aura */}
      <div
        className="pointer-events-none absolute inset-0 backdrop-blur-lg"
        style={{
          background: won
            ? 'radial-gradient(circle at 50% 24%, rgba(251, 191, 36, 0.28) 0%, rgba(12, 19, 30, 0.84) 48%, rgba(5, 8, 14, 0.96) 100%)'
            : 'radial-gradient(circle at 50% 26%, rgba(180, 83, 9, 0.2) 0%, rgba(11, 15, 24, 0.88) 52%, rgba(5, 7, 13, 0.97) 100%)',
        }}
      />

      {/* Ambient Temple Light Dust */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {DUST_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            style={{
              left: p.left,
              top: p.top,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDelay: p.delay,
            }}
            className="absolute rounded-full bg-amber-200/80 shadow-[0_1px_4px_rgba(253,224,71,0.4)] anim-splash-dust"
          />
        ))}
      </div>

      {/* Sunburst Rotating Rays behind Hero Crest */}
      {won && (
        <div
          className="pointer-events-none absolute top-[6%] left-1/2 -translate-x-1/2 w-[340px] h-[340px] rounded-full opacity-55"
          style={{
            background:
              'conic-gradient(from 0deg, transparent 0deg 16deg, rgba(251,191,36,0.2) 16deg 32deg, transparent 32deg 48deg, rgba(250,204,21,0.16) 48deg 64deg, transparent 64deg 80deg, rgba(251,191,36,0.2) 80deg 96deg, transparent 96deg 128deg, rgba(251,191,36,0.16) 128deg 144deg, transparent 144deg 200deg, rgba(251,191,36,0.2) 200deg 218deg, transparent 218deg 280deg, rgba(250,204,21,0.18) 280deg 298deg, transparent 298deg 360deg)',
            maskImage: 'radial-gradient(circle, black 12%, transparent 68%)',
            WebkitMaskImage: 'radial-gradient(circle, black 12%, transparent 68%)',
            animation: 'rays-rotate 26s linear infinite',
          }}
        />
      )}

      {/* TOP BAR: Logo Badge + Live Receiving GemsPill */}
      <div className="relative z-20 shrink-0 flex items-center justify-between gap-2">
        <div className="w-10 h-10 rounded-full p-1 bg-[#141A24]/90 border border-[#D9A74A]/65 shadow-lg flex items-center justify-center">
          <NinjaPlayLogo className="w-full h-full rounded-full" />
        </div>
        <GemsPill gems={progress.gems} />
      </div>

      {/* CENTERPIECE: HERO CREST + 3 OBSIDIAN STAT CARDS + MILESTONE BAR */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center gap-4 py-1">
        {/* Hero Laurel Crest + Arched 3-Star Cluster */}
        <div className="relative flex flex-col items-center text-center anim-spatial-title">
          {/* Arched 3D Gold Star Triad */}
          <div className="relative z-20 flex items-end justify-center gap-2 -mb-3">
            {[1, 2, 3].map((idx) => {
              const filled = won && stars >= idx;
              const isCenter = idx === 2;
              return (
                <div
                  key={idx}
                  className={
                    isCenter
                      ? '-translate-y-2 z-10'
                      : idx === 1
                      ? '-rotate-12 translate-y-1'
                      : 'rotate-12 translate-y-1'
                  }
                >
                  <div
                    className="anim-star-propel"
                    style={{ animationDelay: `${idx * 95}ms` }}
                  >
                    <SculptedGoldStar
                      filled={filled}
                      className={
                        isCenter
                          ? `w-14 h-14 ${
                              filled
                                ? 'drop-shadow-[0_6px_12px_rgba(0,0,0,0.6)]'
                                : 'opacity-55'
                            }`
                          : `w-11 h-11 ${
                              filled
                                ? 'drop-shadow-[0_4px_10px_rgba(0,0,0,0.55)]'
                                : 'opacity-45'
                            }`
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bronze/Gold Shield + Laurel Emblem behind Title */}
          <div className="relative flex items-center justify-center px-2">
            {won ? (
              <>
                <div className="pointer-events-none absolute -left-5 top-1 opacity-90 drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)]">
                  <LaurelBranch />
                </div>
                <div className="pointer-events-none absolute -right-5 top-1 opacity-90 drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)]">
                  <LaurelBranch mirror />
                </div>
              </>
            ) : (
              <div className="pointer-events-none absolute inset-x-4 top-2 h-14 rounded-b-3xl rounded-t-xl border border-amber-500/35 bg-gradient-to-b from-[#2A1D12]/60 to-[#110C08]/75 blur-[0.3px]" />
            )}

            <div className="relative z-10 px-6 py-2 rounded-2xl border border-[#C6933E]/55 bg-gradient-to-b from-[#2E2216]/90 via-[#19130D]/92 to-[#0F0B08]/95 shadow-[0_14px_34px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(253,224,71,0.35)]">
              <h1
                className={`font-display font-black leading-none tracking-wider uppercase ${
                  won
                    ? 'text-[42px] sm:text-[46px] text-embossed-gold'
                    : 'text-[34px] sm:text-[38px] text-amber-200 drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)]'
                }`}
              >
                {title}
              </h1>
            </div>
          </div>

          <p className="mt-2.5 text-sm font-extrabold text-amber-50/95 tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] max-w-[320px]">
            {subtitle}
          </p>
        </div>

        {/* 3 Floating Obsidian-Gold Glass Stat Pills (ZERO XP) */}
        <div
          className="w-full grid grid-cols-3 gap-2.5 anim-spatial-title"
          style={{ animationDelay: '180ms' }}
        >
          {/* Left Card: Primary Game Stat */}
          <div className="relative rounded-2xl px-2 py-2.5 bg-[#0C1320]/88 backdrop-blur-md border border-[#C6933E]/60 shadow-[0_10px_24px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(253,224,71,0.2)] flex flex-col items-center justify-center text-center">
            <span className="text-[9.5px] font-black tracking-widest text-amber-200/80 uppercase leading-tight">
              {statLabel}
            </span>
            <span className="mt-1 font-display font-black text-[22px] sm:text-2xl leading-none text-white tabular-nums">
              {statValue}
            </span>
            {statSublabel && (
              <span className="mt-1 text-[10px] font-bold text-slate-300/80 leading-none truncate max-w-full">
                {statSublabel}
              </span>
            )}
          </div>

          {/* Highlighted Center Card: GEMS EARNED */}
          <div
            ref={gemPillRef}
            onClick={launchGemFlightNow}
            className={`relative rounded-2xl px-2 py-2.5 backdrop-blur-md flex flex-col items-center justify-center text-center cursor-pointer transition-transform active:scale-95 ${
              gemsEarned > 0
                ? 'bg-gradient-to-b from-[#07362A]/95 via-[#06261E]/96 to-[#051B16]/98 border border-emerald-500/65 shadow-[0_10px_24px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(167,243,208,0.22)]'
                : 'bg-[#0E131E] border border-[rgba(218,179,108,0.24)] shadow-[0_10px_24px_rgba(0,0,0,0.5)]'
            }`}
          >
            <span
              className={`text-[9.5px] font-black tracking-widest uppercase leading-tight ${
                gemsEarned > 0 ? 'text-emerald-300' : 'text-slate-400'
              }`}
            >
              GEMS EARNED
            </span>
            <div className="mt-1 flex items-center justify-center gap-1">
              <span className="font-display font-black text-2xl leading-none text-white tabular-nums">
                +<RollingCounter value={gemsEarned} />
              </span>
              <GemIcon className="w-5 h-5 shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]" />
            </div>
            <span className="mt-1 text-[9.5px] font-bold text-emerald-200/80 leading-none">
              {gemsEarned > 0 ? 'Added to Wallet' : 'No Bonus'}
            </span>
          </div>

          {/* Right Card: TOTAL WINS */}
          <div className="relative rounded-2xl px-2 py-2.5 bg-[#0C1320]/88 backdrop-blur-md border border-[#C6933E]/60 shadow-[0_10px_24px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(253,224,71,0.2)] flex flex-col items-center justify-center text-center">
            <span className="text-[9.5px] font-black tracking-widest text-amber-200/80 uppercase leading-tight">
              TOTAL WINS
            </span>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span className="font-display font-black text-2xl leading-none text-white tabular-nums">
                <RollingCounter value={progress.wins} />
              </span>
              <TrophyIcon className="w-4 h-4 shrink-0" />
            </div>
            <span className="mt-1 text-[10px] font-bold text-amber-200/75 leading-none">
              Career Record
            </span>
          </div>
        </div>

        {/* NEXT MILESTONE Bar with Miniature 3D Chest */}
        <div
          className="w-full max-w-[350px] px-1 pt-0.5 anim-spatial-title"
          style={{ animationDelay: '250ms' }}
        >
          <div className="flex items-center justify-center mb-1.5">
            <span className="text-[11px] font-extrabold tracking-widest text-amber-100 uppercase drop-shadow">
              NEXT MILESTONE &bull; {chapterStars} / 15 STARS
            </span>
          </div>
          <div className="relative flex items-center">
            <div className="h-4 flex-1 rounded-full bg-[#090D16]/95 border border-[#C6933E]/60 p-0.5 overflow-hidden shadow-inner">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${Math.max(chapterStars > 0 ? 8 : 0, milestonePct)}%`,
                  background:
                    'linear-gradient(90deg, #B45309 0%, #F59E0B 50%, #FEF08A 100%)',
                  boxShadow: '0 0 12px rgba(250, 204, 21, 0.55)',
                }}
              />
            </div>
            <div className="-ml-3 relative z-10 shrink-0">
              <ChestIcon
                tier="gold"
                className="w-10 h-10 drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM ACTION CTA STACK (unclipped above safe inset) */}
      <div
        className="relative z-20 shrink-0 w-full space-y-2.5 anim-spatial-title"
        style={{ animationDelay: '300ms' }}
      >
        {isMultiplayerRoom && room ? (
          (() => {
            const effectiveGameId: GameId = gameId ?? room.gameId;
            const effectiveLevel = Math.max(1, level ?? room.level ?? 1);
            const showRejectedPanel =
              localOpponentGoneFallback || rematch?.status === 'rejected';

            if (showRejectedPanel) {
              const rejectReason = localOpponentGoneFallback
                ? 'left'
                : rematch?.reason ?? 'declined';
              const rejectedBy = localOpponentGoneFallback
                ? 'Opponent'
                : rematch?.rejectedByName || 'Opponent';
              const rejectTitle =
                rejectReason === 'timeout'
                  ? 'REMATCH REQUEST EXPIRED'
                  : 'REMATCH DECLINED';
              const rejectSubtitle =
                rejectReason === 'left'
                  ? `${rejectedBy} left the match`
                  : rejectReason === 'timeout'
                  ? 'Keep your streak going — play another round right away.'
                  : `${rejectedBy} declined • Keep your streak going!`;

              return (
                <div className="space-y-2">
                  <div className="rounded-2xl bg-[#0D131F]/95 border border-[#C6933E]/65 px-4 py-2.5 text-center shadow-lg">
                    <p className="font-display font-black text-xl tracking-wider text-embossed-gold uppercase leading-tight">
                      {rejectTitle}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-slate-300">
                      {rejectSubtitle}
                    </p>
                  </div>

                  <div className="cta-aura-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        sfx.click();
                        clearPendingDelta();
                        void backend.leaveRoom(room.code, progress.playerId);
                        if (onPlayVsBot) {
                          onPlayVsBot(effectiveGameId, effectiveLevel);
                        } else {
                          onExitHome();
                        }
                      }}
                      className="btn-gold-glow w-full py-3 rounded-2xl text-xl tracking-wider"
                    >
                      PLAY VS BOT
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      clearPendingDelta();
                      void backend.leaveRoom(room.code, progress.playerId);
                      if (onCreateNewRoom) {
                        onCreateNewRoom(effectiveGameId, effectiveLevel, room.roomFormat);
                      } else {
                        onExitHome();
                      }
                    }}
                    className="w-full py-2.5 rounded-2xl font-display font-black text-base tracking-wider text-amber-100 uppercase bg-gradient-to-b from-[#3A2B1D] via-[#231A11] to-[#120D08] border border-[#C6933E]/65 shadow-[0_4px_0_#0A0704] hover:border-amber-300 transition"
                  >
                    NEW ROOM &bull; INVITE
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      leaveCleanlyWithPendingCheck();
                      void backend.dismissActiveRoomRejoin(progress.playerId);
                      onExitHome();
                    }}
                    className="w-full py-2 rounded-xl text-xs font-extrabold tracking-widest uppercase text-slate-300 bg-[#0D121D]/90 border border-white/10 hover:text-amber-200 hover:border-[#C6933E]/50 transition"
                  >
                    HOME
                  </button>
                </div>
              );
            }

            if (rematch?.status === 'pending') {
              const remMs = Math.max(0, rematch.expiresAt - nowMs);
              const remSec = Math.max(0, Math.ceil(remMs / 1000));
              const pct = Math.max(0, Math.min(100, Math.round((remMs / 15_000) * 100)));
              const isWaiting =
                rematch.requestedByUid === progress.playerId ||
                myRematchResponse === 'accepted';

              return (
                <div className="space-y-2">
                  <div className="rounded-2xl bg-[#0C121D]/96 border border-[#C6933E]/75 px-4 py-3 shadow-xl space-y-2">
                    <div className="text-center">
                      <p className="font-display font-black text-base tracking-wider text-[#FDE68A] uppercase">
                        {isWaiting ? 'WAITING FOR REMATCH' : 'REMATCH REQUEST'}
                      </p>
                      <p className="text-xs font-bold text-slate-200 mt-0.5">
                        {isWaiting
                          ? connectedHumans.length > 2
                            ? `Waiting for players (${acceptedHumanCount}/${connectedHumans.length} accepted)...`
                            : 'Waiting for opponent to accept...'
                          : `${rematch.requestedByName.toUpperCase()} WANTS A REMATCH!`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full bg-slate-900 border border-[#C6933E]/40 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${pct}%`,
                            background: 'linear-gradient(90deg, #9C712E, #F6D365)',
                          }}
                        />
                      </div>
                      <span className="text-[11px] font-black tabular-nums text-amber-200 w-7 text-right">
                        {remSec}s
                      </span>
                    </div>

                    {isWaiting ? (
                      <div className="grid grid-cols-2 gap-2 pt-0.5">
                        <button
                          type="button"
                          disabled={rematchBusy}
                          onClick={handleCancelPendingRematch}
                          className="py-2 rounded-xl font-display font-black text-sm tracking-wider text-slate-200 uppercase bg-[#182030] border border-white/15 hover:border-amber-300/50 transition"
                        >
                          CANCEL
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sfx.click();
                            leaveCleanlyWithPendingCheck();
                            if (onReturnToLobby) {
                              onReturnToLobby(room);
                            } else {
                              onExitHome();
                            }
                          }}
                          className="py-2 rounded-xl font-display font-black text-sm tracking-wider text-amber-100 uppercase bg-gradient-to-b from-[#3A2B1D] to-[#18120B] border border-[#C6933E]/65 hover:border-amber-300 transition"
                        >
                          BACK TO LOBBY
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 pt-0.5">
                        <button
                          type="button"
                          disabled={rematchBusy}
                          onClick={handleAcceptRematch}
                          className="btn-gold-glow py-2.5 rounded-xl text-base tracking-wider uppercase"
                        >
                          ACCEPT
                        </button>
                        <button
                          type="button"
                          disabled={rematchBusy}
                          onClick={handleDeclineRematch}
                          className="py-2.5 rounded-xl font-display font-black text-base tracking-wider text-amber-100 uppercase bg-gradient-to-b from-[#3A2B1D] via-[#231A11] to-[#120D08] border border-[#C6933E]/65 shadow-[0_4px_0_#0A0704] hover:border-amber-300 transition"
                        >
                          DECLINE
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            return (
              <div className="space-y-2.5">
                <div className="cta-aura-wrap">
                  <button
                    type="button"
                    disabled={rematchBusy}
                    onClick={handleRequestRematch}
                    className="btn-gold-glow w-full py-3.5 rounded-2xl text-2xl tracking-wider"
                  >
                    REMATCH
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      leaveCleanlyWithPendingCheck();
                      if (onReturnToLobby) {
                        onReturnToLobby(room);
                      } else {
                        onExitHome();
                      }
                    }}
                    className="py-3 rounded-2xl font-display font-black text-sm tracking-wider text-amber-100 uppercase bg-gradient-to-b from-[#3A2B1D] via-[#231A11] to-[#120D08] border border-[#C6933E]/65 shadow-[0_4px_0_#0A0704,0_8px_20px_rgba(0,0,0,0.6)] active:translate-y-0.5 hover:border-amber-300 transition"
                  >
                    BACK TO LOBBY
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      leaveCleanlyWithPendingCheck();
                      onExitHome();
                    }}
                    className="py-3 rounded-2xl font-display font-black text-sm tracking-wider text-slate-200 uppercase bg-[#0E1420]/95 border border-white/15 hover:border-amber-300/50 transition"
                  >
                    EXIT HOME
                  </button>
                </div>
              </div>
            );
          })()
        ) : (
          <>
            <div className="cta-aura-wrap">
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  clearPendingDelta();
                  onPrimaryAction();
                }}
                className="btn-gold-glow w-full py-3.5 rounded-2xl text-2xl tracking-wider"
              >
                {primaryActionLabel}
              </button>
            </div>

            <div
              className={`grid gap-2.5 ${
                secondaryActionLabel && onSecondaryAction ? 'grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {secondaryActionLabel && onSecondaryAction && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.click();
                    clearPendingDelta();
                    onSecondaryAction();
                  }}
                  className="py-3 rounded-2xl font-display font-black text-base tracking-wider text-amber-100 uppercase bg-gradient-to-b from-[#3A2B1D] via-[#231A11] to-[#120D08] border border-[#C6933E]/65 shadow-[0_4px_0_#0A0704,0_8px_20px_rgba(0,0,0,0.6)] active:translate-y-0.5 hover:border-amber-300 transition"
                >
                  {secondaryActionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  clearPendingDelta();
                  onExitHome();
                }}
                className="py-3 rounded-2xl font-display font-black text-base tracking-wider text-amber-100 uppercase bg-gradient-to-b from-[#3A2B1D] via-[#231A11] to-[#120D08] border border-[#C6933E]/65 shadow-[0_4px_0_#0A0704,0_8px_20px_rgba(0,0,0,0.6)] active:translate-y-0.5 hover:border-amber-300 transition"
              >
                {exitHomeLabel}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  const portalRoot = typeof document !== 'undefined' ? document.body : null;
  if (portalRoot) {
    return createPortal(overlay, portalRoot);
  }
  return overlay;
};
