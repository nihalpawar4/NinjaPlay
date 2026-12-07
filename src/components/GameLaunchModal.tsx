import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  GameId,
  LevelTwistSpec,
  PlayerProgress,
  RivalId,
  RivalModeConfig,
  RoomFormat,
} from '../types/game';
import { NinjaPlayLogo } from '../assets/svg/NinjaPlayLogo';
import { GemIcon, MapCompassIcon, StarIcon } from '../assets/svg/Icons';
import {
  GAME_WORLD_BIOMES,
  MAX_PROCEDURAL_LEVELS,
  generateProceduralLevel,
  getGlowTrailsLevel,
  getMarbleRushLevel,
  getMonsoonLaneLevel,
  getStackStormLevel,
} from '../engine/levelEngine';
import { GAMES_CATALOG } from '../games/registry';
import {
  RIVAL_ROSTER,
  getRememberedRivalId,
  getRivalMeta,
  setRememberedRivalId,
  toRivalModeConfig,
} from '../data/rivals';
import { sfx } from '../utils/sfx';
import { LevelTwistPill } from './LevelTwistBanner';

export type LaunchModalTab = 'solo' | 'rival' | 'room';

export interface GameLaunchModalProps {
  isOpen: boolean;
  gameId: GameId;
  initialMode?: LaunchModalTab;
  progress: PlayerProgress;
  onClose: () => void;
  onStartSolo: (gameId: GameId, level: number) => void;
  onStartRival: (gameId: GameId, level: number, rival: RivalModeConfig) => void;
  onCreateRoom: (gameId: GameId, format: RoomFormat, level: number) => Promise<void>;
  onJoinRoom: (code: string) => Promise<boolean>;
  onOpenWorldMap: (gameId: GameId) => void;
}

const CheckBadgeSvg: React.FC = () => (
  <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" aria-hidden="true">
    <path
      d="M3.5 8.4 L6.5 11.4 L12.5 4.8"
      stroke="#1F1204"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

interface StageSummary {
  twist: string;
  detail: string;
  selectorLabel: string;
  activeTwist: LevelTwistSpec;
  isBossLevel: boolean;
}

function getStageSummary(gameId: GameId, level: number): StageSummary {
  if (gameId === 'marblerush') {
    const cfg = getMarbleRushLevel(level);
    return {
      twist: cfg.twist,
      detail: `${cfg.laps} Laps • ${cfg.trackLengthM}m`,
      selectorLabel: 'TRACK',
      activeTwist: cfg.activeTwist,
      isBossLevel: cfg.isBossLevel,
    };
  }
  if (gameId === 'monsoonlane') {
    const cfg = getMonsoonLaneLevel(level);
    return {
      twist: cfg.twist,
      detail: `${cfg.kites.length} ${cfg.kites.length === 1 ? 'Kite' : 'Kites'} • ${cfg.timeLimitSec}s`,
      selectorLabel: 'COURSE',
      activeTwist: cfg.activeTwist,
      isBossLevel: cfg.isBossLevel,
    };
  }
  if (gameId === 'stackstorm') {
    const cfg = getStackStormLevel(level);
    return {
      twist: cfg.twist,
      detail: `Goal ${cfg.targetHeightM.toFixed(1)}m • ${cfg.pieceLimit} Pieces`,
      selectorLabel: 'STAGE',
      activeTwist: cfg.activeTwist,
      isBossLevel: cfg.isBossLevel,
    };
  }
  if (gameId === 'glowtrails') {
    const cfg = getGlowTrailsLevel(level);
    return {
      twist: cfg.twist,
      detail: `Target ${cfg.targetPercent}% • ${cfg.durationSec}s`,
      selectorLabel: 'ARENA',
      activeTwist: cfg.activeTwist,
      isBossLevel: cfg.isBossLevel,
    };
  }
  const cfg = generateProceduralLevel('bingo25', level);
  return {
    twist: cfg.twist,
    detail: `5x5 Grid • ${cfg.turnSeconds}s Turns`,
    selectorLabel: 'STAGE',
    activeTwist: cfg.activeTwist,
    isBossLevel: cfg.isBossLevel,
  };
}

function renderTwistPill(stageInfo: StageSummary): React.ReactNode {
  return <LevelTwistPill twist={stageInfo.activeTwist} isBossLevel={stageInfo.isBossLevel} />;
}

const TIER_PILL_STYLE: Record<'emerald' | 'amber' | 'ruby', string> = {
  emerald: 'bg-[#103928] border border-[#34D399]/55 text-[#6EE7B7]',
  amber: 'bg-[#452708] border border-[#F59E0B]/60 text-[#FDE68A]',
  ruby: 'bg-[#4A1216] border border-[#F87171]/55 text-[#FCA5A5]',
};

export const GameLaunchModal: React.FC<GameLaunchModalProps> = ({
  isOpen,
  gameId,
  initialMode = 'solo',
  progress,
  onClose,
  onStartSolo,
  onStartRival,
  onCreateRoom,
  onJoinRoom,
  onOpenWorldMap,
}) => {
  const [activeTab, setActiveTab] = useState<LaunchModalTab>(initialMode);
  const [selectedRivalId, setSelectedRivalId] = useState<RivalId>(() => getRememberedRivalId());
  const [roomFormat, setRoomFormat] = useState<RoomFormat>('ffa');
  const [joinCode, setJoinCode] = useState('');
  const [roomError, setRoomError] = useState<string | null>(null);
  const [roomBusy, setRoomBusy] = useState<'create' | 'join' | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialMode);
    setSelectedRivalId(getRememberedRivalId());
    setRoomError(null);
    setRoomBusy(null);
  }, [gameId, initialMode, isOpen]);

  const unlockedLevel = progress.gameLevels[gameId] ?? 1;
  const gameMeta = GAMES_CATALOG.find((g) => g.id === gameId) ?? GAMES_CATALOG[0];
  const biome = GAME_WORLD_BIOMES[gameId];
  const stageInfo = useMemo(
    () => getStageSummary(gameId, unlockedLevel),
    [gameId, unlockedLevel]
  );

  const earnedStars = useMemo(() => {
    let total = 0;
    const prefix = `${gameId}:`;
    for (const [key, stars] of Object.entries(progress.levelStars)) {
      if (key.startsWith(prefix)) {
        total += stars ?? 0;
      }
    }
    return total;
  }, [gameId, progress.levelStars]);

  if (!isOpen) return null;

  const selectedRival = getRivalMeta(selectedRivalId);

  const handleSelectRival = (id: RivalId) => {
    sfx.softTap();
    setSelectedRivalId(id);
    setRememberedRivalId(id);
  };

  const handleCreate = async () => {
    if (roomBusy) return;
    setRoomError(null);
    setRoomBusy('create');
    sfx.click();
    try {
      await onCreateRoom(gameId, roomFormat, unlockedLevel);
      onClose();
    } catch (err) {
      sfx.error();
      setRoomError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not create room right now. Please try again.'
      );
    } finally {
      setRoomBusy(null);
    }
  };

  const handleJoin = async () => {
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length < 4) {
      sfx.error();
      setRoomError('Enter a valid 6-character room code');
      return;
    }
    setRoomError(null);
    setRoomBusy('join');
    sfx.click();
    try {
      const ok = await onJoinRoom(cleaned);
      if (!ok) {
        sfx.error();
        setRoomError('Room not found or already ended.');
      } else {
        onClose();
      }
    } catch (err) {
      sfx.error();
      setRoomError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not join room right now.'
      );
    } finally {
      setRoomBusy(null);
    }
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/78 backdrop-blur-md p-3"
      role="dialog"
      aria-modal="true"
      aria-label={`${gameMeta.name} Mode Launcher`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          sfx.click();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[404px] rounded-[26px] bg-[#0E131E] border border-[#DAB36C]/45 shadow-[0_22px_54px_rgba(0,0,0,0.84),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden animate-pop-in flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 pt-3.5 pb-2.5 border-b border-[#DAB36C]/20 bg-[#121826]/90">
          <div className="w-9 h-9 rounded-xl bg-[#090D16] border border-[#DAB36C]/30 flex items-center justify-center shrink-0">
            <NinjaPlayLogo className="w-8 h-8" />
          </div>
          <div className="text-center px-2 min-w-0">
            <h2 className="font-display font-black text-[22px] tracking-[0.06em] text-embossed-gold leading-none truncate">
              {gameMeta.name.toUpperCase()}
            </h2>
            <p className="text-[10px] font-bold tracking-[0.18em] text-[#DAB36C]/80 uppercase mt-0.5 truncate">
              {biome.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onClose();
            }}
            aria-label="Close launcher"
            className="w-9 h-9 rounded-full bg-gradient-to-b from-[#3B2E1E] to-[#1A140C] border border-[#DAB36C]/55 flex items-center justify-center text-sm font-black text-[#FDE68A] hover:border-[#FDE68A] transition shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
          >
            X
          </button>
        </div>

        {/* 3-Tab Segmented Switcher */}
        <div className="shrink-0 px-4 pt-3">
          <div className="rounded-full bg-[#090C14] border border-[#DAB36C]/25 p-1 grid grid-cols-3 gap-1">
            {(
              [
                { id: 'solo', label: 'SOLO' },
                { id: 'rival', label: 'VS RIVAL' },
                { id: 'room', label: 'TEAM ROOM' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    sfx.softTap();
                    setActiveTab(tab.id);
                    setRoomError(null);
                  }}
                  className={`py-1.5 rounded-full font-display font-black text-[13px] tracking-[0.08em] transition ${
                    active
                      ? 'bg-gradient-to-b from-[#FCE6A4] via-[#DA9F3A] to-[#985E12] text-[#221203] shadow-[0_2px_8px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.45)]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto ninja-scroll px-4 pt-3 pb-4 space-y-3">
          {activeTab === 'solo' && (
            <>
              {/* Scenic Biome Banner + Level Card */}
              <div className="relative rounded-2xl overflow-hidden border border-[#DAB36C]/35 bg-[#121928] shadow-[0_8px_20px_rgba(0,0,0,0.45)]">
                <div className="relative h-28 w-full overflow-hidden">
                  <img
                    src={biome.mapImage}
                    alt={biome.subtitle}
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0E131E] via-[#0E131E]/40 to-transparent" />
                  <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#090D16]/90 border border-[#DAB36C]/45 text-[10px] font-extrabold tracking-widest text-[#FDE68A] uppercase">
                      CAMPAIGN STAGE
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#090D16]/90 border border-[#DAB36C]/45 text-[11px] font-extrabold text-amber-200 tabular-nums">
                      <StarIcon className="w-3.5 h-3.5" />
                      {earnedStars} / {MAX_PROCEDURAL_LEVELS * 3}
                    </span>
                  </div>
                  <div className="absolute bottom-2.5 left-3 right-3">
                    <p className="font-display font-black text-xl tracking-wide text-white leading-none">
                      Lv. {unlockedLevel} &bull; {biome.subtitle}
                    </p>
                  </div>
                </div>

                <div className="p-3 flex items-center justify-between gap-2 bg-[#121826]/95 border-t border-[#DAB36C]/15">
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold tracking-[0.16em] text-[#DAB36C] uppercase">
                      {stageInfo.selectorLabel} {unlockedLevel} &bull; {stageInfo.twist}
                    </p>
                    <p className="text-xs font-semibold text-slate-300 mt-0.5 truncate">
                      {stageInfo.detail}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      onClose();
                      onOpenWorldMap(gameId);
                    }}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-b from-[#3A2C1D] to-[#1D150D] border border-[#DAB36C]/55 font-display font-black text-xs tracking-wider text-[#FDE68A] hover:border-[#FDE68A] transition shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                  >
                    <MapCompassIcon className="w-3.5 h-3.5" />
                    WORLD MAP
                  </button>
                </div>
              </div>

              {renderTwistPill(stageInfo)}

              <button
                type="button"
                onClick={() => {
                  sfx.win();
                  onClose();
                  onStartSolo(gameId, unlockedLevel);
                }}
                className="btn-gold-glow w-full py-3 rounded-2xl text-[22px] tracking-[0.06em]"
              >
                PLAY LEVEL {unlockedLevel}
              </button>
            </>
          )}

          {activeTab === 'rival' && (
            <>
              <p className="text-center font-display font-black text-xs tracking-[0.2em] text-[#FDE68A] uppercase">
                CHOOSE YOUR CHALLENGER
              </p>

              <div className="space-y-2.5">
                {RIVAL_ROSTER.map((rival) => {
                  const selected = rival.id === selectedRivalId;
                  return (
                    <button
                      key={rival.id}
                      type="button"
                      onClick={() => handleSelectRival(rival.id)}
                      className={`relative w-full text-left rounded-2xl p-2.5 flex items-center gap-3 transition border ${
                        selected
                          ? 'bg-gradient-to-r from-[#231C12] via-[#1B1712] to-[#131823] border-[#EAB308] shadow-[0_8px_18px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(253,230,138,0.22)]'
                          : 'bg-[#141A26]/92 border-slate-700/80 hover:border-[#DAB36C]/55'
                      }`}
                    >
                      {selected && (
                        <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-gradient-to-b from-[#FDE68A] via-[#D97706] to-[#78350F] border border-[#FFFBEB]/80 flex items-center justify-center shadow-md">
                          <CheckBadgeSvg />
                        </span>
                      )}

                      {/* Circular 3D Portrait */}
                      <div
                        className={`relative w-14 h-14 rounded-full p-[2px] shrink-0 ${
                          selected
                            ? 'bg-gradient-to-b from-[#FEF08A] via-[#D97706] to-[#78350F]'
                            : 'bg-gradient-to-b from-amber-500/70 to-stone-900'
                        }`}
                      >
                        <div className="w-full h-full rounded-full overflow-hidden bg-[radial-gradient(circle_at_center,#232E42_0%,#0B101A_100%)] flex items-end justify-center pt-1">
                          <img
                            src={rival.portrait}
                            alt={rival.name}
                            className="w-12 h-12 object-contain"
                          />
                        </div>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display font-black text-[18px] tracking-wide text-[#FFF7E2] leading-none">
                            {rival.name.toUpperCase()}
                          </span>
                          {selected && (
                            <span className="font-display font-black text-[11px] tracking-wider text-[#FBBF24]">
                              &bull; SELECTED
                            </span>
                          )}
                        </div>
                        <span
                          className={`inline-block mt-1 px-2 py-0.5 rounded-full font-display font-black text-[9.5px] tracking-widest leading-none ${TIER_PILL_STYLE[rival.badgeColor]}`}
                        >
                          {rival.tier}
                        </span>
                        <p className="text-[11px] font-medium text-slate-300 mt-1 truncate">
                          {rival.tagline}
                        </p>
                      </div>

                      <div className="shrink-0 flex items-center gap-1 pr-1">
                        <GemIcon className="w-4 h-4" />
                        <span className="font-display font-black text-base text-[#FDE68A] tabular-nums">
                          +{rival.gemReward}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Compact Track/Stage Selector Row */}
              <div className="rounded-xl bg-[#0B1019] border border-[#DAB36C]/25 px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-center gap-2">
                  <span className="text-[10px] font-black tracking-widest text-slate-400 uppercase shrink-0">
                    {stageInfo.selectorLabel}
                  </span>
                  <span className="text-xs font-bold text-[#FFF7E2] truncate">
                    Lv. {unlockedLevel} &bull; {stageInfo.twist}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sfx.click();
                    onClose();
                    onOpenWorldMap(gameId);
                  }}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-gradient-to-b from-[#3B2D1E] to-[#1D150D] border border-[#DAB36C]/55 font-display font-black text-[11px] tracking-wider text-[#FDE68A] hover:border-[#FDE68A]"
                >
                  WORLD MAP
                </button>
              </div>

              {renderTwistPill(stageInfo)}

              <button
                type="button"
                onClick={() => {
                  sfx.win();
                  onClose();
                  onStartRival(gameId, unlockedLevel, toRivalModeConfig(selectedRival.id));
                }}
                className="btn-gold-glow w-full py-3 rounded-2xl text-[21px] tracking-[0.06em]"
              >
                DUEL {selectedRival.name.toUpperCase()} &bull; START
              </button>
            </>
          )}

          {activeTab === 'room' && (
            <>
              {/* Room Format Toggle Pill */}
              <div className="rounded-2xl bg-[#121826] border border-[#DAB36C]/30 p-3 space-y-2.5">
                <p className="text-[10px] font-extrabold tracking-[0.18em] text-[#DAB36C] uppercase text-center">
                  MATCH FORMAT
                </p>
                <div className="rounded-full bg-[#090C14] border border-[#DAB36C]/25 p-1 grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'ffa', label: 'FREE-FOR-ALL' },
                      { id: 'team_2v2', label: 'TEAM MATCH (2v2)' },
                    ] as const
                  ).map((fmt) => {
                    const active = roomFormat === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => {
                          sfx.softTap();
                          setRoomFormat(fmt.id);
                        }}
                        className={`py-1.5 rounded-full font-display font-black text-[12px] tracking-wider transition ${
                          active
                            ? 'bg-gradient-to-b from-[#FCE6A4] via-[#DA9F3A] to-[#985E12] text-[#221203] shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {fmt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-center text-slate-300">
                  {roomFormat === 'team_2v2'
                    ? 'Red Lotus vs Jade Dragon squads • Choose Gold or Emerald team in Lobby'
                    : 'Every ninja plays individually in a live synced Firebase room'}
                </p>

                <button
                  type="button"
                  disabled={roomBusy !== null}
                  onClick={handleCreate}
                  className="btn-gold-glow w-full py-2.5 rounded-2xl text-lg tracking-wider"
                >
                  {roomBusy === 'create' ? 'CREATING ROOM...' : 'CREATE ROOM'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="h-px flex-1 bg-slate-700/75" />
                <span className="text-[10px] font-bold tracking-[0.18em] text-slate-400 uppercase">
                  OR JOIN BY CODE
                </span>
                <div className="h-px flex-1 bg-slate-700/75" />
              </div>

              <div className="rounded-2xl bg-[#121826] border border-[#DAB36C]/25 p-3 space-y-2">
                <label className="block text-[10px] font-extrabold tracking-[0.16em] text-slate-300 uppercase">
                  ROOM CODE
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => {
                      setRoomError(null);
                      setJoinCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6));
                    }}
                    placeholder="ENTER CODE"
                    maxLength={6}
                    className="flex-1 min-w-0 rounded-xl bg-[#080C14] border border-[#DAB36C]/35 px-3 py-2 text-center font-display font-black text-xl tracking-[0.22em] text-[#FDE68A] uppercase focus:border-[#FDE68A] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={roomBusy !== null}
                    onClick={handleJoin}
                    className="shrink-0 px-5 py-2 rounded-xl bg-gradient-to-b from-[#493822] to-[#261B10] border border-[#DAB36C]/60 font-display font-black text-base tracking-wider text-[#FDE68A] hover:border-[#FDE68A] transition shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
                  >
                    {roomBusy === 'join' ? '...' : 'JOIN'}
                  </button>
                </div>
                {roomError && (
                  <p className="text-xs font-semibold text-rose-300 text-center pt-0.5">
                    {roomError}
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
