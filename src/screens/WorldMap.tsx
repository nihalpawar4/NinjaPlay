import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BoxRewardResult, GameId, HeroId, MainTabId, PlayerProgress } from '../types/game';
import {
  ChestIcon,
  CrossedSwordsIcon,
  CrownIcon,
  GearIcon,
  NinjaPlayLogo,
  PadlockIcon,
  ShieldStarIcon,
  StarIcon,
  TrophyIcon,
} from '../assets/svg/Icons';
import { BackRoundButton, GemsPill } from '../components/HudChrome';
import { useFlyingGems } from '../components/FlyingGemsOverlay';
import { FramelessUnboxingStage } from '../components/FramelessUnboxingStage';
import { useOptionalGameContext } from '../context/GameContext';
import { HERO_CATALOG, getHeroMeta } from '../data/catalog';
import { pickRandomShardReward } from '../engine/rewardsEngine';
import { applyShardRewardToRecord } from '../engine/trialsEngine';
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
import { sfx } from '../utils/sfx';
import { LevelTwistPill } from '../components/LevelTwistBanner';

const MAP_GAME_ORDER: GameId[] = [
  'monsoonlane',
  'stackstorm',
  'marblerush',
  'glowtrails',
  'bingo25',
];

const NODE_STEP_Y = 68;
const CANVAS_PAD_BOTTOM = 115;
const CANVAS_PAD_TOP = 115;
const CANVAS_HEIGHT =
  (MAX_PROCEDURAL_LEVELS - 1) * NODE_STEP_Y + CANVAS_PAD_BOTTOM + CANVAS_PAD_TOP;
const TILE_BAND_H = 740;
const TILE_BAND_COUNT = Math.ceil(CANVAS_HEIGHT / TILE_BAND_H);

function getLevelNodeCoord(level: number): { xPct: number; yPx: number } {
  const idx = level - 1;
  const wave = Math.sin(idx * 0.62) * 0.72 + Math.cos(idx * 0.29) * 0.28;
  const xPct = 56.5 + wave * 19.5;
  const yPx = CANVAS_HEIGHT - CANVAS_PAD_BOTTOM - idx * NODE_STEP_Y;
  return { xPct, yPx };
}

const CairnStonesPinSvg: React.FC = () => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 drop-shadow-md" fill="none" aria-hidden="true">
    <ellipse cx="18" cy="29" rx="12" ry="4.5" fill="#9A8465" stroke="#3F2D17" strokeWidth="1.4" />
    <ellipse cx="18" cy="22.5" rx="9.2" ry="4" fill="#C4AD8D" stroke="#3F2D17" strokeWidth="1.4" />
    <ellipse cx="18" cy="16.8" rx="6.8" ry="3.4" fill="#DED0B8" stroke="#3F2D17" strokeWidth="1.4" />
    <ellipse cx="18" cy="11.8" rx="4.4" ry="2.6" fill="#FDE68A" stroke="#78350F" strokeWidth="1.3" />
  </svg>
);

const SwirlMarblePinSvg: React.FC = () => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 drop-shadow-md" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="wmMarbleRed" cx="35%" cy="30%" r="68%">
        <stop offset="0%" stopColor="#FFF7ED" />
        <stop offset="28%" stopColor="#FB7185" />
        <stop offset="72%" stopColor="#DC2626" />
        <stop offset="100%" stopColor="#7F1D1D" />
      </radialGradient>
    </defs>
    <circle cx="18" cy="18" r="14" fill="url(#wmMarbleRed)" stroke="#FEF3C7" strokeWidth="1.4" />
    <path
      d="M11 22 C13 13, 21 10, 26 17 C22 22, 16 25, 11 22 Z"
      fill="#FACC15"
      fillOpacity="0.88"
    />
    <ellipse cx="13" cy="11.5" rx="3.5" ry="2" transform="rotate(-25 13 11.5)" fill="#FFFFFF" fillOpacity="0.7" />
  </svg>
);

const FireflyCrestPinSvg: React.FC = () => (
  <svg viewBox="0 0 38 36" className="w-8 h-8 drop-shadow-md" fill="none" aria-hidden="true">
    <ellipse cx="12" cy="14" rx="7.5" ry="4" transform="rotate(-28 12 14)" fill="#FEF08A" fillOpacity="0.85" stroke="#B45309" strokeWidth="1.1" />
    <ellipse cx="26" cy="14" rx="7.5" ry="4" transform="rotate(28 26 14)" fill="#FEF08A" fillOpacity="0.85" stroke="#B45309" strokeWidth="1.1" />
    <ellipse cx="19" cy="20" rx="4.2" ry="7.8" fill="#FBBF24" stroke="#78350F" strokeWidth="1.4" />
    <circle cx="19" cy="13" r="3" fill="#451A03" />
    <circle cx="19" cy="23.5" r="2.6" fill="#FFFBEB" />
  </svg>
);

const ActiveGameNodePin: React.FC<{ gameId: GameId; heroId: HeroId }> = ({ gameId, heroId }) => {
  if (gameId === 'monsoonlane') {
    const heroMeta = getHeroMeta(heroId) ?? HERO_CATALOG[0];
    return (
      <div className="w-9 h-9 rounded-full p-[2px] bg-gradient-to-b from-[#FEF08A] via-[#D97706] to-[#78350F] shadow-lg">
        <div className="w-full h-full rounded-full overflow-hidden bg-[#0E131E] flex items-center justify-center">
          <img
            src={heroMeta.previewImage}
            alt={heroMeta.name}
            className="w-full h-full object-contain scale-110"
          />
        </div>
      </div>
    );
  }
  if (gameId === 'stackstorm') return <CairnStonesPinSvg />;
  if (gameId === 'marblerush') return <SwirlMarblePinSvg />;
  if (gameId === 'glowtrails') return <FireflyCrestPinSvg />;
  return <CrownIcon className="w-8 h-8 drop-shadow-md" />;
};

export const WorldMap: React.FC<{
  progress: PlayerProgress;
  gameId: GameId;
  onBack: () => void;
  onOpenShop: () => void;
  onOpenSettings?: () => void;
  onOpenOnline?: () => void;
  onOpenRivalMode?: (gameId: GameId) => void;
  onNavigateTab: (tab: MainTabId) => void;
  onPlayLevel: (gameId: GameId, level: number) => void;
  onClaimMilestone: (milestoneId: number, gems: number) => void;
}> = ({
  progress,
  gameId,
  onBack,
  onOpenShop,
  onOpenSettings,
  onOpenOnline,
  onOpenRivalMode,
  onNavigateTab,
  onPlayLevel,
  onClaimMilestone,
}) => {
  const { triggerGemFlight } = useFlyingGems();
  const gameCtx = useOptionalGameContext();
  const [activeMapGame, setActiveMapGame] = useState<GameId>(gameId);
  const [chestUnboxing, setChestUnboxing] = useState<{
    result: BoxRewardResult;
  } | null>(null);

  useEffect(() => {
    setActiveMapGame(gameId);
  }, [gameId]);

  const highestUnlocked = progress.gameLevels[activeMapGame] ?? 1;
  const [selectedLevel, setSelectedLevel] = useState<number>(highestUnlocked);

  useEffect(() => {
    setSelectedLevel(progress.gameLevels[activeMapGame] ?? 1);
  }, [activeMapGame, progress.gameLevels]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startY: number;
    startScrollTop: number;
    moved: boolean;
  }>({ active: false, startY: 0, startScrollTop: 0, moved: false });
  const suppressClickRef = useRef(false);

  const centerLevelInView = useCallback((lv: number, instant = false) => {
    const el = scrollRef.current;
    if (!el) return;
    const { yPx } = getLevelNodeCoord(lv);
    const target = Math.max(0, Math.min(CANVAS_HEIGHT - el.clientHeight, yPx - el.clientHeight * 0.56));
    el.scrollTo({ top: target, behavior: instant ? 'auto' : 'smooth' });
  }, []);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      centerLevelInView(progress.gameLevels[activeMapGame] ?? 1, true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeMapGame, centerLevelInView, progress.gameLevels]);

  const biome = GAME_WORLD_BIOMES[activeMapGame];
  const gameMeta = GAMES_CATALOG.find((g) => g.id === activeMapGame) ?? GAMES_CATALOG[0];

  const activeRegion =
    biome.regions.find(
      (r) => selectedLevel >= r.startLevel && selectedLevel <= r.endLevel
    ) ?? biome.regions[0];

  const selectedConfig = useMemo(
    () => generateProceduralLevel(activeMapGame, selectedLevel),
    [activeMapGame, selectedLevel]
  );
  const stackConfig = useMemo(
    () => (activeMapGame === 'stackstorm' ? getStackStormLevel(selectedLevel) : null),
    [activeMapGame, selectedLevel]
  );
  const glowConfig = useMemo(
    () => (activeMapGame === 'glowtrails' ? getGlowTrailsLevel(selectedLevel) : null),
    [activeMapGame, selectedLevel]
  );
  const monsoonConfig = useMemo(
    () => (activeMapGame === 'monsoonlane' ? getMonsoonLaneLevel(selectedLevel) : null),
    [activeMapGame, selectedLevel]
  );
  const marbleConfig = useMemo(
    () => (activeMapGame === 'marblerush' ? getMarbleRushLevel(selectedLevel) : null),
    [activeMapGame, selectedLevel]
  );

  const totalGameStars = useMemo(() => {
    let earned = 0;
    const prefix = `${activeMapGame}:`;
    for (const [k, v] of Object.entries(progress.levelStars)) {
      if (k.startsWith(prefix)) earned += v ?? 0;
    }
    return earned;
  }, [activeMapGame, progress.levelStars]);

  const chapterStars = useMemo(() => {
    let earned = 0;
    for (let lv = activeRegion.startLevel; lv <= activeRegion.endLevel; lv++) {
      earned += progress.levelStars[`${activeMapGame}:${lv}`] ?? 0;
    }
    return earned;
  }, [activeMapGame, activeRegion, progress.levelStars]);

  const gameIdx = MAP_GAME_ORDER.indexOf(activeMapGame);
  const milestonePrefix = activeMapGame === 'bingo25' ? 0 : (gameIdx + 1) * 1000;
  const silverMilestoneId = milestonePrefix + activeRegion.id * 100 + 1;
  const royalMilestoneId = milestonePrefix + activeRegion.id * 100 + 2;
  const silverUnlocked = chapterStars >= 5;
  const royalUnlocked = chapterStars >= 12;
  const silverClaimed = progress.claimedMilestones.includes(silverMilestoneId);
  const royalClaimed = progress.claimedMilestones.includes(royalMilestoneId);

  const allNodes = useMemo(
    () =>
      Array.from({ length: MAX_PROCEDURAL_LEVELS }, (_, i) => {
        const lv = i + 1;
        return { lv, ...getLevelNodeCoord(lv) };
      }),
    []
  );

  const buildPathD = useCallback(
    (nodes: Array<{ xPct: number; yPx: number }>) => {
      if (nodes.length === 0) return '';
      const pts = nodes.map((n) => ({
        x: (n.xPct / 100) * 400,
        y: n.yPx,
      }));
      let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const cur = pts[i];
        const midX = (prev.x + cur.x) * 0.5;
        const midY = (prev.y + cur.y) * 0.5;
        d += ` Q ${prev.x.toFixed(1)} ${midY.toFixed(1)}, ${midX.toFixed(1)} ${midY.toFixed(1)}`;
        d += ` T ${cur.x.toFixed(1)} ${cur.y.toFixed(1)}`;
      }
      return d;
    },
    []
  );

  const svgPathD = useMemo(() => buildPathD(allNodes), [allNodes, buildPathD]);
  const unlockedPathD = useMemo(
    () => buildPathD(allNodes.slice(0, Math.max(1, Math.min(allNodes.length, highestUnlocked)))),
    [allNodes, buildPathD, highestUnlocked]
  );

  const handleOpenMilestoneChest = (lv: number) => {
    const chestMilestoneId = (gameIdx + 1) * 10000 + lv;
    if (progress.claimedMilestones.includes(chestMilestoneId)) {
      sfx.softTap();
      return;
    }
    const chestReady = lv < highestUnlocked || (progress.levelStars[`${activeMapGame}:${lv}`] ?? 0) > 0;
    if (!chestReady) {
      sfx.softTap();
      return;
    }
    sfx.chestOpen();
    const shard = pickRandomShardReward(progress.unlockedHeroes, progress.unlockedPets, 3, 5);
    const chestResult: BoxRewardResult = {
      tier: 'solar',
      gemsEarned: 12,
      shardReward: shard,
      label: shard
        ? `Lv. ${lv} Milestone Chest: +12 Gems & +${shard.amount} ${shard.name} Shards!`
        : `Lv. ${lv} Milestone Chest: +12 Gems!`,
    };
    if (shard && gameCtx) {
      gameCtx.updateProgress((prev) => ({
        ...prev,
        shards: applyShardRewardToRecord(prev.shards, shard),
      }));
    }
    onClaimMilestone(chestMilestoneId, chestResult.gemsEarned);
    setChestUnboxing({ result: chestResult });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrollRef.current) return;
    dragStateRef.current = {
      active: true,
      startY: e.clientY,
      startScrollTop: scrollRef.current.scrollTop,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || !scrollRef.current) return;
    const dy = e.clientY - dragStateRef.current.startY;
    if (Math.abs(dy) > 6) {
      dragStateRef.current.moved = true;
    }
    if (dragStateRef.current.moved) {
      scrollRef.current.scrollTop = dragStateRef.current.startScrollTop - dy;
    }
  };

  const handlePointerEnd = () => {
    if (dragStateRef.current.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    }
    dragStateRef.current.active = false;
    dragStateRef.current.moved = false;
  };

  return (
    <div className="relative flex flex-col h-full w-full overflow-hidden bg-[#0A0F1A]">
      {/* Base Full-Bleed Scenic Biome Backdrop */}
      <img
        key={activeMapGame}
        src={biome.mapImage}
        alt={biome.subtitle}
        className="pointer-events-none absolute inset-0 z-0 w-full h-full object-cover transition-opacity duration-300"
      />
      <div
        className="pointer-events-none absolute inset-0 z-0"
        style={{ background: biome.skyGradient }}
      />

      {/* COMPACT TOP HUD */}
      <div className="relative z-20 shrink-0 flex items-center justify-between px-3 pt-[max(10px,env(safe-area-inset-top))] pb-1.5 gap-2 bg-gradient-to-b from-[#090D16]/90 via-[#090D16]/65 to-transparent">
        <BackRoundButton onClick={onBack} />

        <div className="flex items-center gap-2 min-w-0">
          <NinjaPlayLogo className="w-8 h-8 shrink-0" />
          <div className="min-w-0 leading-tight">
            <h1 className="font-display font-black text-[18px] tracking-wider text-embossed-gold leading-none truncate">
              {gameMeta.name.toUpperCase()}
            </h1>
            <span className="inline-block mt-0.5 px-2 py-[1px] rounded-full bg-[#0E131E]/90 border border-[#DAB36C]/45 text-[9.5px] font-extrabold tracking-[0.14em] text-[#FDE68A] uppercase truncate max-w-[148px]">
              {biome.subtitle}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="px-2 py-1 rounded-full bg-[#0E131E]/90 border border-[#DAB36C]/45 flex items-center gap-1 shadow">
            <StarIcon className="w-3.5 h-3.5" />
            <span className="font-sans font-extrabold text-[11px] text-[#FDE68A] tabular-nums">
              {totalGameStars}
            </span>
          </div>
          <GemsPill gems={progress.gems} onAddClick={onOpenShop} />
        </div>
      </div>

      {/* SLEEK 5-WORLD SWITCHER STRIP */}
      <div className="relative z-20 shrink-0 mx-3 flex items-center gap-1.5 overflow-x-auto ninja-scroll pb-1">
        {MAP_GAME_ORDER.map((id) => {
          const b = GAME_WORLD_BIOMES[id];
          const isSelected = id === activeMapGame;
          const lv = progress.gameLevels[id] ?? 1;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                sfx.click();
                setActiveMapGame(id);
              }}
              className={`shrink-0 px-2.5 py-1 rounded-xl border transition-all flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-[#171E2E]/95 border-[#EAB308] shadow-[0_4px_12px_rgba(0,0,0,0.45)]'
                  : 'bg-[#0E131E]/85 border-slate-700/85 hover:border-[#DAB36C]/55 opacity-90'
              }`}
            >
              <img
                src={b.mapImage}
                alt={b.shortLabel}
                className="w-6 h-6 rounded-md object-cover border border-[#DAB36C]/40"
              />
              <div className="text-left leading-tight">
                <p
                  className={`font-display font-black text-[11px] tracking-wide whitespace-nowrap ${
                    isSelected ? 'text-[#FDE68A]' : 'text-slate-200'
                  }`}
                >
                  {b.shortLabel}
                </p>
                <p className="text-[9px] font-bold text-slate-300 tabular-nums whitespace-nowrap">
                  Lv. {lv}/{MAX_PROCEDURAL_LEVELS}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* SCROLLABLE WINDING S-CURVE BIOME PATH */}
      <div className="relative z-10 flex-1 min-h-0 mx-2 my-1 rounded-[24px] overflow-hidden border border-[#DAB36C]/35 shadow-[inset_0_2px_20px_rgba(0,0,0,0.5)]">
        {/* Compact Left Utility Rail */}
        <div className="absolute left-1.5 top-2.5 z-30 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onNavigateTab('ranks');
            }}
            className="hud-icon-btn w-[46px] h-[46px] rounded-2xl flex flex-col items-center justify-center gap-0.5"
          >
            <TrophyIcon className="w-5 h-5" />
            <span className="font-display font-extrabold text-[8.5px] leading-none text-slate-100">
              RANK
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.softTap();
              setSelectedLevel(highestUnlocked);
              centerLevelInView(highestUnlocked);
            }}
            className="hud-icon-btn w-[46px] h-[46px] rounded-2xl flex flex-col items-center justify-center gap-0.5"
          >
            <ShieldStarIcon className="w-5 h-5" />
            <span className="font-display font-extrabold text-[8.5px] leading-none text-slate-100">
              LV.{highestUnlocked}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.click();
              if (onOpenSettings) onOpenSettings();
              else onOpenShop();
            }}
            className="hud-icon-btn w-[46px] h-[46px] rounded-2xl flex flex-col items-center justify-center gap-0.5"
          >
            <GearIcon className="w-5 h-5" />
            <span className="font-display font-extrabold text-[8.5px] leading-none text-slate-100">
              THEME
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.click();
              if (onOpenOnline) onOpenOnline();
              else onNavigateTab('ranks');
            }}
            className="hud-icon-btn w-[46px] h-[46px] rounded-2xl flex flex-col items-center justify-center gap-0.5"
          >
            <CrossedSwordsIcon className="w-5 h-5" />
            <span className="font-display font-extrabold text-[8.5px] leading-none text-slate-100">
              LIVE
            </span>
          </button>
        </div>

        {/* Scrollable Vertical Scenery + 120 Interactive Stepping Stones */}
        <div
          ref={scrollRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="h-full w-full overflow-y-auto touch-pan-y ninja-scroll relative cursor-grab active:cursor-grabbing select-none"
        >
          <div className="relative w-full" style={{ height: `${CANVAS_HEIGHT}px` }}>
            {/* Seamlessly Alternating Mirrored Parallax Biome Bands */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-90">
              {Array.from({ length: TILE_BAND_COUNT }, (_, bIdx) => (
                <div
                  key={`${activeMapGame}_band_${bIdx}`}
                  className="absolute inset-x-0 overflow-hidden"
                  style={{
                    top: `${bIdx * TILE_BAND_H}px`,
                    height: `${TILE_BAND_H + 32}px`,
                    maskImage:
                      'linear-gradient(to bottom, transparent 0%, black 6%, black 94%, transparent 100%)',
                    WebkitMaskImage:
                      'linear-gradient(to bottom, transparent 0%, black 6%, black 94%, transparent 100%)',
                  }}
                >
                  <img
                    src={biome.mapImage}
                    alt=""
                    className={`w-full h-full object-cover ${bIdx % 2 === 1 ? '-scale-y-100' : ''}`}
                  />
                </div>
              ))}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(8,12,20,0.22) 0%, rgba(8,12,20,0.1) 50%, rgba(8,12,20,0.28) 100%)',
                }}
              />
            </div>

            {/* Sculpted Carved-Gold S-Curve Trail SVG */}
            <svg
              viewBox={`0 0 400 ${CANVAS_HEIGHT}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 w-full h-full"
            >
              <path
                d={svgPathD}
                fill="none"
                stroke="#251808"
                strokeOpacity="0.82"
                strokeWidth="19"
                strokeLinecap="round"
              />
              <path
                d={svgPathD}
                fill="none"
                stroke={biome.pathStroke}
                strokeOpacity="0.45"
                strokeWidth="11"
                strokeLinecap="round"
              />
              {unlockedPathD && (
                <path
                  d={unlockedPathD}
                  fill="none"
                  stroke={biome.pathStroke}
                  strokeOpacity="0.95"
                  strokeWidth="11"
                  strokeLinecap="round"
                />
              )}
              <path
                d={svgPathD}
                fill="none"
                stroke="#FFF7D6"
                strokeOpacity="0.28"
                strokeWidth="1.8"
                strokeDasharray="8 10"
                strokeLinecap="round"
              />
            </svg>

            {/* Chapter Markers Along Vertical Path */}
            {biome.regions.map((region) => {
              const anchor = getLevelNodeCoord(region.startLevel);
              const regionUnlocked = highestUnlocked >= region.startLevel;
              return (
                <div
                  key={region.id}
                  style={{ top: `${Math.max(24, anchor.yPx - 36)}px` }}
                  className="pointer-events-none absolute right-2.5 z-10 rounded-xl bg-[#0E131E]/90 border border-[#DAB36C]/40 px-2.5 py-1 text-right max-w-[162px] shadow-md"
                >
                  <p
                    className="font-display font-black text-[11px] leading-tight"
                    style={{ color: region.accent }}
                  >
                    {region.id}. {region.title}
                  </p>
                  <p className="text-[9px] font-bold text-slate-300">
                    Lv. {region.startLevel}–{region.endLevel} &bull; {regionUnlocked ? 'OPEN' : 'LOCKED'}
                  </p>
                </div>
              );
            })}

            {/* Every 5th Level Milestone 3D Treasure Chests */}
            {allNodes
              .filter(({ lv }) => lv % 5 === 0)
              .map(({ lv, xPct, yPx }) => {
                const chestId = (gameIdx + 1) * 10000 + lv;
                const claimed = progress.claimedMilestones.includes(chestId);
                const chestReady =
                  !claimed && (lv < highestUnlocked || (progress.levelStars[`${activeMapGame}:${lv}`] ?? 0) > 0);
                const chestLeftPct = xPct > 56 ? xPct - 18 : xPct + 18;
                return (
                  <button
                    key={`chest_${lv}`}
                    type="button"
                    onClick={() => {
                      if (suppressClickRef.current) return;
                      handleOpenMilestoneChest(lv);
                    }}
                    style={{ left: `${chestLeftPct}%`, top: `${yPx - 14}px` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center transition ${
                      chestReady ? 'cursor-pointer hover:scale-110' : 'opacity-85'
                    }`}
                    title={`Level ${lv} Milestone Treasure Chest`}
                  >
                    <div className="relative flex flex-col items-center">
                      <img
                        src="/assets/chests/chest-gold.png"
                        alt=""
                        className={`w-11 h-11 object-contain ${claimed ? 'opacity-45 grayscale' : ''}`}
                      />
                      <div className="w-8 h-2 -mt-1.5 rounded-full bg-black/50 blur-[2px]" />
                    </div>
                    {chestReady && (
                      <span className="mt-0.5 px-1.5 py-[1px] rounded bg-emerald-600 border border-emerald-200/60 text-[8px] font-black text-white uppercase">
                        CLAIM
                      </span>
                    )}
                    {claimed && (
                      <span className="mt-0.5 px-1.5 py-[1px] rounded bg-slate-900/90 border border-slate-600 text-[8px] font-bold text-slate-400">
                        OPENED
                      </span>
                    )}
                  </button>
                );
              })}

            {/* 120 Interactive Sculpted Level Medallions */}
            {allNodes.map(({ lv, xPct, yPx }) => {
              const unlocked = lv <= highestUnlocked;
              const cleared = lv < highestUnlocked || (progress.levelStars[`${activeMapGame}:${lv}`] ?? 0) > 0;
              const isSelected = lv === selectedLevel;
              const isActiveFrontier = lv === highestUnlocked;
              const stars = progress.levelStars[`${activeMapGame}:${lv}`] ?? 0;

              return (
                <button
                  key={lv}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    if (suppressClickRef.current) return;
                    sfx.tileSelect();
                    setSelectedLevel(lv);
                  }}
                  style={{ left: `${xPct}%`, top: `${yPx}px` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center focus:outline-none"
                >
                  {/* Game-Specific Crown Pin directly over Current Frontier Node */}
                  {isActiveFrontier && (
                    <div className="mb-0.5 flex flex-col items-center pointer-events-none">
                      <ActiveGameNodePin gameId={activeMapGame} heroId={progress.equippedHero} />
                    </div>
                  )}

                  {/* Earned Gold Stars cleanly above Cleared Nodes */}
                  {unlocked && !isActiveFrontier && (
                    <div className="mb-0.5 flex items-center gap-0.5">
                      {[1, 2, 3].map((s) => (
                        <StarIcon key={s} filled={stars >= s} className="w-3 h-3" />
                      ))}
                    </div>
                  )}

                  <div
                    className={`relative rounded-full flex items-center justify-center font-display font-black transition ${
                      isActiveFrontier || isSelected
                        ? 'w-12 h-10 bg-gradient-to-b from-[#FFF3B0] via-[#EAB308] to-[#92400E] border-2 border-[#FEF9C3] text-[#281503] shadow-[0_6px_14px_rgba(0,0,0,0.55)] scale-110'
                        : cleared
                        ? 'w-11 h-9 bg-gradient-to-b from-[#34D399] via-[#059669] to-[#064E3B] border-2 border-[#DAB36C] text-white shadow-[0_4px_10px_rgba(0,0,0,0.48)] hover:scale-105'
                        : unlocked
                        ? 'w-11 h-9 bg-gradient-to-b from-[#FDE68A] to-[#B45309] border border-[#FEF3C7] text-[#281503] shadow-[0_4px_10px_rgba(0,0,0,0.48)] hover:scale-105'
                        : 'w-10 h-8 bg-[#121824]/95 border border-slate-600/80 text-slate-400'
                    }`}
                  >
                    {unlocked ? (
                      <span className="tabular-nums text-sm">{lv}</span>
                    ) : (
                      <PadlockIcon className="w-3.5 h-3.5" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* FIXED BOTTOM ACTION BAR */}
      <div className="relative z-20 shrink-0 px-3 pt-1 pb-[max(14px,env(safe-area-inset-bottom))] space-y-1.5 bg-gradient-to-t from-[#090D16] via-[#090D16]/90 to-transparent">
        {/* Level Telemetry Chip + Chapter Milestone Chest Progress */}
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#0E131E]/95 border border-[#DAB36C]/35 px-2.5 py-1.5 shadow-md">
          <button
            type="button"
            onClick={(e) => {
              if (!silverUnlocked || silverClaimed) {
                sfx.softTap();
                return;
              }
              sfx.chestOpen();
              const rect = e.currentTarget.getBoundingClientRect();
              triggerGemFlight(rect.left + rect.width * 0.5, rect.top + rect.height * 0.4, 60);
              onClaimMilestone(silverMilestoneId, 60);
            }}
            className="relative shrink-0"
            title="Silver Chapter Chest (5 Stars)"
          >
            <ChestIcon tier="silver" className="w-8 h-8" />
            {silverUnlocked && !silverClaimed && (
              <span className="absolute -top-1 -right-1 px-1 rounded bg-emerald-600 text-[7.5px] font-black text-white">
                CLAIM
              </span>
            )}
          </button>

          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-bold text-[#FDE68A] truncate leading-tight">
              {stackConfig
                ? `Level ${selectedLevel}: ${stackConfig.twist} • Goal ${stackConfig.targetHeightM.toFixed(1)}m • Wind ${stackConfig.windMaxKmh} km/h`
                : glowConfig
                ? `Level ${selectedLevel}: ${glowConfig.twist} • Goal ${glowConfig.targetPercent}% • ${glowConfig.durationSec}s`
                : monsoonConfig
                ? `Level ${selectedLevel}: ${monsoonConfig.twist} • ${monsoonConfig.kites.length} ${monsoonConfig.kites.length === 1 ? 'Kite' : 'Kites'} • ${monsoonConfig.timeLimitSec}s`
                : marbleConfig
                ? `Level ${selectedLevel}: ${marbleConfig.twist} • ${marbleConfig.laps} Laps • ${marbleConfig.trackLengthM}m`
                : `Level ${selectedLevel}: ${selectedConfig.twist} • ${selectedConfig.botCount + 1} Players • ${selectedConfig.turnSeconds}s Turn`}
            </p>
            <div className="mt-1 flex items-center gap-2">
              <div className="flex-1 h-2 rounded-full bg-slate-950 border border-[#DAB36C]/30 p-[1px] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, (chapterStars / 15) * 100)}%`,
                    background: 'linear-gradient(90deg, #D97706 0%, #FACC15 100%)',
                  }}
                />
              </div>
              <span className="text-[10px] font-extrabold text-amber-200 tabular-nums">
                {chapterStars}/15
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              if (!royalUnlocked || royalClaimed) {
                sfx.softTap();
                return;
              }
              sfx.chestOpen();
              const rect = e.currentTarget.getBoundingClientRect();
              triggerGemFlight(rect.left + rect.width * 0.5, rect.top + rect.height * 0.4, 140, {
                variant: 'amethyst',
              });
              onClaimMilestone(royalMilestoneId, 140);
            }}
            className="relative shrink-0"
            title="Royal Chapter Chest (12 Stars)"
          >
            <ChestIcon tier="royal" className="w-8 h-8" />
            {royalUnlocked && !royalClaimed && (
              <span className="absolute -top-1 -right-1 px-1 rounded bg-amber-400 text-[7.5px] font-black text-slate-950">
                CLAIM
              </span>
            )}
          </button>
        </div>

        {/* Active Level Twist / Boss Stage Pill */}
        {(() => {
          const activeMeta = stackConfig ?? glowConfig ?? monsoonConfig ?? marbleConfig ?? selectedConfig;
          return (
            <LevelTwistPill
              twist={activeMeta.activeTwist}
              isBossLevel={activeMeta.isBossLevel}
              compact
            />
          );
        })()}

        {/* Bottom CTA Strip: VS RIVAL Quick Pill + PLAY LEVEL */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              sfx.click();
              if (onOpenRivalMode) onOpenRivalMode(activeMapGame);
              else onBack();
            }}
            className="shrink-0 px-3.5 py-3 rounded-2xl bg-gradient-to-b from-[#3A2C1D] to-[#1D150D] border border-[#DAB36C]/60 font-display font-black text-base tracking-wider text-[#FDE68A] hover:border-[#FDE68A] transition shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
          >
            VS RIVAL
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onPlayLevel(activeMapGame, selectedLevel);
            }}
            className="btn-gold-glow flex-1 py-3 rounded-2xl text-[22px] leading-none tracking-[0.06em]"
          >
            PLAY LEVEL {selectedLevel}
          </button>
        </div>
      </div>

      {chestUnboxing && (
        <FramelessUnboxingStage
          tier={chestUnboxing.result.tier}
          result={chestUnboxing.result}
          progress={progress}
          onClose={() => setChestUnboxing(null)}
        />
      )}
    </div>
  );
};
