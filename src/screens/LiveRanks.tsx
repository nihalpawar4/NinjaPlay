import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GameId, GameRoom, OnlinePlayer, PlayerProgress } from '../types/game';
import { AvatarSvg } from '../assets/svg/AnimalAvatars';
import { CheckCircleIcon, CrownIcon, GemIcon, TrophyIcon } from '../assets/svg/Icons';
import { NinjaPlayLogo } from '../assets/svg/BrandAndIcons';
import { BackRoundButton, GemsPill } from '../components/HudChrome';
import { RollingCounter } from '../components/RollingCounter';
import { useFlyingGems } from '../components/FlyingGemsOverlay';
import { getGemBalance, subscribeGemLedger } from '../services/gemLedger';
import { backend } from '../services/backend';
import { isPlayerLiveOnline } from '../services/presenceService';
import { hasGoldPassCrest } from '../services/playPassService';
import { PlayPassCrestBadge } from '../components/PlayPassModal';
import { sfx } from '../utils/sfx';

type RankFilter = 'global' | GameId;

const FILTER_CHIPS: Array<{ id: RankFilter; label: string }> = [
  { id: 'global', label: 'Global' },
  { id: 'monsoonlane', label: 'Monsoon Lane' },
  { id: 'marblerush', label: 'Marble Rush' },
  { id: 'bingo25', label: 'Bingo 25' },
  { id: 'stackstorm', label: 'Stack Storm' },
  { id: 'glowtrails', label: 'Glow Trails' },
];

const GoldLaurelHalo: React.FC = () => (
  <svg
    viewBox="0 0 92 84"
    className="pointer-events-none absolute -inset-x-3 -top-1.5 w-[calc(100%+24px)] h-[calc(100%+10px)]"
    fill="none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="podiumLaurelGrad" x1="10" y1="10" x2="82" y2="78" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="50%" stopColor="#D97706" />
        <stop offset="100%" stopColor="#78350F" />
      </linearGradient>
    </defs>
    {/* Left spray */}
    <path d="M40 77 C20 71, 10 52, 14 28 C16 19, 20 13, 25 10" stroke="url(#podiumLaurelGrad)" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M13 42 C7 38, 7 31, 15 33 C17 36, 16 40, 13 42 Z" fill="url(#podiumLaurelGrad)" />
    <path d="M16 56 C9 54, 10 46, 18 48 C20 52, 19 55, 16 56 Z" fill="url(#podiumLaurelGrad)" />
    <path d="M23 68 C16 68, 17 60, 25 61 C27 64, 26 67, 23 68 Z" fill="url(#podiumLaurelGrad)" />
    <path d="M15 27 C10 22, 13 15, 20 19 C21 23, 19 26, 15 27 Z" fill="url(#podiumLaurelGrad)" />
    {/* Right spray */}
    <path d="M52 77 C72 71, 82 52, 78 28 C76 19, 72 13, 67 10" stroke="url(#podiumLaurelGrad)" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M79 42 C85 38, 85 31, 77 33 C75 36, 76 40, 79 42 Z" fill="url(#podiumLaurelGrad)" />
    <path d="M76 56 C83 54, 82 46, 74 48 C72 52, 73 55, 76 56 Z" fill="url(#podiumLaurelGrad)" />
    <path d="M69 68 C76 68, 75 60, 67 61 C65 64, 66 67, 69 68 Z" fill="url(#podiumLaurelGrad)" />
    <path d="M77 27 C82 22, 79 15, 72 19 C71 23, 73 26, 77 27 Z" fill="url(#podiumLaurelGrad)" />
  </svg>
);

const CornerFiligree: React.FC = () => (
  <>
    <svg viewBox="0 0 18 18" className="pointer-events-none absolute top-1 left-1 w-3.5 h-3.5 opacity-80" fill="none" aria-hidden="true">
      <path d="M2 14 V5 C2 3, 3 2, 5 2 H14" stroke="#FCD34D" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="5" cy="5" r="1.4" fill="#FDE047" />
    </svg>
    <svg viewBox="0 0 18 18" className="pointer-events-none absolute top-1 right-1 w-3.5 h-3.5 opacity-80 -scale-x-100" fill="none" aria-hidden="true">
      <path d="M2 14 V5 C2 3, 3 2, 5 2 H14" stroke="#FCD34D" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="5" cy="5" r="1.4" fill="#FDE047" />
    </svg>
    <svg viewBox="0 0 18 18" className="pointer-events-none absolute bottom-1 left-1 w-3.5 h-3.5 opacity-80 -scale-y-100" fill="none" aria-hidden="true">
      <path d="M2 14 V5 C2 3, 3 2, 5 2 H14" stroke="#FCD34D" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="5" cy="5" r="1.4" fill="#FDE047" />
    </svg>
    <svg viewBox="0 0 18 18" className="pointer-events-none absolute bottom-1 right-1 w-3.5 h-3.5 opacity-80 scale-[-1]" fill="none" aria-hidden="true">
      <path d="M2 14 V5 C2 3, 3 2, 5 2 H14" stroke="#FCD34D" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="5" cy="5" r="1.4" fill="#FDE047" />
    </svg>
  </>
);

function getWinsForFilter(entry: OnlinePlayer, filter: RankFilter): number {
  if (filter === 'stackstorm') {
    return entry.stackStormWins ?? (entry.favoriteGame === 'stackstorm' ? entry.wins : 0);
  }
  if (filter === 'glowtrails') {
    return entry.glowTrailsWins ?? (entry.favoriteGame === 'glowtrails' ? entry.wins : 0);
  }
  if (filter === 'monsoonlane') {
    return entry.monsoonLaneWins ?? (entry.favoriteGame === 'monsoonlane' ? entry.wins : 0);
  }
  if (filter === 'marblerush') {
    return entry.marbleRushWins ?? (entry.favoriteGame === 'marblerush' ? entry.wins : 0);
  }
  return entry.wins;
}

export const LiveRanks: React.FC<{
  initialMode: 'online' | 'leaderboard';
  progress: PlayerProgress;
  players: OnlinePlayer[];
  onBack: () => void;
  onOpenShop: () => void;
  onInvitePlayer: (player: OnlinePlayer) => Promise<void> | void;
  onCreateRoom?: () => void;
}> = ({
  initialMode,
  progress,
  players,
  onBack,
  onOpenShop,
  onInvitePlayer,
  onCreateRoom,
}) => {
  const [tab, setTab] = useState<'online' | 'leaderboard'>(initialMode);
  const [gameFilter, setGameFilter] = useState<RankFilter>('global');
  const [inviteStatus, setInviteStatus] = useState<Record<string, 'sending' | 'invited'>>({});
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [createdRoom, setCreatedRoom] = useState<GameRoom | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const inviteTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const { pendingVisualDelta } = useFlyingGems();
  const [ledgerBalance, setLedgerBalance] = useState<number>(() => getGemBalance());

  useEffect(() => {
    setTab(initialMode);
  }, [initialMode]);

  useEffect(() => {
    return backend.subscribeLeaderboardError((err) => setLeaderboardError(err));
  }, []);

  useEffect(() => {
    setLedgerBalance(getGemBalance());
    return subscribeGemLedger((bal) => setLedgerBalance(bal));
  }, []);

  useEffect(() => {
    return () => {
      Object.values(inviteTimersRef.current).forEach((timerId) => clearTimeout(timerId));
      inviteTimersRef.current = {};
    };
  }, []);

  const liveOnlinePlayers = useMemo(() => {
    const online = players.filter((p) => isPlayerLiveOnline(p));
    return [...online].sort((a, b) => {
      const aSelf = Boolean(a.isSelf || a.id === progress.playerId);
      const bSelf = Boolean(b.isSelf || b.id === progress.playerId);
      if (aSelf !== bSelf) return aSelf ? -1 : 1;
      return (
        (b.lastActiveAt ?? 0) - (a.lastActiveAt ?? 0) ||
        b.wins - a.wins ||
        (a.name || '').localeCompare(b.name || '')
      );
    });
  }, [players, progress.playerId]);

  const trueGems = Math.max(0, Number.isFinite(ledgerBalance) ? ledgerBalance : progress.gems);
  const displayedGems = Math.max(0, trueGems - pendingVisualDelta);

  const filteredLeaderboard = useMemo(() => {
    let seenSelf = false;
    const normalized: OnlinePlayer[] = players.map((p) => {
      const isSelf = Boolean(p.isSelf || p.id === progress.playerId);
      if (!isSelf) return { ...p, isSelf: false };
      seenSelf = true;
      return {
        ...p,
        isSelf: true,
        name: progress.playerName,
        nickname: progress.playerName,
        avatarId: progress.avatarId,
        heroId: progress.equippedHero,
        petId: progress.equippedPet,
        wins: progress.wins,
        gamesPlayed: progress.totalMatches ?? p.gamesPlayed ?? 0,
        stackStormWins: progress.stackStormWins ?? p.stackStormWins ?? 0,
        glowTrailsWins: progress.glowTrailsWins ?? p.glowTrailsWins ?? 0,
        monsoonLaneWins: progress.monsoonLaneWins ?? p.monsoonLaneWins ?? 0,
        marbleRushWins: progress.marbleRushWins ?? p.marbleRushWins ?? 0,
        marbleRushBestTimeSec: progress.marbleRushBestTimeSec ?? p.marbleRushBestTimeSec,
        gems: trueGems,
        hasActivePass: hasGoldPassCrest(progress.playPass),
      };
    });

    if (!seenSelf && progress.playerId && !progress.playerId.startsWith('local_')) {
      normalized.push({
        id: progress.playerId,
        uid: progress.playerId,
        name: progress.playerName,
        nickname: progress.playerName,
        avatarId: progress.avatarId,
        heroId: progress.equippedHero,
        petId: progress.equippedPet,
        level: progress.level,
        wins: progress.wins,
        gamesPlayed: progress.totalMatches ?? 0,
        gems: trueGems,
        hasActivePass: hasGoldPassCrest(progress.playPass),
        status: 'Home Hub',
        favoriteGame: 'bingo25',
        stackStormWins: progress.stackStormWins ?? 0,
        stackStormBestHeightM: progress.stackStormBestHeightM ?? 0,
        glowTrailsWins: progress.glowTrailsWins ?? 0,
        glowTrailsBestPct: progress.glowTrailsBestPct ?? 0,
        monsoonLaneWins: progress.monsoonLaneWins ?? 0,
        monsoonLaneBestKites: progress.monsoonLaneBestKites ?? 0,
        marbleRushWins: progress.marbleRushWins ?? 0,
        marbleRushBestTimeSec: progress.marbleRushBestTimeSec,
        isSelf: true,
        lastSeen: Date.now(),
      });
    }

    const list =
      gameFilter === 'global'
        ? normalized
        : normalized.filter(
            (p) => getWinsForFilter(p, gameFilter) > 0 || p.favoriteGame === gameFilter || p.isSelf
          );

    return [...list].sort((a, b) => {
      if (gameFilter === 'stackstorm') {
        const aw = getWinsForFilter(a, 'stackstorm');
        const bw = getWinsForFilter(b, 'stackstorm');
        return (
          bw - aw ||
          (b.stackStormBestHeightM ?? 0) - (a.stackStormBestHeightM ?? 0) ||
          b.gems - a.gems ||
          (b.gamesPlayed ?? 0) - (a.gamesPlayed ?? 0) ||
          (a.name || '').localeCompare(b.name || '')
        );
      }
      if (gameFilter === 'glowtrails') {
        const aw = getWinsForFilter(a, 'glowtrails');
        const bw = getWinsForFilter(b, 'glowtrails');
        return (
          bw - aw ||
          (b.glowTrailsBestPct ?? 0) - (a.glowTrailsBestPct ?? 0) ||
          b.gems - a.gems ||
          (b.gamesPlayed ?? 0) - (a.gamesPlayed ?? 0) ||
          (a.name || '').localeCompare(b.name || '')
        );
      }
      if (gameFilter === 'monsoonlane') {
        const aw = getWinsForFilter(a, 'monsoonlane');
        const bw = getWinsForFilter(b, 'monsoonlane');
        return (
          bw - aw ||
          (b.monsoonLaneBestKites ?? 0) - (a.monsoonLaneBestKites ?? 0) ||
          b.gems - a.gems ||
          (b.gamesPlayed ?? 0) - (a.gamesPlayed ?? 0) ||
          (a.name || '').localeCompare(b.name || '')
        );
      }
      if (gameFilter === 'marblerush') {
        const aw = getWinsForFilter(a, 'marblerush');
        const bw = getWinsForFilter(b, 'marblerush');
        return (
          bw - aw ||
          (a.marbleRushBestTimeSec ?? 999) - (b.marbleRushBestTimeSec ?? 999) ||
          b.gems - a.gems ||
          (b.gamesPlayed ?? 0) - (a.gamesPlayed ?? 0) ||
          (a.name || '').localeCompare(b.name || '')
        );
      }
      return (
        b.wins - a.wins ||
        b.gems - a.gems ||
        (b.gamesPlayed ?? 0) - (a.gamesPlayed ?? 0) ||
        (a.name || '').localeCompare(b.name || '')
      );
    });
  }, [
    players,
    gameFilter,
    progress.playerId,
    progress.playerName,
    progress.avatarId,
    progress.level,
    progress.wins,
    progress.stackStormWins,
    progress.stackStormBestHeightM,
    progress.glowTrailsWins,
    progress.glowTrailsBestPct,
    progress.monsoonLaneWins,
    progress.monsoonLaneBestKites,
    progress.marbleRushWins,
    progress.marbleRushBestTimeSec,
    trueGems,
  ]);

  const topThree = filteredLeaderboard.slice(0, 3);
  const restRows = filteredLeaderboard.slice(3);
  const myIndex = filteredLeaderboard.findIndex((p) => p.isSelf || p.id === progress.playerId);
  const myRankNumber = myIndex >= 0 ? myIndex + 1 : filteredLeaderboard.length + 1;
  const selfEntry = myIndex >= 0 ? filteredLeaderboard[myIndex] : null;
  const selfMetricWins = selfEntry
    ? getWinsForFilter(selfEntry, gameFilter)
    : gameFilter === 'stackstorm'
    ? progress.stackStormWins ?? 0
    : gameFilter === 'glowtrails'
    ? progress.glowTrailsWins ?? 0
    : gameFilter === 'monsoonlane'
    ? progress.monsoonLaneWins ?? 0
    : gameFilter === 'marblerush'
    ? progress.marbleRushWins ?? 0
    : progress.wins;

  const handleQuickCreateRoom = async () => {
    if (creatingRoom) return;
    setStatusError(null);
    setCreatingRoom(true);
    sfx.click();
    try {
      if (onCreateRoom) {
        onCreateRoom();
        return;
      }
      const created = await backend.createRoom(
        progress,
        gameFilter === 'global' ? 'bingo25' : gameFilter,
        progress.gameLevels[gameFilter === 'global' ? 'bingo25' : gameFilter] ?? 1
      );
      setCreatedRoom(created);
      navigator.clipboard?.writeText(created.code).catch(() => {});
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
      sfx.win();
    } catch (err) {
      sfx.error();
      setStatusError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not create room right now.'
      );
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleInvite = async (player: OnlinePlayer) => {
    if (player.isSelf || player.id === progress.playerId) return;
    if (inviteStatus[player.id] === 'sending') return;
    setStatusError(null);
    setInviteStatus((prev) => ({ ...prev, [player.id]: 'sending' }));
    sfx.click();
    try {
      if (createdRoom) {
        await backend.sendInvite(
          progress,
          createdRoom.code,
          createdRoom.gameId,
          player.id,
          createdRoom.mode ?? (createdRoom.roomFormat === 'team_2v2' ? 'team' : 'ffa')
        );
      } else {
        await onInvitePlayer(player);
      }
      setInviteStatus((prev) => ({ ...prev, [player.id]: 'invited' }));
      if (inviteTimersRef.current[player.id]) {
        clearTimeout(inviteTimersRef.current[player.id]);
      }
      inviteTimersRef.current[player.id] = setTimeout(() => {
        setInviteStatus((prev) => {
          if (prev[player.id] !== 'invited') return prev;
          const next = { ...prev };
          delete next[player.id];
          return next;
        });
        delete inviteTimersRef.current[player.id];
      }, 4000);
    } catch (err) {
      sfx.error();
      setInviteStatus((prev) => {
        const next = { ...prev };
        delete next[player.id];
        return next;
      });
      setStatusError(
        err instanceof Error && err.message
          ? err.message
          : `Could not invite ${player.name}.`
      );
    }
  };

  return (
    <div className="relative flex flex-col h-full w-full overflow-hidden select-none">
      {/* 1. FIXED TOP HEADER & MODE CONTROLS */}
      <header className="relative z-20 shrink-0 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-2 space-y-2">
        {/* Top HUD Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BackRoundButton onClick={onBack} />
            <NinjaPlayLogo className="w-8 h-8 rounded-xl shadow-lg shrink-0" />
            <h1 className="font-display font-black text-[23px] sm:text-[26px] leading-none tracking-wide text-embossed-gold truncate">
              {tab === 'online' ? 'LIVE ONLINE' : 'LEADERBOARD'}
            </h1>
          </div>

          <GemsPill gems={trueGems} onAddClick={onOpenShop} />
        </div>

        {/* Compact Dark Frosted Live Count Pills */}
        <div className="flex justify-center items-center gap-2 -mt-0.5 flex-wrap">
          <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 bg-slate-950/88 backdrop-blur-md border border-amber-300/30 shadow-[0_4px_12px_rgba(0,0,0,0.5)]">
            <span className="inline-flex rounded-full h-2 w-2 bg-emerald-400" />
            <span className="text-[11px] font-extrabold text-amber-50 tracking-wide tabular-nums uppercase">
              {liveOnlinePlayers.length} ONLINE NOW
            </span>
          </div>
          {tab === 'leaderboard' && (
            <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 bg-slate-950/88 backdrop-blur-md border border-[#DAB36C]/35 shadow-[0_4px_12px_rgba(0,0,0,0.5)]">
              <span className="text-[11px] font-extrabold text-[#FDE68A] tracking-wide tabular-nums uppercase">
                {filteredLeaderboard.length} NINJAS RANKED
              </span>
            </div>
          )}
        </div>

        {/* Segmented Mode Switcher */}
        <div className="max-w-[310px] mx-auto w-full rounded-full bg-slate-950/90 backdrop-blur-md border border-amber-300/30 p-1 shadow-[inset_0_2px_6px_rgba(0,0,0,0.75)] grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              setTab('online');
            }}
            className={`rounded-full font-display font-black text-xs sm:text-sm tracking-wider transition-all ${
              tab === 'online'
                ? 'btn-gold-glow !py-1.5'
                : 'py-1.5 text-slate-300/90 hover:text-white'
            }`}
          >
            LIVE ONLINE
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              setTab('leaderboard');
            }}
            className={`rounded-full font-display font-black text-xs sm:text-sm tracking-wider transition-all ${
              tab === 'leaderboard'
                ? 'btn-gold-glow !py-1.5'
                : 'py-1.5 text-slate-300/90 hover:text-white'
            }`}
          >
            LEADERBOARD
          </button>
        </div>

        {/* Horizontally Scrollable Game Filter Chips (Leaderboard Tab) */}
        {tab === 'leaderboard' && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5 pb-0.5">
            {FILTER_CHIPS.map((chip) => {
              const active = gameFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    sfx.softTap();
                    setGameFilter(chip.id);
                  }}
                  className={`px-3.5 py-1 rounded-full text-[11px] font-extrabold tracking-wide whitespace-nowrap border transition-all shrink-0 ${
                    active
                      ? 'bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#B45309] text-[#2B1503] border-[#FDE68A]/80 shadow-md'
                      : 'bg-slate-950/85 backdrop-blur-md text-slate-200 border-amber-300/25 hover:border-amber-300/60'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {tab === 'online' ? (
        /* 4. MATCHING 2026 OBSIDIAN-GOLD LIVE ONLINE SUB-TAB */
        <div className="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Quick Room Banner */}
          <div className="shrink-0 px-4 pt-1 pb-2">
            <div className="rounded-2xl px-3.5 py-2.5 bg-slate-950/88 backdrop-blur-md border border-amber-300/35 shadow-[0_8px_22px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(254,243,199,0.2)] flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="font-display font-black text-sm tracking-wide text-amber-100 uppercase truncate">
                    {liveOnlinePlayers.length} Players Active Now
                  </span>
                </div>
                {createdRoom ? (
                  <p className="mt-0.5 text-[11px] font-extrabold text-emerald-300 tracking-wide">
                    Room <span className="text-amber-200">{createdRoom.code}</span> Live{' '}
                    {copiedCode ? '• Copied' : '• Tap Invite Below'}
                  </p>
                ) : (
                  <p className="mt-0.5 text-[10.5px] font-semibold text-slate-300/85 truncate">
                    Host a courtyard lobby and invite players live
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={creatingRoom}
                onClick={handleQuickCreateRoom}
                className="btn-gold-glow !py-2 px-3.5 rounded-xl text-xs tracking-wider whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {creatingRoom ? 'CREATING...' : 'CREATE ROOM'}
              </button>
            </div>
            {statusError && (
              <p className="mt-2 rounded-lg border border-rose-500/40 bg-rose-950/75 px-3 py-1.5 text-[11px] font-bold text-rose-200">
                {statusError}
              </p>
            )}
          </div>

          {/* Active Players Scrollable List */}
          <div className="flex-1 min-h-0 overflow-y-auto ninja-scroll px-4 space-y-2 pb-[110px]">
            {liveOnlinePlayers.map((p) => {
              const status = inviteStatus[p.id];
              const isSelf = Boolean(p.isSelf || p.id === progress.playerId);
              return (
                <div
                  key={p.id}
                  className={`rounded-2xl px-3.5 py-2.5 backdrop-blur-md flex items-center justify-between gap-2.5 transition ${
                    isSelf
                      ? 'bg-emerald-950/65 border border-emerald-500/60 shadow-md'
                      : 'bg-slate-950/80 border border-amber-300/20 shadow-[0_6px_16px_rgba(0,0,0,0.45)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`relative w-11 h-11 rounded-full p-[2px] shrink-0 ${
                        isSelf
                          ? 'bg-gradient-to-b from-emerald-300 to-emerald-700'
                          : 'bg-gradient-to-b from-[#FEF08A] via-[#D97706] to-[#78350F]'
                      }`}
                    >
                      <div className="w-full h-full rounded-full overflow-hidden bg-slate-900">
                        <AvatarSvg avatarId={isSelf ? progress.avatarId : p.avatarId} />
                      </div>
                      <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-slate-950" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="font-sans font-extrabold text-sm text-white truncate">
                          {isSelf ? progress.playerName : p.name}
                        </p>
                        {isSelf && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-[#2A2010] border border-[#DAB36C]/65 text-[9px] font-black tracking-wider text-[#FDE68A] uppercase">
                            YOU &bull; ONLINE
                          </span>
                        )}
                        {(isSelf ? hasGoldPassCrest(progress.playPass) : p.hasActivePass) && (
                          <PlayPassCrestBadge compact />
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1.5 mt-0.5 px-2.5 py-0.5 rounded-full bg-slate-900/90 border border-amber-300/25 text-[10px] font-bold text-emerald-300">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        {p.status}
                      </span>
                    </div>
                  </div>

                  {!isSelf && (
                    <button
                      type="button"
                      disabled={status === 'sending' || status === 'invited'}
                      onClick={() => handleInvite(p)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-display font-black tracking-wider shrink-0 transition ${
                        status === 'invited'
                          ? 'inline-flex items-center gap-1 bg-emerald-950/85 border border-emerald-500/55 text-emerald-300'
                          : status === 'sending'
                          ? 'bg-amber-400/55 text-slate-950'
                          : 'btn-gold-glow !py-1.5'
                      }`}
                    >
                      {status === 'sending' ? (
                        'SENDING...'
                      ) : status === 'invited' ? (
                        <>
                          <CheckCircleIcon className="w-3.5 h-3.5" />
                          INVITED
                        </>
                      ) : (
                        'INVITE'
                      )}
                    </button>
                  )}
                </div>
              );
            })}
            {liveOnlinePlayers.length <= 1 && (
              <div className="rounded-2xl bg-slate-950/75 border border-amber-300/25 px-3.5 py-3 text-center">
                <p className="text-[11px] font-bold text-amber-100/85">
                  Tap CREATE ROOM above and share the 6-character Room Code to play live with friends!
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* 2 & 3. ROYAL PODIUM, SCROLLABLE RANKED ROWS & STICKY YOUR RANK BAR */
        <div className="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden">
          {leaderboardError && (
            <div className="shrink-0 mx-4 mb-2 rounded-2xl border border-rose-500/45 bg-slate-950/90 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-rose-200 truncate">
                Unable to load leaderboard
              </p>
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  backend.retryLeaderboard();
                }}
                className="shrink-0 px-3 py-1 rounded-lg bg-[#2A2010] border border-[#DAB36C]/60 text-[11px] font-display font-black tracking-wider text-[#FDE68A] uppercase"
              >
                Retry
              </button>
            </div>
          )}
          {/* Scrollable Podium + #4..N List */}
          <div className="flex-1 min-h-0 overflow-y-auto ninja-scroll px-4 pb-2">
            {/* Soft Warm Radial Sunbeam Behind #1 */}
            <div className="relative">
              <div
                className="pointer-events-none absolute -top-2 inset-x-0 h-52 opacity-90"
                style={{
                  background:
                    'radial-gradient(circle at 50% 42%, rgba(251, 191, 36, 0.34) 0%, rgba(245, 158, 11, 0.1) 44%, transparent 72%)',
                }}
              />

              {/* Elevated 3-Column Sculpted Podium (#2 Left, #1 Center, #3 Right) */}
              <div className="relative z-10 grid grid-cols-3 items-end gap-2.5 pt-10 pb-3">
                {[topThree[1], topThree[0], topThree[2]].map((entry, colIdx) => {
                  if (!entry) return <div key={`empty-${colIdx}`} />;
                  const rank = colIdx === 1 ? 1 : colIdx === 0 ? 2 : 3;
                  const metricWins = getWinsForFilter(entry, gameFilter);
                  const shownGems = entry.isSelf ? displayedGems : entry.gems;

                  return (
                    <div
                      key={entry.id}
                      className={`relative rounded-2xl px-2 pt-5 pb-2.5 flex flex-col items-center text-center transition-transform duration-200 hover:-translate-y-0.5 ${
                        rank === 1
                          ? 'podium-card-gold pt-6 pb-3 -translate-y-1.5'
                          : rank === 2
                          ? 'podium-card-silver'
                          : 'podium-card-bronze'
                      }`}
                    >
                      {rank === 1 && (
                        <>
                          <CornerFiligree />
                          <div className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2">
                            <CrownIcon className="w-8 h-7 drop-shadow-[0_4px_12px_rgba(250,204,21,0.85)]" />
                          </div>
                        </>
                      )}

                      {/* Top Straddling Rank Badge (#1 Gold, #2 Silver, #3 Bronze) */}
                      <span
                        className={`absolute -top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-[1px] rounded-full font-display font-black text-[11px] leading-tight tracking-wider shadow-md ${
                          rank === 1
                            ? 'bg-gradient-to-b from-[#453014] to-[#1A1207] border border-[#FDE047] text-[#FEF08A]'
                            : rank === 2
                            ? 'bg-gradient-to-b from-[#475569] to-[#1E293B] border border-[#E2E8F0] text-slate-100'
                            : 'bg-gradient-to-b from-[#6B3E1D] to-[#2B170A] border border-[#F59E0B] text-amber-100'
                        }`}
                      >
                        #{rank}
                      </span>

                      {/* Portrait Medallion with Metallic Rim / Golden Laurel for #1 */}
                      <div className="relative mt-0.5 flex items-center justify-center">
                        {rank === 1 && <GoldLaurelHalo />}
                        <div
                          className={`relative z-10 rounded-full p-[2.5px] shadow-lg ${
                            rank === 1
                              ? 'w-[58px] h-[58px] bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#92400E] shadow-lg'
                              : rank === 2
                              ? 'w-12 h-12 bg-gradient-to-b from-[#F8FAFC] via-[#CBD5E1] to-[#64748B]'
                              : 'w-12 h-12 bg-gradient-to-b from-[#FDE68A] via-[#D97706] to-[#78350F]'
                          }`}
                        >
                          <div className="w-full h-full rounded-full overflow-hidden bg-slate-900 border border-slate-950">
                            <AvatarSvg avatarId={entry.avatarId} />
                          </div>
                          {entry.online && (
                            <span
                              title="Online now"
                              className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-slate-950"
                            />
                          )}
                        </div>
                      </div>

                      {/* Ivory Name */}
                      <div className="mt-2 flex items-center justify-center gap-1 w-full min-w-0">
                        <span
                          className={`font-sans font-extrabold text-white truncate leading-tight ${
                            rank === 1 ? 'text-[13px]' : 'text-[12px]'
                          }`}
                        >
                          {entry.name}
                        </span>
                        {entry.isSelf && (
                          <span className="shrink-0 px-1 py-[1px] rounded bg-[#2A2010] border border-[#DAB36C]/65 text-[8px] font-black tracking-wider text-[#FDE68A] uppercase">
                            YOU
                          </span>
                        )}
                        {entry.hasActivePass && <PlayPassCrestBadge compact />}
                      </div>

                      {/* Trophy SVG + Wins */}
                      <div className="mt-1 inline-flex items-center justify-center gap-1 text-[11px] font-bold text-amber-200 tabular-nums">
                        <TrophyIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{metricWins} Wins</span>
                      </div>

                      {/* Emerald Gem SVG + Balance */}
                      <div className="mt-0.5 inline-flex items-center justify-center gap-1 text-[12px] font-extrabold text-white tabular-nums">
                        <GemIcon variant="emerald" className="w-3.5 h-3.5 shrink-0" />
                        <span>{shownGems.toLocaleString()}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Obsidian Ranked Rows (#4 Onward) */}
            <div className="space-y-1.5 pt-0.5">
              {restRows.map((entry, idx) => {
                const rank = idx + 4;
                const metricWins = getWinsForFilter(entry, gameFilter);
                const shownGems = entry.isSelf ? displayedGems : entry.gems;

                return (
                  <div
                    key={entry.id}
                    className={`rounded-2xl px-3.5 py-2 backdrop-blur-md flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(0,0,0,0.45)] ${
                      entry.isSelf
                        ? 'bg-emerald-950/45 border border-emerald-400/55'
                        : 'bg-slate-950/80 border border-amber-300/20'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 text-center font-display font-black text-base text-amber-100/90 tabular-nums shrink-0">
                        {rank}
                      </span>
                      <div className="relative w-9 h-9 rounded-full p-[1.5px] bg-gradient-to-b from-[#FDE68A] via-[#C6933E] to-[#78350F] shrink-0 shadow">
                        <div className="w-full h-full rounded-full overflow-hidden bg-slate-900">
                          <AvatarSvg avatarId={entry.avatarId} />
                        </div>
                        {entry.online && (
                          <span
                            title="Online now"
                            className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-slate-950"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="font-sans font-extrabold text-[13px] text-white truncate leading-tight">
                            {entry.name}
                          </p>
                          {entry.isSelf && (
                            <span className="shrink-0 px-1.5 py-[1px] rounded bg-[#2A2010] border border-[#DAB36C]/65 text-[8.5px] font-black tracking-wider text-[#FDE68A] uppercase">
                              YOU
                            </span>
                          )}
                          {entry.hasActivePass && <PlayPassCrestBadge compact />}
                        </div>
                        <p className="text-[11px] font-semibold text-slate-300/85 tabular-nums leading-tight mt-0.5">
                          {metricWins} Wins &bull; {entry.gamesPlayed ?? 0} Matches
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <GemIcon variant="emerald" className="w-4 h-4 shrink-0" />
                      <span className="font-sans font-extrabold text-[13px] text-white tabular-nums">
                        {shownGems.toLocaleString()}
                      </span>
                      <TrophyIcon className="w-4 h-4 ml-0.5 shrink-0" />
                    </div>
                  </div>
                );
              })}
            </div>
            {filteredLeaderboard.length <= 1 && (
              <div className="rounded-2xl bg-slate-950/75 border border-amber-300/25 px-3.5 py-2.5 text-center mt-2">
                <p className="text-[11px] font-bold text-amber-100/85">
                  Play matches to climb live global NinjaPlay Firebase rankings!
                </p>
              </div>
            )}
          </div>

          {/* Sticky Pinned YOUR RANK Highlight Card (Anchored Cleanly Above BottomNav) */}
          <div className="relative z-20 shrink-0 px-4 pt-2 pb-[max(100px,calc(env(safe-area-inset-bottom)+90px))] bg-gradient-to-t from-slate-950/95 via-slate-950/80 to-transparent">
            <div className="relative rounded-2xl px-3.5 py-2.5 bg-gradient-to-r from-[#09241D]/95 via-[#0E131E] to-[#09241D]/95 backdrop-blur-md border border-emerald-500/60 shadow-[0_10px_24px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.08)] flex items-center justify-between gap-2">
              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-3 py-[1px] rounded-full bg-gradient-to-b from-[#10B981] to-[#047857] border border-emerald-200/60 text-[9.5px] font-black tracking-widest text-white uppercase shadow-md whitespace-nowrap">
                YOUR RANK
              </span>

              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-5 text-center font-display font-black text-base text-emerald-300 tabular-nums shrink-0">
                  {myRankNumber}
                </span>
                <div className="w-9 h-9 rounded-full p-[1.5px] bg-gradient-to-b from-[#FEF08A] via-[#10B981] to-[#065F46] shrink-0 shadow">
                  <div className="w-full h-full rounded-full overflow-hidden bg-slate-900">
                    <AvatarSvg avatarId={progress.avatarId} />
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="font-sans font-extrabold text-[13px] text-white truncate leading-tight">
                      {progress.playerName}
                    </p>
                    <span className="shrink-0 px-1.5 py-[1px] rounded bg-[#2A2010] border border-[#DAB36C]/65 text-[8.5px] font-black tracking-wider text-[#FDE68A] uppercase">
                      YOU
                    </span>
                    {hasGoldPassCrest(progress.playPass) && <PlayPassCrestBadge compact />}
                  </div>
                  <p className="text-[11px] font-semibold text-emerald-200/85 tabular-nums leading-tight mt-0.5">
                    {selfMetricWins} Wins &bull; {progress.totalMatches ?? 0} Matches
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <GemIcon variant="emerald" className="w-4 h-4 shrink-0" />
                <RollingCounter
                  value={displayedGems}
                  className="font-sans font-extrabold text-[13px] text-white tabular-nums"
                />
                <TrophyIcon className="w-4 h-4 ml-0.5 shrink-0" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
