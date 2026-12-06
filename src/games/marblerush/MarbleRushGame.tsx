import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameComponentProps } from '../registry';
import { getRivalMeta } from '../../data/rivals';
import { SOLO_CHALLENGERS, getMarbleRushLevel } from '../../engine/levelEngine';
import { resolveMatchOutcomeMeta } from '../../engine/trialsEngine';
import { MarbleRushPhysics } from './marblePhysics';
import { MarbleRushRenderer } from './marbleRenderer';
import { AvatarId, GameRoom } from '../../types/game';
import { useGameContext } from '../../context/GameContext';
import { backend } from '../../services/backend';
import { asArray, asRecord } from '../../utils/rtdbSafe';
import { getPlayerIdentity, sortRoomPlayersDeterministically } from '../../utils/playerIdentity';
import { BotAvatarIcon, BotBadge, BotTakeoverNoticePill } from '../../components/BotAvatarIcon';
import { useRoomMatchLifecycle } from '../../hooks/useRoomMatchLifecycle';
import { sfx } from '../../utils/sfx';
import { useParticleBurst } from '../../components/ParticleBurst';
import { BackRoundButton, PauseHudButton, SoundHudButton } from '../../components/HudChrome';
import { MatchResultOverlay } from '../../components/MatchResultOverlay';
import { HelpGuideButton, HowToPlayModal } from '../../components/HowToPlayModal';
import { LevelTwistBanner } from '../../components/LevelTwistBanner';
import { hasSeenTutorial } from '../../data/gameInstructions';
import { NinjaPlayLogo } from '../../assets/svg/BrandAndIcons';
import {
  FloatingTouchRing,
  TouchControlHint,
  useAutoFadeControlHint,
  useControlModePreference,
  useGameTouchControls,
} from '../../hooks/useGameTouchControls';

interface HudStandingSlot {
  id: string;
  label: string;
  colorHex: string;
  teamName: 'GOLD' | 'EMERALD' | null;
  isSelf: boolean;
  isTeammate: boolean;
  isBotControlled?: boolean;
  rank: number;
  lap: number;
}

interface HudSnapshot {
  rank: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  elapsedSec: number;
  boostCharge: number;
  boostActive: boolean;
  progressPct: number;
  bonusGems: number;
  standings: HudStandingSlot[];
}

interface MarbleOutcome {
  won: boolean;
  place: number;
  totalRacers: number;
  elapsedSec: number;
  stars: number;
  gemsEarned: number;
  bonusGems: number;
}

function formatOrdinalRank(rank: number): string {
  if (rank === 1) return '1ST';
  if (rank === 2) return '2ND';
  if (rank === 3) return '3RD';
  return `${rank}TH`;
}

function formatClock(secFloat: number): string {
  const whole = Math.max(0, Math.floor(secFloat));
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const StopwatchSvg: React.FC = () => (
  <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 shrink-0" fill="none" aria-hidden="true">
    <path d="M8 2 H12" stroke="#FCD34D" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="10" cy="11" r="6.5" fill="rgba(251,191,36,0.14)" stroke="#FCD34D" strokeWidth="1.5" />
    <path d="M10 7.8 V11 L12.4 12.6" stroke="#FEF08A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const DoubleRightChevronSvg: React.FC<{ dark?: boolean }> = ({ dark = true }) => (
  <svg viewBox="0 0 28 24" className="w-6 h-5" fill="none" aria-hidden="true">
    <path
      d="M5 5 L12 12 L5 19"
      stroke={dark ? '#2B1403' : '#FEF3C7'}
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M14 5 L21 12 L14 19"
      stroke={dark ? '#2B1403' : '#FEF3C7'}
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const MarbleRushGame: React.FC<GameComponentProps> = ({
  level,
  progress: propProgress,
  room: initialRoom,
  trialContext,
  rivalMode,
  onExit,
  onSwitchRival,
  onPlayVsBot,
  onCreateNewRoom,
  onReturnToLobby,
  onWinLevel,
  onTrialComplete,
  onProgressTick,
  onSelectNextLevel,
}) => {
  const { progress: ctxProgress, updateProgress } = useGameContext();
  const activeProgress = ctxProgress ?? propProgress;
  const isRoomMatch = Boolean(initialRoom?.code);
  const effectiveRivalMode = isRoomMatch ? null : rivalMode;
  const [controlMode] = useControlModePreference();

  const levelCfg = useMemo(() => getMarbleRushLevel(level), [level]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const backdropImgRef = useRef<HTMLImageElement | null>(null);
  const physicsRef = useRef<MarbleRushPhysics | null>(null);
  const rendererRef = useRef<MarbleRushRenderer | null>(null);

  const [runSeed, setRunSeed] = useState(1);
  const runSeedRef = useRef(1);
  runSeedRef.current = runSeed;

  const [liveRoom, setLiveRoom] = useState<GameRoom | null>(initialRoom ?? null);
  const liveRoomRef = useRef<GameRoom | null>(initialRoom ?? null);
  liveRoomRef.current = liveRoom;
  const { sortedRoomPlayers, effectiveHostUid, botNotice } = useRoomMatchLifecycle(
    isRoomMatch ? liveRoom : null,
    activeProgress.playerId
  );
  const effectiveHostUidRef = useRef<string>(effectiveHostUid);
  effectiveHostUidRef.current = effectiveHostUid;
  const botControlledIds = useMemo(
    () =>
      new Set(
        sortedRoomPlayers
          .filter((p) => p.isBotControlled && p.id !== activeProgress.playerId)
          .map((p) => p.id)
      ),
    [activeProgress.playerId, sortedRoomPlayers]
  );
  const lastRoomMatchIdRef = useRef<string | null>(
    initialRoom?.marbleRushMatch?.matchId ?? null
  );

  const [modalMode, setModalMode] = useState<'guide' | 'pause' | null>(() =>
    hasSeenTutorial('marblerush') ? null : 'guide'
  );
  const showHowToPlay = modalMode !== null;
  const pausedRef = useRef<boolean>(showHowToPlay);
  pausedRef.current = showHowToPlay;

  const [countdownText, setCountdownText] = useState<string | null>('3');
  const [lapBannerText, setLapBannerText] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<MarbleOutcome | null>(null);
  const outcomeLockedRef = useRef(false);

  const [hud, setHud] = useState<HudSnapshot>({
    rank: 1,
    totalRacers: 4,
    lap: 1,
    totalLaps: levelCfg.laps,
    elapsedSec: 0,
    boostCharge: 35,
    boostActive: false,
    progressPct: 0,
    bonusGems: 0,
    standings: [],
  });
  const labelDomRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Steer & boost input state refs (full-screen delta touch + classic pad + desktop keys)
  const pressedKeysRef = useRef<Set<string>>(new Set());
  const padSteerRef = useRef<number>(0);
  const padPointerIdRef = useRef<number | null>(null);
  const swipeAnchorRef = useRef<{ x: number; y: number; fired: boolean }>({
    x: 0,
    y: 0,
    fired: false,
  });
  const steerPadContainerRef = useRef<HTMLDivElement | null>(null);
  const [activeSteerUI, setActiveSteerUI] = useState<-1 | 0 | 1>(0);
  const [boostPressedUI, setBoostPressedUI] = useState(false);

  const { visible: hintVisible, dismissHint } = useAutoFadeControlHint(
    `${levelCfg.level}_${runSeed}_${controlMode}`,
    controlMode === 'touch'
  );

  const handleToggleSound = useCallback(() => {
    const muted = sfx.toggleMute();
    updateProgress?.((prev) => ({ ...prev, soundMuted: muted }));
  }, [updateProgress]);

  const lastHudSyncRef = useRef(0);
  const lastRoomSyncRef = useRef(0);
  const bannerTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);

  const { burst, burstCenter } = useParticleBurst();

  const applyCombinedSteer = useCallback(() => {
    let keySteer = 0;
    const keys = pressedKeysRef.current;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) keySteer -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) keySteer += 1;

    const combined =
      Math.abs(padSteerRef.current) > 0.05
        ? padSteerRef.current
        : keySteer;

    const clamped = Math.max(-1, Math.min(1, combined));
    physicsRef.current?.setSteer(clamped);
    setActiveSteerUI(clamped < -0.18 ? -1 : clamped > 0.18 ? 1 : 0);
  }, []);

  // Build consistent marble roster (Strictly real players in Room, VS Rival, or 4-marble Solo)
  const roster = useMemo(() => {
    const roomSourcePlayers = liveRoomRef.current?.players ?? initialRoom?.players;
    const resolvedRoomPlayers = sortRoomPlayersDeterministically(roomSourcePlayers);

    if (isRoomMatch && resolvedRoomPlayers.length > 0) {
      const mode = initialRoom?.roomFormat === 'team_2v2' ? 'team' : 'ffa';
      return resolvedRoomPlayers.map((rp) => {
        const identity = getPlayerIdentity(
          rp.id,
          activeProgress.playerId,
          resolvedRoomPlayers,
          mode
        );
        return {
          id: rp.id,
          name: identity.label,
          avatarId: rp.avatarId,
          isHuman: rp.id === activeProgress.playerId,
          isBot: false,
          colorIdx: identity.slotIndex % 4,
          colorHex: identity.colorHex,
          accentHex: identity.accentHex,
          isTeammate: identity.isTeammate,
          teamName: identity.teamName,
        };
      });
    }

    const list: Array<{
      id: string;
      name: string;
      avatarId: AvatarId;
      isHuman: boolean;
      isBot: boolean;
      colorIdx: number;
      colorHex?: string;
      accentHex?: string;
      isTeammate?: boolean;
      teamName?: 'GOLD' | 'EMERALD' | null;
      aiSkill?: number;
    }> = [
      {
        id: activeProgress.playerId,
        name: activeProgress.playerName,
        avatarId: activeProgress.avatarId,
        isHuman: true,
        isBot: false,
        colorIdx: 0,
        colorHex: '#E6495C',
        accentHex: '#FDA4AF',
      },
    ];

    if (effectiveRivalMode) {
      const rivalMeta = getRivalMeta(effectiveRivalMode.rivalId);
      list.push({
        id: `rival_${effectiveRivalMode.rivalId}`,
        name: effectiveRivalMode.name,
        avatarId: rivalMeta.avatarId,
        isHuman: false,
        isBot: true,
        colorIdx: 1,
        colorHex: '#2B8AE2',
        accentHex: '#93C5FD',
        aiSkill: effectiveRivalMode.skillFactor,
      });
      return list;
    }

    for (const challenger of SOLO_CHALLENGERS) {
      if (list.length >= 4) break;
      if (list.some((x) => x.id === challenger.id)) continue;
      list.push({
        id: challenger.id,
        name: challenger.name,
        avatarId: challenger.avatarId,
        isHuman: false,
        isBot: true,
        colorIdx: list.length,
      });
    }

    return list;
  }, [
    activeProgress.avatarId,
    activeProgress.playerId,
    activeProgress.playerName,
    effectiveRivalMode,
    initialRoom?.players,
    initialRoom?.roomFormat,
    isRoomMatch,
    runSeed,
  ]);

  // Live bot-takeover & host authority updates WITHOUT resetting WebGL track mid-race
  useEffect(() => {
    const physics = physicsRef.current;
    if (!physics || !isRoomMatch) return;
    physics.setRoomBotTakeoverState(botControlledIds, effectiveHostUid === activeProgress.playerId);
  }, [activeProgress.playerId, botControlledIds, effectiveHostUid, isRoomMatch]);

  // Multiplayer room packet subscription & seamless Rematch round transition
  useEffect(() => {
    if (!initialRoom?.code) return;
    const unsub = backend.subscribeRoom(initialRoom.code, (updated) => {
      if (!updated) return;
      setLiveRoom(updated);
      const match = updated.marbleRushMatch;
      if (
        match &&
        lastRoomMatchIdRef.current &&
        match.matchId !== lastRoomMatchIdRef.current &&
        updated.status === 'playing'
      ) {
        lastRoomMatchIdRef.current = match.matchId;
        outcomeLockedRef.current = false;
        setOutcome(null);
        setRunSeed((s) => s + 1);
        return;
      }
      if (match?.matchId) {
        lastRoomMatchIdRef.current = match.matchId;
      }
      const safePackets = asRecord(match?.packets);
      if (Object.keys(safePackets).length > 0) {
        physicsRef.current?.applyRemotePackets(safePackets, activeProgress.playerId);
      }
    });
    return unsub;
  }, [initialRoom?.code, activeProgress.playerId]);

  const finishMatch = useCallback(
    (physics: MarbleRushPhysics) => {
      if (outcomeLockedRef.current) return;
      outcomeLockedRef.current = true;

      const place = physics.humanPlace || physics.getHumanRank();
      const totalRacers = physics.marbles.length;
      const elapsedSec = Number(physics.raceElapsedSec.toFixed(1));
      const bonusGems = physics.humanBonusGemsEarned;

      const levelCfgParTimeSec = Math.max(
        22,
        Math.round((levelCfg.trackLengthM * levelCfg.laps) / 25.5)
      );

      // Win condition: 1st place in Rival Duel, Team 2v2 point victory, or 1st / top-2 intro levels
      let won = effectiveRivalMode
        ? place === 1
        : place === 1 || (level <= 3 && place <= 2);

      if (liveRoomRef.current?.roomFormat === 'team_2v2') {
        const sorted = physics.getSortedStandings();
        const roomPlayers = asArray(liveRoomRef.current.players);
        const myTeam =
          roomPlayers.find((rp) => rp.id === activeProgress.playerId)?.team ?? 'gold';
        let goldPts = 0;
        let emeraldPts = 0;
        sorted.forEach((m, idx) => {
          const pts = Math.max(1, sorted.length - idx);
          const team = roomPlayers.find((rp) => rp.id === m.id)?.team ?? 'gold';
          if (team === 'gold') goldPts += pts;
          else emeraldPts += pts;
        });
        won = myTeam === 'gold' ? goldPts >= emeraldPts : emeraldPts >= goldPts;
      }

      const stars =
        place === 1
          ? elapsedSec <= levelCfgParTimeSec
            ? 3
            : 2
          : won
          ? 2
          : 0;

      const meta = resolveMatchOutcomeMeta({
        gameId: 'marblerush',
        level,
        baseWon: won,
        stars,
        progress: activeProgress,
        inMatchBonus: bonusGems,
        closeEffort: place === 2 || bonusGems > 0,
        elapsedSec,
        metricValue: elapsedSec,
        trialContext,
        rivalMode: effectiveRivalMode,
      });

      const matchId = liveRoomRef.current?.code
        ? `marble_${liveRoomRef.current.code}_${runSeedRef.current}`
        : effectiveRivalMode
        ? `marble_${effectiveRivalMode.rivalId}_${runSeedRef.current}_${Date.now()}`
        : `marble_${level}_${runSeedRef.current}`;

      setOutcome({
        won: meta.won,
        place,
        totalRacers,
        elapsedSec,
        stars: meta.stars,
        gemsEarned: meta.gemsEarned,
        bonusGems,
      });

      if (meta.isTrial) {
        if (meta.won) {
          sfx.win();
          burstCenter('gold', 46);
        } else {
          sfx.lose();
        }
        onTrialComplete?.({
          won: meta.won,
          stars: meta.stars,
          gemsEarned: meta.gemsEarned,
          elapsedSec,
          metricValue: elapsedSec,
          matchId,
        });
        onProgressTick?.('matches', 1);
      } else if (meta.won) {
        sfx.win();
        burstCenter('gold', 46);
        onWinLevel({
          gameId: 'marblerush',
          level,
          stars: meta.stars,
          gemsEarned: meta.gemsEarned,
          linesCompleted: place,
          bestTimeSec: elapsedSec,
          matchId,
          rivalId: effectiveRivalMode?.rivalId,
        });
      } else {
        sfx.lose();
        onProgressTick?.('matches', 1, meta.gemsEarned, matchId);
      }

      const r = liveRoomRef.current;
      if (r && r.marbleRushMatch && (won || effectiveHostUidRef.current === activeProgress.playerId)) {
        backend
          .updateRoom({
            ...r,
            status: 'finished',
            marbleRushMatch: {
              ...r.marbleRushMatch,
              status: 'finished',
              winnerId: won ? activeProgress.playerId : r.marbleRushMatch.winnerId,
            },
            updatedAt: Date.now(),
          })
          .catch(() => {});
      }
    },
    [
      activeProgress,
      burstCenter,
      level,
      levelCfg.laps,
      levelCfg.trackLengthM,
      onProgressTick,
      onTrialComplete,
      onWinLevel,
      effectiveRivalMode,
      trialContext,
    ]
  );

  // Main 60 FPS Three.js WebGL + Fixed-Timestep Simulation Loop
  useEffect(() => {
    outcomeLockedRef.current = false;
    setOutcome(null);
    setCountdownText('3');
    setLapBannerText(null);
    padSteerRef.current = 0;
    setActiveSteerUI(0);
    setBoostPressedUI(false);

    if (bannerTimerRef.current) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    if (finishTimerRef.current) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const physics = new MarbleRushPhysics(levelCfg, roster, {
      onCountdownTick: (step) => {
        if (step === 0) {
          setCountdownText('ROLL!');
          sfx.playRaceCountdown(true);
          bannerTimerRef.current = window.setTimeout(() => {
            setCountdownText(null);
          }, 680);
        } else {
          setCountdownText(String(step));
          sfx.playRaceCountdown(false);
        }
      },
      onClack: () => {
        sfx.playMarbleClack();
      },
      onBoostWhoosh: () => {
        sfx.playBoostWhoosh();
        const rect = canvas.getBoundingClientRect();
        burst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.72, 'gold', 24);
      },
      onGemCollect: () => {
        sfx.playCoinCollect();
      },
      onWaterSplash: () => {
        sfx.playWaterSplash();
      },
      onLapChime: (newLap) => {
        sfx.playLapChime();
        setLapBannerText(
          newLap === levelCfg.laps ? 'FINAL LAP!' : `LAP ${newLap} / ${levelCfg.laps}`
        );
        if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = window.setTimeout(() => {
          setLapBannerText(null);
        }, 1250);
      },
      onFinish: () => {
        if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = window.setTimeout(() => {
          finishMatch(physics);
        }, 360);
      },
    });

    const renderer = new MarbleRushRenderer(canvas, physics, backdropImgRef.current);
    if (isRoomMatch) {
      physics.setRoomBotTakeoverState(
        botControlledIds,
        effectiveHostUidRef.current === activeProgress.playerId
      );
    }
    physicsRef.current = physics;
    rendererRef.current = renderer;

    const handleResize = () => {
      const w = canvas.clientWidth || 390;
      const h = canvas.clientHeight || 760;
      renderer.resize(w, h);
    };
    handleResize();

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => handleResize())
        : null;
    ro?.observe(canvas);
    window.addEventListener('resize', handleResize);

    setHud({
      rank: 1,
      totalRacers: physics.marbles.length,
      lap: 1,
      totalLaps: levelCfg.laps,
      elapsedSec: 0,
      boostCharge: physics.getHumanMarble().boostCharge,
      boostActive: false,
      progressPct: 0,
      bonusGems: 0,
      standings: physics.marbles.map((m, idx) => ({
        id: m.id,
        label: m.name,
        colorHex: m.colorHex ?? '#E6495C',
        teamName: m.teamName ?? null,
        isSelf: m.isHuman,
        isTeammate: Boolean(m.isTeammate),
        rank: idx + 1,
        lap: 1,
      })),
    });

    let rafId = 0;
    let lastNow = performance.now();
    let totalRenderSec = 0;

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.002, (now - lastNow) / 1000));
      lastNow = now;

      if (!pausedRef.current) {
        physics.step(rawDt);
        totalRenderSec += rawDt;
      }

      renderer.render(physics, totalRenderSec, pausedRef.current ? 0.001 : rawDt);

      // Project 3D marble coordinates smoothly onto 2D floating nameplates
      const cRect = canvas.getBoundingClientRect();
      if (cRect.width > 0 && cRect.height > 0) {
        const projected = renderer.projectMarblesToScreen(physics, cRect.width, cRect.height);
        for (const p of projected) {
          const el = labelDomRefs.current[p.id];
          if (!el) continue;
          if (!p.visible) {
            el.style.opacity = '0';
          } else {
            el.style.opacity = '1';
            el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        }
      }

      if (now - lastHudSyncRef.current > 65) {
        lastHudSyncRef.current = now;
        const human = physics.getHumanMarble();
        const raceLength = Math.max(1, physics.sampler.totalLength * levelCfg.laps);
        const sorted = physics.getSortedStandings();
        setHud({
          rank: physics.getHumanRank(),
          totalRacers: physics.marbles.length,
          lap: Math.min(levelCfg.laps, human.lap),
          totalLaps: levelCfg.laps,
          elapsedSec: physics.raceElapsedSec,
          boostCharge: Math.round(human.boostCharge),
          boostActive: human.boostActiveTimer > 0 || human.vortexTimer > 0,
          progressPct: Math.min(
            100,
            Math.max(0, Math.round((Math.max(0, human.totalS) / raceLength) * 100))
          ),
          bonusGems: physics.humanBonusGemsEarned,
          standings: sorted.map((m, idx) => ({
            id: m.id,
            label: m.name,
            colorHex: m.colorHex ?? '#E6495C',
            teamName: m.teamName ?? null,
            isSelf: m.isHuman,
            isTeammate: Boolean(m.isTeammate),
            isBotControlled: Boolean(m.isBotControlled),
            rank: idx + 1,
            lap: Math.min(levelCfg.laps, m.lap),
          })),
        });
      }

      const currentRoom = liveRoomRef.current;
      if (
        currentRoom &&
        !physics.ended &&
        currentRoom.status === 'playing' &&
        currentRoom.marbleRushMatch &&
        now - lastRoomSyncRef.current > 115
      ) {
        lastRoomSyncRef.current = now;
        const pkt = physics.exportHumanPacket();
        backend
          .updateMarblePacket(currentRoom.code, activeProgress.playerId, pkt)
          .catch(() => {});
        if (effectiveHostUidRef.current === activeProgress.playerId) {
          for (const m of physics.marbles) {
            if (m.isBotControlled && m.id !== activeProgress.playerId) {
              backend
                .updateMarblePacket(currentRoom.code, m.id, physics.exportMarblePacket(m))
                .catch(() => {});
            }
          }
        }
      }

      if (physics.ended && !outcomeLockedRef.current && !finishTimerRef.current) {
        finishMatch(physics);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', handleResize);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
      renderer.dispose();
      physicsRef.current = null;
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelCfg, roster, runSeed]);

  const handleTriggerBoost = useCallback(() => {
    if (pausedRef.current || outcomeLockedRef.current) return;
    const triggered = physicsRef.current?.triggerHumanBoost() ?? false;
    if (triggered) {
      setBoostPressedUI(true);
      window.setTimeout(() => setBoostPressedUI(false), 180);
    }
  }, []);

  // Desktop keyboard support (ArrowLeft/ArrowRight, A/D + Space/ArrowUp/Shift for Boost)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current || outcomeLockedRef.current) return;
      if (
        e.code === 'ArrowLeft' ||
        e.code === 'KeyA' ||
        e.code === 'ArrowRight' ||
        e.code === 'KeyD'
      ) {
        dismissHint();
        pressedKeysRef.current.add(e.code);
        applyCombinedSteer();
      } else if (
        (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') &&
        !e.repeat
      ) {
        e.preventDefault();
        dismissHint();
        handleTriggerBoost();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeysRef.current.delete(e.code);
      if (
        e.code === 'ArrowLeft' ||
        e.code === 'KeyA' ||
        e.code === 'ArrowRight' ||
        e.code === 'KeyD'
      ) {
        applyCombinedSteer();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [applyCombinedSteer, dismissHint, handleTriggerBoost]);

  const { ring, handlers: touchHandlers } = useGameTouchControls<HTMLDivElement>({
    disabled: controlMode !== 'touch' || showHowToPlay || Boolean(outcome),
    maxRadius: 16,
    recenterDistance: 28,
    onAnyInput: dismissHint,
    onPrimaryStart: ({ clientX, clientY }) => {
      swipeAnchorRef.current = { x: clientX, y: clientY, fired: false };
    },
    onPrimaryMove: ({ clientX, clientY, stepDx, rect }) => {
      const deltaNormD = (stepDx / Math.max(220, rect.width * 0.62)) * 2.0;
      physicsRef.current?.applyTouchSteerDelta(deltaNormD, stepDx);

      const anchor = swipeAnchorRef.current;
      const upDy = anchor.y - clientY;
      const absDx = Math.abs(clientX - anchor.x);
      if (!anchor.fired && upDy >= 40 && upDy > absDx * 0.85) {
        anchor.fired = true;
        handleTriggerBoost();
      }
      if (clientY > anchor.y + 12) {
        swipeAnchorRef.current = { x: clientX, y: clientY, fired: false };
      }
    },
    onSecondaryDown: () => {
      handleTriggerBoost();
    },
    onDoubleTap: () => {
      handleTriggerBoost();
    },
  });

  // Continuous multi-touch steer pad (< | >)
  const updateSteerFromPadClientX = (clientX: number) => {
    const el = steerPadContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rel = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    // Slight edge amplify so tapping either square gives full crisp steering while center slide is smooth
    padSteerRef.current = Math.max(-1, Math.min(1, rel * 1.25));
    applyCombinedSteer();
  };

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    padPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic pointer capture failure
    }
    updateSteerFromPadClientX(e.clientX);
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (padPointerIdRef.current !== e.pointerId) return;
    updateSteerFromPadClientX(e.clientX);
  };

  const handlePadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (padPointerIdRef.current !== e.pointerId) return;
    padPointerIdRef.current = null;
    padSteerRef.current = 0;
    applyCombinedSteer();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleRetry = () => {
    sfx.click();
    setRunSeed((s) => s + 1);
  };

  // Radial SVG boost arc geometry
  const boostRadius = 35;
  const boostCircumference = 2 * Math.PI * boostRadius;
  const boostPct = Math.max(0, Math.min(100, hud.boostCharge));
  const boostReady = boostPct >= 50;
  const boostDashOffset = boostCircumference * (1 - boostPct / 100);

  const rankBadgeClass =
    hud.rank === 1
      ? 'border-amber-300/75 text-amber-200 shadow-[0_6px_14px_rgba(0,0,0,0.45)]'
      : hud.rank === 2
      ? 'border-slate-200/65 text-slate-100'
      : hud.rank === 3
      ? 'border-amber-500/65 text-amber-300'
      : 'border-white/25 text-slate-300';

  return (
    <div
      {...(controlMode === 'touch' ? touchHandlers : {})}
      className="fixed inset-0 z-[40] max-w-[430px] mx-auto w-full h-[100dvh] overflow-hidden bg-[#1D2D24] select-none touch-none"
      style={{ touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
    >
      <BotTakeoverNoticePill message={botNotice} />
      {/* PANORAMIC SUNLIT WATERFALL GARDEN BACKDROP (Behind Transparent WebGL Canvas) */}
      <img
        ref={backdropImgRef}
        src="/assets/marblerush/garden-backdrop.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center transition-transform duration-75"
        style={{ transform: 'scale(1.1)' }}
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(16, 22, 18, 0.42) 0%, rgba(16, 22, 18, 0.04) 24%, rgba(16, 22, 18, 0.08) 76%, rgba(12, 18, 15, 0.56) 100%)',
        }}
      />

      {/* FULL-BLEED 60 FPS TRUE-3D WEBGL MARBLE RACING CANVAS */}
      <canvas ref={canvasRef} className="relative z-10 w-full h-full block touch-none" />

      {/* 3D Projected Floating Nameplates Over Live Marbles */}
      <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden">
        {roster.map((p) => (
          <div
            key={p.id}
            ref={(el) => {
              labelDomRefs.current[p.id] = el;
            }}
            style={{ opacity: 0, left: 0, top: 0 }}
            className="absolute will-change-transform transition-opacity duration-75"
          >
            {p.isHuman ? (
              <div className="flex flex-col items-center">
                <div className="px-2 py-0.5 rounded-full bg-gradient-to-b from-[#FDE68A] to-[#C89436] border border-[#FFFBEB]/85 shadow-[0_3px_10px_rgba(0,0,0,0.65)]">
                  <span className="block font-display font-black text-[10px] leading-none tracking-wider text-[#1F1304] uppercase">
                    YOU
                  </span>
                </div>
                <div className="w-0 h-0 border-l-[4px] border-r-[4px] border-t-[5px] border-l-transparent border-r-transparent border-t-[#C89436]" />
              </div>
            ) : (
              <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0B1019]/90 border border-white/20 shadow-[0_3px_10px_rgba(0,0,0,0.65)] whitespace-nowrap">
                {botControlledIds.has(p.id) ? (
                  <BotAvatarIcon className="w-3.5 h-3.5 shrink-0" accentColor={p.colorHex} />
                ) : (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: p.colorHex ?? '#2B8AE2' }}
                  />
                )}
                {botControlledIds.has(p.id) && <BotBadge />}
                <span className="font-sans font-bold text-[10px] leading-none text-white max-w-[74px] truncate">
                  {p.name}
                </span>
                {p.isTeammate && (
                  <span className="px-1 py-[1px] rounded bg-emerald-500/25 text-[8px] font-black text-emerald-200 leading-none">
                    ALLY
                  </span>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {controlMode === 'touch' && <FloatingTouchRing ring={ring} />}

      {/* FLOATING DARK-FROSTED GOLD-RIMMED TOP HUD */}
      <header
        data-hud-control="true"
        className="pointer-events-none absolute top-0 inset-x-0 z-20 px-2.5 pt-[max(10px,env(safe-area-inset-top))] space-y-1.5"
      >
        {/* Row 1: Back + Logo + Two-line MARBLE RUSH + Lv.X + ? */}
        <div className="pointer-events-auto flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="scale-90 origin-left -mr-0.5">
              <BackRoundButton
                onClick={() => {
                  sfx.click();
                  onExit();
                }}
              />
            </div>
            <NinjaPlayLogo className="w-8 h-8 shrink-0 rounded-lg shadow" />
            <div className="min-w-0 leading-none">
              <h1 className="font-display font-black text-[18px] sm:text-[20px] leading-[0.92] tracking-wider text-embossed-gold uppercase">
                MARBLE RUSH
              </h1>
              <span className="text-[9.5px] font-bold tracking-wider text-amber-100/85 uppercase block truncate mt-0.5">
                {levelCfg.twist}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="px-2.5 py-1 rounded-full bg-slate-950/85 backdrop-blur-md border border-amber-300/45 shadow">
              <span className="font-sans text-[11px] font-extrabold tracking-tight text-amber-100 tabular-nums whitespace-nowrap">
                {trialContext
                  ? trialContext.mode === 'gauntlet'
                    ? `G${trialContext.stageIndex}/5 • Lv. ${levelCfg.level}`
                    : `DUEL • Lv. ${levelCfg.level}`
                  : effectiveRivalMode
                  ? `VS ${effectiveRivalMode.name.toUpperCase()} • Lv. ${levelCfg.level}`
                  : isRoomMatch
                  ? `R${liveRoom?.code} • Lv. ${levelCfg.level}`
                  : `Lv. ${levelCfg.level}`}
              </span>
            </div>
            <SoundHudButton
              muted={Boolean(activeProgress.soundMuted)}
              onToggle={handleToggleSound}
              sizeClass="w-8 h-8"
            />
            <PauseHudButton
              onClick={() => setModalMode('pause')}
              sizeClass="w-8 h-8"
              ariaLabel="Pause Marble Rush"
            />
            <HelpGuideButton
              onClick={() => setModalMode('guide')}
              sizeClass="w-8 h-8 text-sm"
              ariaLabel="Marble Rush How to Play"
            />
          </div>
        </div>

        {/* Row 2: 3 Floating Obsidian-Gold Telemetry Pills (Rank | Lap | Timer) */}
        <div className="pointer-events-auto grid grid-cols-3 gap-1.5 items-center">
          {/* Pill 1: Live Race Place */}
          <div
            className={`px-2.5 py-1 rounded-full bg-slate-950/82 backdrop-blur-md border flex items-center justify-center ${rankBadgeClass}`}
          >
            <span className="font-display font-black text-[13px] tracking-wider tabular-nums whitespace-nowrap">
              {formatOrdinalRank(hud.rank)} / {hud.totalRacers}
            </span>
          </div>

          {/* Pill 2: Lap Counter + Slim Track Completion Fill */}
          <div className="px-2.5 py-1 rounded-full bg-slate-950/82 backdrop-blur-md border border-amber-300/40 shadow flex flex-col items-center justify-center">
            <span className="font-display font-black text-[12px] tracking-wider text-amber-100 leading-none tabular-nums whitespace-nowrap">
              LAP {hud.lap} / {hud.totalLaps}
            </span>
            <div className="w-full h-1 mt-1 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-yellow-400 transition-all duration-100"
                style={{ width: `${hud.progressPct}%` }}
              />
            </div>
          </div>

          {/* Pill 3: Race Stopwatch Timer */}
          <div className="px-2.5 py-1 rounded-full bg-slate-950/82 backdrop-blur-md border border-amber-300/45 shadow flex items-center justify-center gap-1.5">
            <StopwatchSvg />
            <span className="font-sans font-extrabold text-[12.5px] text-amber-100 tabular-nums whitespace-nowrap">
              {formatClock(hud.elapsedSec)}
            </span>
          </div>
        </div>

        {/* Compact Non-Blocking Boost Charge Strip in Full-Screen Touch Mode */}
        {controlMode === 'touch' && (
          <div className="flex justify-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-slate-950/80 border border-amber-300/35 px-3 py-0.5">
              <div className="w-16 h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-100"
                  style={{
                    width: `${boostPct}%`,
                    background: boostReady ? '#34D399' : '#DAB36C',
                  }}
                />
              </div>
              <span
                className={`text-[9.5px] font-black tracking-wider uppercase tabular-nums ${
                  boostReady ? 'text-emerald-300' : 'text-amber-200/80'
                }`}
              >
                {hud.boostActive ? 'BOOSTING' : boostReady ? 'BOOST READY' : `BOOST ${boostPct}%`}
              </span>
            </div>
          </div>
        )}

        {/* Multiplayer Compact Live Race Roster Strip */}
        {isRoomMatch && (
          <div className="flex items-center justify-center gap-1 flex-wrap">
            {(hud.standings.length > 0
              ? hud.standings
              : roster.map((r, i) => ({
                  id: r.id,
                  label: r.name,
                  colorHex: r.colorHex ?? '#E6495C',
                  teamName: r.teamName ?? null,
                  isSelf: r.isHuman,
                  isTeammate: Boolean(r.isTeammate),
                  isBotControlled: botControlledIds.has(r.id),
                  rank: i + 1,
                  lap: 1,
                }))
            ).map((s) => (
              <div
                key={s.id}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 border text-[9.5px] font-bold backdrop-blur-sm ${
                  s.isSelf
                    ? 'bg-[#211A0D]/90 border-[#DAB36C]/70 text-[#FDE68A]'
                    : 'bg-slate-950/80 border-white/15 text-slate-200'
                }`}
              >
                {s.isBotControlled ? (
                  <BotAvatarIcon className="w-3.5 h-3.5 shrink-0" accentColor={s.colorHex} />
                ) : (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: s.colorHex }}
                  />
                )}
                {s.isBotControlled && <BotBadge />}
                <span className="truncate max-w-[66px]">
                  {s.isSelf ? `YOU • ${s.label}` : s.label}
                </span>
                {s.teamName && (
                  <span
                    className={`text-[8px] font-black ${
                      s.teamName === 'GOLD' ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {s.teamName}
                  </span>
                )}
                <span className="text-[9px] text-amber-200/80 tabular-nums">
                  {formatOrdinalRank(s.rank)} L{s.lap}
                </span>
              </div>
            ))}
          </div>
        )}
      </header>

      <LevelTwistBanner
        level={levelCfg.level}
        twist={levelCfg.activeTwist}
        isBossLevel={levelCfg.isBossLevel}
        triggerKey={`${levelCfg.level}_${runSeed}`}
      />

      {/* CENTER TRANSLUCENT 3-2-1-ROLL / LAP CALLOUT */}
      {(countdownText || lapBannerText) && !outcome && (
        <div className="pointer-events-none absolute inset-x-0 top-[30%] z-20 flex justify-center px-6">
          <div className="px-7 py-2.5 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-amber-300/55 shadow-[0_12px_36px_rgba(0,0,0,0.6)]">
            <span className="font-display font-black text-[42px] leading-none tracking-wider text-embossed-gold uppercase drop-shadow-[0_4px_12px_rgba(0,0,0,0.9)]">
              {countdownText ?? lapBannerText}
            </span>
          </div>
        </div>
      )}

      {/* Auto-fading full-screen gesture hint OR optional Classic Arrow Buttons */}
      {controlMode === 'touch' ? (
        <TouchControlHint
          text="DRAG ANYWHERE TO STEER • SWIPE UP TO BOOST"
          visible={hintVisible && !showHowToPlay && !outcome}
        />
      ) : (
        <div
          data-hud-control="true"
          className="pointer-events-none absolute bottom-0 inset-x-0 z-20 px-4 pb-[max(16px,env(safe-area-inset-bottom))] flex items-end justify-between"
        >
          {/* Bottom-Left Smooth Dual Steering Pad (< | >) */}
          <div
            ref={steerPadContainerRef}
            data-hud-control="true"
            onPointerDown={handlePadPointerDown}
            onPointerMove={handlePadPointerMove}
            onPointerUp={handlePadPointerUp}
            onPointerCancel={handlePadPointerUp}
            role="group"
            aria-label="Marble steer controls"
            className="pointer-events-auto touch-none flex items-center gap-2 p-1.5 rounded-[22px] bg-slate-950/55 backdrop-blur-md border border-amber-300/35 shadow-[0_8px_24px_rgba(0,0,0,0.65)]"
          >
            <div
              className={`w-[58px] h-[52px] rounded-2xl border-2 flex items-center justify-center transition-all ${
                activeSteerUI === -1
                  ? 'border-amber-200 bg-amber-500/45 shadow-[0_4px_12px_rgba(0,0,0,0.5)] scale-95'
                  : 'border-[#C6933E]/70 bg-gradient-to-b from-[#4B3621]/92 to-[#1D140B]/95 shadow-[inset_0_1px_2px_rgba(255,255,255,0.2)]'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" aria-hidden="true">
                <path
                  d="M15 5 L8 12 L15 19"
                  stroke="#FEF3C7"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <div
              className={`w-[58px] h-[52px] rounded-2xl border-2 flex items-center justify-center transition-all ${
                activeSteerUI === 1
                  ? 'border-amber-200 bg-amber-500/45 shadow-[0_4px_12px_rgba(0,0,0,0.5)] scale-95'
                  : 'border-[#C6933E]/70 bg-gradient-to-b from-[#4B3621]/92 to-[#1D140B]/95 shadow-[inset_0_1px_2px_rgba(255,255,255,0.2)]'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" aria-hidden="true">
                <path
                  d="M9 5 L16 12 L9 19"
                  stroke="#FEF3C7"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* Bottom-Right Beveled Golden BOOST Button with Live Radial Charge Meter */}
          <div className="pointer-events-auto relative w-[86px] h-[86px] flex items-center justify-center">
            <svg
              viewBox="0 0 84 84"
              className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="42"
                cy="42"
                r={boostRadius}
                stroke="rgba(15, 23, 36, 0.72)"
                strokeWidth="6.5"
                fill="none"
              />
              <circle
                cx="42"
                cy="42"
                r={boostRadius}
                stroke={boostReady ? '#34D399' : '#F59E0B'}
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={boostCircumference}
                strokeDashoffset={boostDashOffset}
                fill="none"
              />
            </svg>

            <button
              type="button"
              data-hud-control="true"
              onPointerDown={(e) => {
                e.preventDefault();
                handleTriggerBoost();
              }}
              aria-label="Activate turbo boost"
              className={`touch-none select-none w-[66px] h-[66px] rounded-full border-2 flex flex-col items-center justify-center transition-all ${
                boostReady
                  ? boostPressedUI
                    ? 'border-[#FFFBEB] scale-95 shadow-[0_6px_16px_rgba(0,0,0,0.68)]'
                    : 'border-[#FEF08A] shadow-[0_8px_22px_rgba(0,0,0,0.68)]'
                  : 'border-amber-200/35 opacity-75 shadow-[0_6px_16px_rgba(0,0,0,0.6)]'
              }`}
              style={{
                background: boostReady
                  ? 'radial-gradient(circle at 32% 28%, #FFFBEB 0%, #FACC15 36%, #D97706 78%, #78350F 100%)'
                  : 'radial-gradient(circle at 32% 28%, #9CA3AF 0%, #57534E 55%, #292524 100%)',
              }}
            >
              <DoubleRightChevronSvg dark={boostReady} />
              <span
                className={`font-display text-[13.5px] font-black uppercase tracking-wider leading-none -mt-0.5 ${
                  boostReady ? 'text-[#2B1403]' : 'text-amber-100/80'
                }`}
              >
                BOOST
              </span>
            </button>
          </div>
        </div>
      )}

      {/* FRAMELESS SPATIAL VICTORY / DEFEAT OVERLAY (ZERO XP) */}
      {outcome && (
        <MatchResultOverlay
          won={outcome.won}
          title={
            trialContext
              ? outcome.won
                ? trialContext.mode === 'bounty'
                  ? 'BOUNTY CLAIMED!'
                  : trialContext.stageIndex === 5
                  ? 'GAUNTLET CLEARED!'
                  : `STAGE ${trialContext.stageIndex} CLEARED!`
                : trialContext.mode === 'bounty'
                ? 'STAKE LOST'
                : 'STAGE FAILED'
              : effectiveRivalMode
              ? outcome.won
                ? 'VICTORY!'
                : `${effectiveRivalMode.name.toUpperCase()} WON!`
              : outcome.won
              ? 'VICTORY!'
              : `${formatOrdinalRank(outcome.place)} PLACE`
          }
          subtitle={
            trialContext
              ? trialContext.mode === 'bounty'
                ? outcome.won
                  ? `Defeated ${trialContext.rivalName} • ${trialContext.targetDesc}`
                  : `Missed ${trialContext.targetDesc} • Stake forfeited`
                : `Gauntlet Stage ${trialContext.stageIndex}/5 • ${formatOrdinalRank(outcome.place)} in ${formatClock(outcome.elapsedSec)}`
              : effectiveRivalMode
              ? outcome.won
                ? `DEFEATED ${effectiveRivalMode.name.toUpperCase()}!`
                : `${effectiveRivalMode.name} crossed first • Rematch!`
              : outcome.won
              ? `Marble Rush • Level ${level} Cleared`
              : `Finished ${formatOrdinalRank(outcome.place)} of ${outcome.totalRacers} • Keep Rolling`
          }
          stars={outcome.stars}
          gemsEarned={outcome.gemsEarned}
          statLabel="FINISH"
          statValue={`${formatOrdinalRank(outcome.place)} • ${formatClock(outcome.elapsedSec)}`}
          statSublabel={
            trialContext
              ? trialContext.targetDesc
              : effectiveRivalMode
              ? `Duel vs ${effectiveRivalMode.name}`
              : outcome.bonusGems > 0
              ? `+${outcome.bonusGems} Track Gems`
              : `Par ${formatClock(Math.max(22, Math.round((levelCfg.trackLengthM * levelCfg.laps) / 25.5)))}`
          }
          gameId="marblerush"
          level={level}
          progress={activeProgress}
          room={isRoomMatch ? liveRoom : undefined}
          primaryActionLabel={
            trialContext
              ? trialContext.mode === 'gauntlet' && outcome.won && trialContext.stageIndex === 5
                ? 'CLAIM GAUNTLET VAULT'
                : 'BACK TO TRIALS'
              : effectiveRivalMode
              ? 'REMATCH'
              : outcome.won
              ? `NEXT LEVEL (LV. ${level + 1})`
              : 'TRY AGAIN'
          }
          onPrimaryAction={() => {
            if (trialContext) {
              onExit();
            } else if (effectiveRivalMode) {
              handleRetry();
            } else if (outcome.won) {
              onSelectNextLevel(level + 1);
              setRunSeed((s) => s + 1);
            } else {
              handleRetry();
            }
          }}
          secondaryActionLabel={
            effectiveRivalMode ? 'SWITCH RIVAL' : !trialContext && outcome.won ? 'REPLAY' : undefined
          }
          onSecondaryAction={
            effectiveRivalMode
              ? () => (onSwitchRival ? onSwitchRival() : onExit())
              : !trialContext && outcome.won
              ? handleRetry
              : undefined
          }
          onPlayVsBot={onPlayVsBot}
          onCreateNewRoom={onCreateNewRoom}
          onReturnToLobby={onReturnToLobby}
          onExitHome={onExit}
          exitHomeLabel={trialContext ? 'BACK TO TRIALS' : effectiveRivalMode ? 'BACK TO GAMES' : 'WORLD MAP'}
        />
      )}

      {showHowToPlay && (
        <HowToPlayModal
          gameId="marblerush"
          titleOverride={modalMode === 'pause' ? 'PAUSED' : undefined}
          soundMuted={Boolean(activeProgress.soundMuted)}
          onToggleSound={handleToggleSound}
          onExitMatch={onExit}
          onClose={() => setModalMode(null)}
        />
      )}
    </div>
  );
};

export default MarbleRushGame;
