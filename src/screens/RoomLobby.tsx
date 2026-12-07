import React, { useEffect, useRef, useState } from 'react';
import {
  GameId,
  GameRoom,
  OnlinePlayer,
  PlayerProgress,
  RoomFormat,
  RoomTeamId,
  StackStormMode,
} from '../types/game';
import { AvatarSvg } from '../assets/svg/AnimalAvatars';
import { CheckCircleIcon, CrownIcon } from '../assets/svg/Icons';
import { BackRoundButton, GemsPill } from '../components/HudChrome';
import { HelpGuideButton, HowToPlayModal } from '../components/HowToPlayModal';
import { GAMES_CATALOG } from '../games/registry';
import { backend } from '../services/backend';
import { getServerNow, isPlayerLiveOnline } from '../services/presenceService';
import { asArray } from '../utils/rtdbSafe';
import { getPlayerIdentity, sortRoomPlayersDeterministically } from '../utils/playerIdentity';
import { sfx } from '../utils/sfx';

export const RoomLobby: React.FC<{
  progress: PlayerProgress;
  initialRoom: GameRoom | null;
  defaultGameId: GameId;
  onlinePlayers?: OnlinePlayer[];
  onBack: () => void;
  onLaunchMatch: (room: GameRoom) => void;
  onRoomActive?: (room: GameRoom) => void;
  onNotify: (msg: string) => void;
}> = ({
  progress,
  initialRoom,
  defaultGameId,
  onlinePlayers = [],
  onBack,
  onLaunchMatch,
  onRoomActive,
  onNotify,
}) => {
  const [room, setRoom] = useState<GameRoom | null>(initialRoom);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [inviteStatus, setInviteStatus] = useState<Record<string, 'sending' | 'invited'>>({});
  const [roomBusy, setRoomBusy] = useState<'create' | 'join' | 'start' | null>(null);
  const [countdownSec, setCountdownSec] = useState<number>(0);
  const [countdownProgressPct, setCountdownProgressPct] = useState<number>(0);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const inviteTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const countdownAnchorRef = useRef<{ key: string; launchAt: number } | null>(null);
  const finalizedLaunchKeyRef = useRef<string | null>(null);
  const onLaunchRef = useRef(onLaunchMatch);
  onLaunchRef.current = onLaunchMatch;
  const onRoomActiveRef = useRef(onRoomActive);
  onRoomActiveRef.current = onRoomActive;

  useEffect(() => {
    if (initialRoom && initialRoom.code !== room?.code) {
      countdownAnchorRef.current = null;
      finalizedLaunchKeyRef.current = null;
      setCountdownSec(0);
      setCountdownProgressPct(0);
      setRoom(initialRoom);
    } else if (!initialRoom && room) {
      countdownAnchorRef.current = null;
      finalizedLaunchKeyRef.current = null;
      setCountdownSec(0);
      setCountdownProgressPct(0);
      setRoom(null);
    }
  }, [initialRoom, room?.code]);

  useEffect(() => {
    if (room?.code) {
      onRoomActiveRef.current?.(room);
    }
  }, [room]);

  useEffect(() => {
    return () => {
      Object.values(inviteTimersRef.current).forEach((timerId) => clearTimeout(timerId));
      inviteTimersRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (!room?.code) return;
    if (room.status === 'waiting' || room.status === 'starting') {
      void backend.armLobbyDisconnect(room.code, progress.playerId);
    }
  }, [progress.playerId, room?.code, room?.status]);

  useEffect(() => {
    if (!room?.code) return;
    const expectedCode = room.code.toUpperCase();
    const unsub = backend.subscribeRoom(expectedCode, (updated) => {
      if (!updated || updated.code.toUpperCase() !== expectedCode) return;
      setRoom(updated);
      if (
        updated.status === 'playing' &&
        (updated.matchState ||
          updated.stackStormMatch ||
          updated.glowTrailsMatch ||
          updated.monsoonLaneMatch ||
          updated.marbleRushMatch)
      ) {
        onLaunchRef.current(updated);
      }
    });
    return unsub;
  }, [progress.playerId, room?.code]);

  // Synced 3-second countdown overlay & host atomic finalization
  useEffect(() => {
    if (!room?.code || room.status !== 'starting') {
      countdownAnchorRef.current = null;
      finalizedLaunchKeyRef.current = null;
      setCountdownSec(0);
      setCountdownProgressPct(0);
      return;
    }

    const roundKey = `${room.code}_${room.matchRound ?? 1}`;
    const hasServerLaunch = typeof room.launchAt === 'number' && room.launchAt > 0;
    if (hasServerLaunch && room.launchAt) {
      countdownAnchorRef.current = { key: roundKey, launchAt: room.launchAt };
    } else if (!countdownAnchorRef.current || countdownAnchorRef.current.key !== roundKey) {
      countdownAnchorRef.current = { key: roundKey, launchAt: getServerNow() + 3000 };
    }

    const targetLaunchAt = countdownAnchorRef.current.launchAt;
    const isHostPlayer = room.hostId === progress.playerId;

    const tick = () => {
      const remainingMs = Math.max(0, targetLaunchAt - getServerNow());
      const sec = remainingMs > 0 ? Math.min(3, Math.max(1, Math.ceil(remainingMs / 1000))) : 0;
      const elapsedPct = Math.min(100, Math.max(0, ((3000 - remainingMs) / 3000) * 100));
      setCountdownSec(sec);
      setCountdownProgressPct(elapsedPct);

      if (remainingMs <= 0 && isHostPlayer && finalizedLaunchKeyRef.current !== roundKey) {
        finalizedLaunchKeyRef.current = roundKey;
        setRoomBusy('start');
        void backend
          .finalizeCountdownStart(room.code)
          .then((started) => {
            if (started) {
              sfx.win();
              onLaunchRef.current(started);
            }
          })
          .catch((err) => {
            finalizedLaunchKeyRef.current = null;
            sfx.error();
            onNotify(
              err instanceof Error && err.message
                ? err.message
                : 'Could not start match right now. Please try again.'
            );
          })
          .finally(() => {
            setRoomBusy(null);
          });
      }
    };

    tick();
    const timerId = window.setInterval(tick, 100);
    return () => {
      window.clearInterval(timerId);
    };
  }, [room?.code, room?.status, room?.launchAt, room?.matchRound, room?.hostId, progress.playerId, onNotify]);

  const handleCreate = async () => {
    if (roomBusy) return;
    const prevCode = room?.code;
    setRoom(null);
    countdownAnchorRef.current = null;
    finalizedLaunchKeyRef.current = null;
    setRoomBusy('create');
    sfx.click();
    try {
      if (prevCode) {
        backend.clearCachedRoom(prevCode);
        void backend.leaveRoom(prevCode, progress.playerId);
      }
      const created = await backend.createRoom(
        progress,
        defaultGameId,
        progress.gameLevels[defaultGameId] ?? 1
      );
      setRoom(created);
      onNotify(`Created Room ${created.code}`);
    } catch (err) {
      sfx.error();
      onNotify(
        err instanceof Error && err.message
          ? err.message
          : 'Could not create room right now.'
      );
    } finally {
      setRoomBusy(null);
    }
  };

  const handleJoin = async () => {
    if (roomBusy) return;
    const code = joinCodeInput.trim().toUpperCase();
    if (code.length < 4) {
      sfx.error();
      onNotify('Enter a valid 6-character room code');
      return;
    }
    const prevCode = room?.code;
    setRoom(null);
    countdownAnchorRef.current = null;
    finalizedLaunchKeyRef.current = null;
    setRoomBusy('join');
    try {
      if (prevCode && prevCode !== code) {
        void backend.leaveRoom(prevCode, progress.playerId);
      }
      backend.clearCachedRoom(code);
      const joined = await backend.joinRoom(code, progress);
      if (!joined) {
        sfx.error();
        onNotify('Room not found or already ended.');
        return;
      }
      sfx.reward();
      setRoom(joined);
      onNotify(`Joined Room ${joined.code}!`);
    } catch (err) {
      sfx.error();
      onNotify(
        err instanceof Error && err.message
          ? err.message
          : `Could not join Room ${code}.`
      );
    } finally {
      setRoomBusy(null);
    }
  };

  const handleToggleRoomFormat = async (fmt: RoomFormat) => {
    if (!room || room.hostId !== progress.playerId) return;
    sfx.softTap();
    const next = await backend.setRoomFormat(room.code, fmt);
    if (next) setRoom(next);
  };

  const handleSwitchTeam = async (targetPlayerId: string, nextTeam?: RoomTeamId) => {
    if (!room) return;
    sfx.softTap();
    const updated = await backend.togglePlayerTeam(room.code, targetPlayerId, nextTeam);
    if (updated) setRoom(updated);
  };

  const handleInviteFriend = async (player: OnlinePlayer) => {
    if (!room || player.isSelf || player.id === progress.playerId) return;
    if (inviteStatus[player.id] === 'sending') return;
    setInviteStatus((prev) => ({ ...prev, [player.id]: 'sending' }));
    try {
      sfx.reward();
      await backend.sendInvite(
        progress,
        room.code,
        room.gameId,
        player.id,
        room.mode ?? (room.roomFormat === 'team_2v2' ? 'team' : 'ffa')
      );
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
      onNotify(`Invited ${player.name} to Room ${room.code}`);
    } catch (err) {
      sfx.error();
      setInviteStatus((prev) => {
        const next = { ...prev };
        delete next[player.id];
        return next;
      });
      onNotify(
        err instanceof Error && err.message
          ? err.message
          : `Could not invite ${player.name}.`
      );
    }
  };

  const handleCopy = () => {
    if (!room) return;
    sfx.softTap();
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleSelectGame = async (gameId: GameId) => {
    if (!room || room.hostId !== progress.playerId) return;
    sfx.softTap();
    await backend.updateRoom({
      ...room,
      gameId,
      gameMode: gameId === 'stackstorm' ? room.gameMode ?? 'coop' : undefined,
    });
  };

  const handleSelectStackMode = async (gameMode: StackStormMode) => {
    if (!room || room.hostId !== progress.playerId) return;
    sfx.softTap();
    await backend.updateRoom({ ...room, gameMode });
  };

  const handleToggleReady = async () => {
    if (!room) return;
    sfx.click();
    await backend.togglePlayerReady(room.code, progress.playerId);
  };

  const handleStart = async () => {
    if (!room || !isHost || roomBusy === 'start' || room.status === 'starting') return;
    const connectedPlayers = asArray(room.players).filter((p) => p.connected !== false);
    if (connectedPlayers.length < 2) {
      onNotify(`Share code ${room.code} so at least 2 players are in the lobby!`);
      return;
    }
    setRoomBusy('start');
    try {
      const countdownRoom = await backend.beginRoomCountdown(room.code);
      if (!countdownRoom) {
        sfx.error();
        onNotify('Could not start countdown right now. Please try again.');
        return;
      }
      sfx.click();
      setRoom(countdownRoom);
    } catch (err) {
      sfx.error();
      onNotify(
        err instanceof Error && err.message
          ? err.message
          : 'Could not start match right now. Please try again.'
      );
    } finally {
      setRoomBusy(null);
    }
  };

  const isHost = room?.hostId === progress.playerId;
  const connectedLobbyCount = asArray(room?.players).filter((p) => p.connected !== false).length;
  const readyCount = asArray(room?.players).filter((p) => p.ready).length;

  return (
    <div className="relative flex flex-col justify-between h-full w-full px-3 pt-2.5 pb-3 overflow-hidden">
      {/* Top Bar */}
      <div className="relative z-20 flex items-center justify-between gap-2">
        <BackRoundButton onClick={onBack} />
        <h1 className="font-display font-black text-2xl tracking-wider text-embossed-gold">
          ROOM LOBBY
        </h1>
        <div className="flex items-center gap-1.5">
          <HelpGuideButton
            onClick={() => setShowHowToPlay(true)}
            sizeClass="w-8 h-8 text-xs"
            ariaLabel="Room Game How to Play"
          />
          <GemsPill gems={progress.gems} />
        </div>
      </div>

      {!room ? (
        <div className="relative z-10 flex-1 flex flex-col justify-center gap-4 my-4">
          <div className="hud-panel rounded-3xl p-4 space-y-3 text-center">
            <h2 className="font-display font-black text-xl text-white">HOST A NEW ROOM</h2>
            <p className="text-xs text-slate-300">
              Generate a 6-character shareable code and play live synced matches over Firebase Realtime Database.
            </p>
            <button
              type="button"
              onClick={handleCreate}
              className="btn-gold-glow w-full py-3 rounded-2xl text-xl"
            >
              GENERATE ROOM CODE
            </button>
          </div>

          <div className="hud-panel rounded-3xl p-4 space-y-3">
            <h2 className="font-display font-black text-xl text-white text-center">
              JOIN WITH CODE
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6))}
                placeholder="ABC123"
                maxLength={6}
                className="flex-1 rounded-2xl bg-slate-950 border border-amber-300/35 px-4 py-2.5 text-center font-display font-black text-2xl tracking-[0.22em] text-amber-300 uppercase focus:border-amber-300 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleJoin}
                className="btn-emerald-glow px-5 py-2.5 rounded-2xl text-lg"
              >
                JOIN
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex-1 flex flex-col gap-3 my-2.5 overflow-y-auto ninja-scroll">
          {/* Room Code Banner */}
          <div className="hud-panel rounded-3xl p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                SHAREABLE ROOM CODE
              </p>
              <p className="font-display font-black text-4xl tracking-[0.22em] text-white leading-none mt-1">
                {room.code}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="btn-emerald-glow px-4 py-2 rounded-xl text-sm"
            >
              {copied ? 'COPIED' : 'COPY CODE'}
            </button>
          </div>

          {/* Game Selector */}
          <div className="hud-panel rounded-2xl p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-2">
              SELECTED GAME {isHost ? '(HOST CONTROLS)' : ''}
            </p>
            <div className="flex gap-1.5 overflow-x-auto ninja-scroll pb-1">
              {GAMES_CATALOG.map((g) => {
                const active = room.gameId === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    disabled={!isHost || room.status === 'starting'}
                    onClick={() => handleSelectGame(g.id)}
                    className={`px-3 py-1.5 rounded-xl font-display font-extrabold text-xs tracking-wider whitespace-nowrap transition ${
                      active
                        ? 'btn-gold-glow !py-1.5'
                        : 'bg-slate-900/80 border border-slate-700 text-slate-300'
                    }`}
                  >
                    {g.name.toUpperCase()}
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80">
                FORMAT
              </span>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'ffa', label: 'FREE-FOR-ALL' },
                    { id: 'team_2v2', label: 'TEAM MATCH (2v2)' },
                  ] as const
                ).map((fmt) => {
                  const active = (room.roomFormat ?? 'ffa') === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      disabled={!isHost || room.status === 'starting'}
                      onClick={() => handleToggleRoomFormat(fmt.id)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider transition ${
                        active
                          ? 'bg-amber-400 text-slate-950 shadow'
                          : 'bg-slate-900/90 border border-slate-700 text-slate-300'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            {room.gameId === 'stackstorm' && (
              <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80">
                  STACK MODE
                </span>
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: 'coop', label: 'CO-OP TEAM' },
                      { id: 'versus', label: 'VERSUS' },
                    ] as const
                  ).map((m) => {
                    const active = (room.gameMode ?? 'coop') === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={!isHost || room.status === 'starting'}
                        onClick={() => handleSelectStackMode(m.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider transition ${
                          active
                            ? 'bg-emerald-500 text-white shadow'
                            : 'bg-slate-900/90 border border-slate-700 text-slate-300'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {room.gameId === 'glowtrails' && (
              <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-lime-300/90">
                  COURTYARD SYNC
                </span>
                <span className="text-[10px] font-semibold text-slate-300">
                  Real Players Only &bull; 15Hz Live Sync
                </span>
              </div>
            )}
          </div>

          {/* Connected Players */}
          <div className="hud-panel flex-1 rounded-3xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-display font-black text-base tracking-wide text-amber-200">
                NINJAS IN LOBBY
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-xs font-extrabold text-emerald-300 tabular-nums">
                {readyCount} / {Math.max(2, asArray(room.players).length)} Ready
              </span>
            </div>

            <div className="space-y-2 flex-1">
              {(() => {
                const sortedLobbyPlayers = sortRoomPlayersDeterministically(room.players);
                const lobbyMode = room.roomFormat === 'team_2v2' ? 'team' : 'ffa';
                return sortedLobbyPlayers.map((p) => {
                  const isTeamMatch = room.roomFormat === 'team_2v2';
                  const pTeam = p.team ?? 'gold';
                  const canToggleTeam = isTeamMatch && (isHost || p.id === progress.playerId);
                  const identity = getPlayerIdentity(
                    p.id,
                    progress.playerId,
                    sortedLobbyPlayers,
                    lobbyMode
                  );
                  return (
                    <div
                      key={p.id}
                      className="rounded-2xl bg-slate-900/85 border border-slate-700/80 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-10 h-10 rounded-full border-2 overflow-hidden shrink-0"
                          style={{ borderColor: identity.colorHex }}
                        >
                          <AvatarSvg avatarId={p.avatarId} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
                              style={{ backgroundColor: identity.colorHex }}
                            />
                            <span className="font-sans font-bold text-sm text-white truncate">
                              {identity.label}
                            </span>
                            {identity.isSelf && (
                              <span className="px-1.5 py-0.5 rounded bg-[#DAB36C]/25 border border-[#DAB36C]/60 text-[9px] font-black tracking-wider text-[#FDE68A]">
                                YOU
                              </span>
                            )}
                            {p.isHost && <CrownIcon className="w-4 h-4 shrink-0" />}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-slate-400">Level {p.level}</span>
                            {isTeamMatch && (
                              <button
                                type="button"
                                disabled={!canToggleTeam}
                                onClick={() => handleSwitchTeam(p.id)}
                                className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider uppercase border ${
                                  pTeam === 'gold'
                                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                                    : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                                }`}
                              >
                                {pTeam === 'gold' ? 'TEAM GOLD' : 'TEAM EMERALD'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0">
                        {p.ready ? (
                          <CheckCircleIcon className="w-6 h-6" />
                        ) : (
                          <span className="text-xs font-bold text-slate-400">WAITING</span>
                        )}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Invite Live Online Friends from /presence */}
            {isHost &&
              onlinePlayers.some(
                (op) =>
                  isPlayerLiveOnline(op) &&
                  !op.isSelf &&
                  op.id !== progress.playerId &&
                  !asArray(room.players).some((rp) => rp.id === op.id)
              ) && (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <p className="text-[10px] font-extrabold tracking-widest text-[#DAB36C] uppercase">
                  INVITE LIVE NINJAS
                </p>
                <div className="flex gap-1.5 overflow-x-auto ninja-scroll pb-0.5">
                  {onlinePlayers
                    .filter(
                      (op) =>
                        isPlayerLiveOnline(op) &&
                        !op.isSelf &&
                        op.id !== progress.playerId &&
                        !asArray(room.players).some((rp) => rp.id === op.id)
                    )
                    .slice(0, 6)
                    .map((op) => {
                      const status = inviteStatus[op.id];
                      return (
                        <div
                          key={op.id}
                          className="shrink-0 rounded-xl bg-slate-900/90 border border-slate-700/80 px-2.5 py-1.5 flex items-center gap-2"
                        >
                          <span className="text-xs font-bold text-slate-100 max-w-[84px] truncate">
                            {op.name}
                          </span>
                          <button
                            type="button"
                            disabled={status === 'sending' || status === 'invited'}
                            onClick={() => handleInviteFriend(op)}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-display font-black tracking-wider ${
                              status === 'invited'
                                ? 'bg-emerald-700/60 text-emerald-200'
                                : status === 'sending'
                                ? 'bg-amber-400/50 text-slate-950'
                                : 'bg-amber-400 text-slate-950'
                            }`}
                          >
                            {status === 'sending'
                              ? 'SENDING...'
                              : status === 'invited'
                              ? 'INVITED'
                              : 'INVITE'}
                          </button>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {asArray(room.players).length < 2 && (
              <div className="w-full py-2.5 px-3 rounded-xl border border-dashed border-amber-300/35 bg-slate-950/55 text-center text-xs font-semibold text-amber-100/85">
                Waiting for another player to join Room {room.code}...
              </div>
            )}
          </div>
        </div>
      )}

      {/* Synced 3-Second Match Launch Overlay */}
      {room && room.status === 'starting' && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[#070A11]/88 backdrop-blur-md p-6"
        >
          <div className="w-full max-w-[340px] rounded-3xl bg-[#101521] border border-[#DAB36C]/65 p-6 text-center shadow-[0_22px_50px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] space-y-4">
            <p className="text-[11px] font-extrabold tracking-[0.26em] text-[#DAB36C] uppercase">
              MATCH LOCKED &bull; ROOM {room.code}
            </p>
            <h2 className="font-display font-black text-2xl tracking-wider text-white uppercase">
              STARTING IN
            </h2>
            <div className="mx-auto w-24 h-24 rounded-full bg-gradient-to-b from-[#2A2010] to-[#120D06] border-2 border-[#DAB36C] flex items-center justify-center shadow-[inset_0_2px_10px_rgba(0,0,0,0.7)]">
              <span className="font-display font-black text-5xl text-embossed-gold tabular-nums leading-none">
                {countdownSec || 1}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#090C14] border border-[#DAB36C]/25 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#C6933E] via-[#FDE68A] to-[#DAB36C] transition-[width] duration-100"
                style={{ width: `${Math.max(8, countdownProgressPct)}%` }}
              />
            </div>
            <p className="text-xs font-bold text-slate-300">
              Syncing {connectedLobbyCount} Ninjas into Arena...
            </p>
          </div>
        </div>
      )}

      {/* Lobby Actions */}
      {room && (
        <div className="relative z-20 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={room.status === 'starting'}
            onClick={handleToggleReady}
            className="btn-emerald-glow py-3 rounded-2xl text-lg disabled:opacity-60"
          >
            {asArray(room.players).find((p) => p.id === progress.playerId)?.ready ? 'UNREADY' : 'READY UP'}
          </button>
          {isHost ? (
            <button
              type="button"
              disabled={connectedLobbyCount < 2 || roomBusy === 'start' || room.status === 'starting'}
              onClick={handleStart}
              className="btn-gold-glow py-3 rounded-2xl text-lg disabled:opacity-55"
            >
              {room.status === 'starting'
                ? `STARTING IN ${countdownSec || 1}...`
                : roomBusy === 'start'
                ? 'STARTING...'
                : connectedLobbyCount < 2
                ? 'NEED 2+ PLAYERS'
                : 'START MATCH'}
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="py-3 px-2 rounded-2xl text-xs font-display font-black tracking-wider uppercase bg-slate-900/90 border border-[#DAB36C]/35 text-slate-300 disabled:opacity-90"
            >
              {room.status === 'starting'
                ? `STARTING IN ${countdownSec || 1}...`
                : 'WAITING FOR HOST TO START...'}
            </button>
          )}
        </div>
      )}

      {showHowToPlay && (
        <HowToPlayModal
          gameId={room?.gameId ?? defaultGameId}
          onClose={() => setShowHowToPlay(false)}
        />
      )}
    </div>
  );
};
