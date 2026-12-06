import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameComponentProps } from '../registry';
import { getMonsoonLaneLevel } from '../../engine/levelEngine';
import { resolveMatchOutcomeMeta } from '../../engine/trialsEngine';
import { MonsoonLaneEngine } from './monsoonEngine';
import { MonsoonLaneRenderer } from './monsoonRenderer';
import { GameRoom } from '../../types/game';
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

interface RoomRunnerHud {
  id: string;
  name: string;
  colorHex: string;
  isSelf: boolean;
  isTeammate: boolean;
  isBotControlled?: boolean;
  teamName: 'GOLD' | 'EMERALD' | null;
  progressPct: number;
  kitesRescued: number;
}

interface HudSnapshot {
  remainingSec: number;
  livesRemaining: number;
  kitesRescued: number;
  totalKites: number;
  coinsCollected: number;
  progressPct: number;
  rivalProgressPct: number;
  roomRunners: RoomRunnerHud[];
}

interface MonsoonOutcome {
  won: boolean;
  reason: MonsoonLaneEngine['endReason'];
  stars: number;
  gemsEarned: number;
  kitesRescued: number;
  totalKites: number;
  coinsCollected: number;
}

const LifeDiamondSvg: React.FC<{ active: boolean }> = ({ active }) => (
  <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" fill="none" aria-hidden="true">
    <polygon
      points="10,2 17.5,9 10,18 2.5,9"
      fill={active ? '#FB7185' : 'rgba(15, 23, 36, 0.72)'}
      stroke={active ? '#FFE4E6' : 'rgba(148, 163, 184, 0.35)'}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    {active && (
      <polygon points="10,3.5 14,9 10,9.5 6,9" fill="#FFFFFF" fillOpacity="0.48" />
    )}
  </svg>
);

const MiniKiteSvg: React.FC = () => (
  <svg viewBox="0 0 22 22" className="w-4 h-4 shrink-0" fill="none" aria-hidden="true">
    <polygon points="11,2 18,9 11,17 4,9" fill="#EC4899" stroke="#FEF08A" strokeWidth="1.3" />
    <polygon points="11,2 18,9 11,9" fill="#FACC15" />
    <path d="M11 17 C13 19, 9 20, 12 21.5" stroke="#FB7185" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const MiniPawCoinSvg: React.FC = () => (
  <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 shrink-0" fill="none" aria-hidden="true">
    <circle cx="10" cy="10" r="8" fill="#FBBF24" stroke="#FEF9C3" strokeWidth="1.3" />
    <circle cx="10" cy="11.5" r="2.7" fill="#92400E" />
    <circle cx="7" cy="7.5" r="1.1" fill="#92400E" />
    <circle cx="10" cy="6.2" r="1.1" fill="#92400E" />
    <circle cx="13" cy="7.5" r="1.1" fill="#92400E" />
  </svg>
);

const DoubleUpChevronSvg: React.FC = () => (
  <svg viewBox="0 0 28 24" className="w-7 h-6" fill="none" aria-hidden="true">
    <path
      d="M5 17 L14 8 L23 17"
      stroke="#2B1403"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M7 11 L14 4 L21 11"
      stroke="#2B1403"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const MonsoonLaneGame: React.FC<GameComponentProps> = ({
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
  const equippedHero = activeProgress.equippedHero;
  const equippedPet = activeProgress.equippedPet;
  const [controlMode] = useControlModePreference();

  const levelCfg = useMemo(() => getMonsoonLaneLevel(level), [level]);
  const { burst, burstCenter } = useParticleBurst();

  const [liveRoom, setLiveRoom] = useState<GameRoom | null>(initialRoom ?? null);
  const isRoomMatch = Boolean(initialRoom?.code || liveRoom?.code);
  const effectiveRivalMode = isRoomMatch ? null : rivalMode;
  const { sortedRoomPlayers, effectiveHostUid, botNotice } = useRoomMatchLifecycle(
    isRoomMatch ? liveRoom : null,
    activeProgress.playerId
  );
  const effectiveHostUidRef = useRef<string>(effectiveHostUid);
  effectiveHostUidRef.current = effectiveHostUid;
  const lastRoomMatchIdRef = useRef<string | null>(
    initialRoom?.monsoonLaneMatch?.matchId ?? null
  );

  const [runSeed, setRunSeed] = useState(1);
  const [outcome, setOutcome] = useState<MonsoonOutcome | null>(null);
  const [modalMode, setModalMode] = useState<'guide' | 'pause' | null>(() =>
    hasSeenTutorial('monsoonlane') ? null : 'guide'
  );
  const showHowToPlay = modalMode !== null;
  const [activeMoveDir, setActiveMoveDir] = useState<-1 | 0 | 1>(0);
  const [jumpPressedUI, setJumpPressedUI] = useState(false);

  const { visible: hintVisible, dismissHint } = useAutoFadeControlHint(
    `${levelCfg.level}_${runSeed}_${controlMode}`,
    controlMode === 'touch'
  );

  const [hud, setHud] = useState<HudSnapshot>({
    remainingSec: levelCfg.timeLimitSec,
    livesRemaining: 3,
    kitesRescued: 0,
    totalKites: levelCfg.kites.length,
    coinsCollected: 0,
    progressPct: 0,
    rivalProgressPct: 0,
    roomRunners: [],
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<MonsoonLaneEngine | null>(null);
  const rendererRef = useRef<MonsoonLaneRenderer | null>(null);
  const outcomeLockedRef = useRef(false);
  const pausedRef = useRef<boolean>(showHowToPlay);
  pausedRef.current = showHowToPlay;
  const leftSwipeJumpedRef = useRef(false);
  const swipeJumpTimerRef = useRef<number | null>(null);

  const handleToggleSound = useCallback(() => {
    const muted = sfx.toggleMute();
    updateProgress?.((prev) => ({ ...prev, soundMuted: muted }));
  }, [updateProgress]);
  const equippedHeroRef = useRef(equippedHero);
  equippedHeroRef.current = equippedHero;
  const runSeedRef = useRef(runSeed);
  runSeedRef.current = runSeed;
  const liveRoomRef = useRef<GameRoom | null>(liveRoom);
  liveRoomRef.current = liveRoom;
  const lastHudSyncRef = useRef(0);
  const lastRoomSyncRef = useRef(0);

  // Input tracking refs supporting simultaneous multi-touch + desktop keyboard
  const leftPadRef = useRef<HTMLDivElement | null>(null);
  const movePointerIdRef = useRef<number | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);
  const touchDirRef = useRef<-1 | 0 | 1>(0);
  const pressedKeysRef = useRef<Set<string>>(new Set());

  // Sync live Pet sprite dynamically if changed in Shop
  useEffect(() => {
    rendererRef.current?.preloadPet(equippedPet);
  }, [equippedPet]);

  // Sync deterministic real-player roster into engine whenever room updates (zero bots, preserves takeover)
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !isRoomMatch || !liveRoom) return;
    const roomMode = liveRoom.roomFormat === 'team_2v2' ? 'team_2v2' : 'ffa';
    const roster = sortedRoomPlayers.map((p) => {
      const idMeta = getPlayerIdentity(p.id, activeProgress.playerId, sortedRoomPlayers, roomMode);
      return {
        playerId: p.id,
        name: p.name,
        heroId: p.heroId ?? 'kaze',
        avatarId: p.avatarId ?? 'ninja_fox',
        colorHex: idMeta.colorHex,
        accentHex: idMeta.accentHex,
        isTeammate: idMeta.isTeammate,
        teamName: idMeta.teamName,
        isBotControlled: Boolean(p.isBotControlled),
      };
    });
    const selfMeta = getPlayerIdentity(
      activeProgress.playerId,
      activeProgress.playerId,
      sortedRoomPlayers,
      roomMode
    );
    eng.setRoomRoster(
      roster,
      activeProgress.playerId,
      {
        colorHex: selfMeta.colorHex,
        accentHex: selfMeta.accentHex,
        label: selfMeta.label,
        teamName: selfMeta.teamName,
      },
      effectiveHostUid === activeProgress.playerId
    );
  }, [activeProgress.playerId, effectiveHostUid, isRoomMatch, liveRoom, sortedRoomPlayers, runSeed]);

  // Publish courtyard presence cleanly
  useEffect(() => {
    backend.publishPresence(activeProgress, 'Monsoon Lane');
  }, [activeProgress]);

  // Subscribe to Room updates (8-10 Hz multiplayer ghosts + 2v2 team win + Rematch relaunch)
  useEffect(() => {
    if (!initialRoom?.code) return;
    const unsub = backend.subscribeRoom(initialRoom.code, (updated) => {
      if (!updated) return;
      setLiveRoom(updated);
      const match = updated.monsoonLaneMatch;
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
      if (Object.keys(safePackets).length > 0 && engineRef.current) {
        engineRef.current.applyRemotePackets(safePackets, activeProgress.playerId);
      }
      if (
        match?.status === 'finished' &&
        match.winnerId &&
        match.winnerId !== activeProgress.playerId &&
        engineRef.current &&
        !outcomeLockedRef.current
      ) {
        const isTeam2v2 = updated.roomFormat === 'team_2v2';
        const roomPlayers = asArray(updated.players);
        const myTeam = roomPlayers.find((p) => p.id === activeProgress.playerId)?.team;
        const winnerTeam = roomPlayers.find((p) => p.id === match.winnerId)?.team;
        const wonByTeammate = Boolean(isTeam2v2 && myTeam && winnerTeam && myTeam === winnerTeam);
        engineRef.current.forceExternalFinish(wonByTeammate);
      }
    });
    return unsub;
  }, [activeProgress.playerId, initialRoom?.code]);

  const syncDirectionToEngine = useCallback(() => {
    const keys = pressedKeysRef.current;
    const keyLeft = keys.has('ArrowLeft') || keys.has('KeyA');
    const keyRight = keys.has('ArrowRight') || keys.has('KeyD');
    let dir: -1 | 0 | 1 = touchDirRef.current;
    if (dir === 0) {
      if (keyLeft && !keyRight) dir = -1;
      else if (keyRight && !keyLeft) dir = 1;
    }
    setActiveMoveDir(dir);
    engineRef.current?.setMoveDirection(dir);
  }, []);

  const finishMatch = useCallback(
    (eng: MonsoonLaneEngine) => {
      if (outcomeLockedRef.current) return;
      outcomeLockedRef.current = true;

      const won = eng.victory;
      const pct = eng.getProgressPct();
      let stars = 0;
      if (won) {
        stars =
          eng.livesRemaining === 3 && eng.remainingSec >= Math.round(levelCfg.timeLimitSec * 0.25)
            ? 3
            : eng.livesRemaining >= 2 || eng.remainingSec >= 12
            ? 2
            : 1;
      }

      const coinBonus = won ? Math.min(3, Math.floor(eng.coinsCollected / 5)) : 0;
      const elapsedSec = Number(Math.max(1, levelCfg.timeLimitSec - eng.remainingSec).toFixed(1));
      const meta = resolveMatchOutcomeMeta({
        gameId: 'monsoonlane',
        level,
        baseWon: won,
        stars,
        progress: activeProgress,
        inMatchBonus: coinBonus,
        closeEffort: eng.kitesRescued >= 1 || pct >= 35,
        elapsedSec,
        metricValue: eng.kitesRescued,
        trialContext,
        rivalMode: effectiveRivalMode,
      });

      const matchId = liveRoomRef.current?.code
        ? `${liveRoomRef.current.code}_${runSeedRef.current}`
        : effectiveRivalMode
        ? `monsoon_${effectiveRivalMode.rivalId}_${runSeedRef.current}_${Date.now()}`
        : `monsoon_${level}_${runSeedRef.current}`;

      setOutcome({
        won: meta.won,
        reason: eng.endReason,
        stars: meta.stars,
        gemsEarned: meta.gemsEarned,
        kitesRescued: eng.kitesRescued,
        totalKites: eng.kites.length,
        coinsCollected: eng.coinsCollected,
      });

      if (meta.isTrial) {
        if (meta.won) {
          sfx.win();
          burstCenter('gold', 44);
        } else {
          sfx.lose();
        }
        onTrialComplete?.({
          won: meta.won,
          stars: meta.stars,
          gemsEarned: meta.gemsEarned,
          elapsedSec,
          metricValue: eng.kitesRescued,
          matchId,
        });
        onProgressTick?.('matches', 1);
      } else if (meta.won) {
        sfx.win();
        burstCenter('gold', 44);
        onWinLevel({
          gameId: 'monsoonlane',
          level,
          stars: meta.stars,
          gemsEarned: meta.gemsEarned,
          linesCompleted: Math.max(1, eng.kitesRescued),
          matchId,
          rivalId: effectiveRivalMode?.rivalId,
        });
      } else {
        sfx.lose();
        onProgressTick?.('matches', 1, meta.gemsEarned, matchId);
      }

      const r = liveRoomRef.current;
      if (r && r.monsoonLaneMatch && (won || effectiveHostUidRef.current === activeProgress.playerId)) {
        backend
          .updateRoom({
            ...r,
            status: 'finished',
            monsoonLaneMatch: {
              ...r.monsoonLaneMatch,
              status: 'finished',
              winnerId: won ? activeProgress.playerId : r.monsoonLaneMatch.winnerId,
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
      levelCfg.timeLimitSec,
      onProgressTick,
      onTrialComplete,
      onWinLevel,
      effectiveRivalMode,
      trialContext,
    ]
  );

  // Main 60 FPS Canvas & Fixed-Timestep Simulation Loop
  useEffect(() => {
    outcomeLockedRef.current = false;
    setOutcome(null);
    touchDirRef.current = 0;
    setActiveMoveDir(0);
    setJumpPressedUI(false);

    const eng = new MonsoonLaneEngine(
      levelCfg,
      {
        onJump: () => {
          sfx.playJump();
        },
        onDoubleJump: () => {
          sfx.playDoubleJump();
        },
        onSeesawBounce: () => {
          sfx.playSeesawBounce();
        },
        onCoinCollect: () => {
          sfx.playCoinCollect();
        },
        onKiteRescue: (wx, wy, isFinal) => {
          sfx.playKiteRescue();
          const canvas = canvasRef.current;
          if (canvas) {
            const rect = canvas.getBoundingClientRect();
            const sx = rect.left + (wx - eng.cameraX);
            const sy = rect.top + (wy - eng.cameraY);
            burst(sx, sy, isFinal ? 'gold' : 'emerald', isFinal ? 36 : 18);
          }
        },
        onWaterSplash: () => {
          sfx.playWaterSplash();
        },
        onFinish: () => {
          // Triggered below via eng.ended
        },
      },
      effectiveRivalMode
    );

    if (isRoomMatch && liveRoomRef.current) {
      const rNow = liveRoomRef.current;
      const roomModeNow = rNow.roomFormat === 'team_2v2' ? 'team_2v2' : 'ffa';
      const ordered = sortRoomPlayersDeterministically(asArray(rNow.players));
      const roster = ordered.map((p) => {
        const idMeta = getPlayerIdentity(p.id, activeProgress.playerId, ordered, roomModeNow);
        return {
          playerId: p.id,
          name: p.name,
          heroId: p.heroId ?? 'kaze',
          avatarId: p.avatarId ?? 'ninja_fox',
          colorHex: idMeta.colorHex,
          accentHex: idMeta.accentHex,
          isTeammate: idMeta.isTeammate,
          teamName: idMeta.teamName,
          isBotControlled: Boolean(p.isBotControlled),
        };
      });
      const selfMeta = getPlayerIdentity(
        activeProgress.playerId,
        activeProgress.playerId,
        ordered,
        roomModeNow
      );
      eng.setRoomRoster(
        roster,
        activeProgress.playerId,
        {
          colorHex: selfMeta.colorHex,
          accentHex: selfMeta.accentHex,
          label: selfMeta.label,
          teamName: selfMeta.teamName,
        },
        effectiveHostUidRef.current === activeProgress.playerId
      );
    }

    const ren = new MonsoonLaneRenderer(equippedHeroRef.current, activeProgress.equippedPet);
    engineRef.current = eng;
    rendererRef.current = ren;

    setHud({
      remainingSec: Math.ceil(eng.remainingSec),
      livesRemaining: eng.livesRemaining,
      kitesRescued: 0,
      totalKites: eng.kites.length,
      coinsCollected: 0,
      progressPct: 0,
      rivalProgressPct: 0,
      roomRunners: [],
    });

    let rafId = 0;
    let lastNow = performance.now();

    const frame = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0.002, (now - lastNow) / 1000));
      lastNow = now;

      if (!pausedRef.current) {
        eng.step(dtSec);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const cssW = canvas.clientWidth || 390;
          const cssH = canvas.clientHeight || 760;
          const targetW = Math.round(cssW * dpr);
          const targetH = Math.round(cssH * dpr);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          ctx.save();
          ctx.scale(dpr, dpr);
          ren.render(ctx, eng, cssW, cssH, equippedHeroRef.current);
          ctx.restore();
        }
      }

      if (now - lastHudSyncRef.current > 70) {
        lastHudSyncRef.current = now;
        const currentRoomForHud = liveRoomRef.current;
        let roomRunners: RoomRunnerHud[] = [];
        if (currentRoomForHud?.code) {
          const orderedPlayers = sortRoomPlayersDeterministically(asArray(currentRoomForHud.players));
          const roomMode = currentRoomForHud.roomFormat === 'team_2v2' ? 'team_2v2' : 'ffa';
          roomRunners = orderedPlayers
            .map((p) => {
              const idMeta = getPlayerIdentity(p.id, activeProgress.playerId, orderedPlayers, roomMode);
              const ghost = eng.ghosts.get(p.id);
              const pct = idMeta.isSelf ? eng.getProgressPct() : ghost?.progressPct ?? 0;
              const kites = idMeta.isSelf ? eng.kitesRescued : ghost?.kitesRescued ?? 0;
              return {
                id: p.id,
                name: idMeta.label,
                colorHex: idMeta.colorHex,
                isSelf: idMeta.isSelf,
                isTeammate: idMeta.isTeammate,
                isBotControlled: idMeta.isBotControlled,
                teamName: idMeta.teamName,
                progressPct: Math.min(100, Math.max(0, Math.round(pct))),
                kitesRescued: kites,
              };
            })
            .sort((a, b) => b.progressPct - a.progressPct);
        }
        setHud({
          remainingSec: Math.ceil(eng.remainingSec),
          livesRemaining: eng.livesRemaining,
          kitesRescued: eng.kitesRescued,
          totalKites: eng.kites.length,
          coinsCollected: eng.coinsCollected,
          progressPct: eng.getProgressPct(),
          rivalProgressPct: eng.getRivalProgressPct(),
          roomRunners,
        });
      }

      const currentRoom = liveRoomRef.current;
      if (
        currentRoom &&
        !eng.ended &&
        currentRoom.status === 'playing' &&
        currentRoom.monsoonLaneMatch &&
        now - lastRoomSyncRef.current > 115
      ) {
        lastRoomSyncRef.current = now;
        const pkt = eng.exportPacket(
          activeProgress.playerId,
          activeProgress.playerName,
          equippedHeroRef.current,
          activeProgress.avatarId
        );
        backend.updateMonsoonPacket(currentRoom.code, activeProgress.playerId, pkt).catch(() => {});
        if (effectiveHostUidRef.current === activeProgress.playerId) {
          eng.ghosts.forEach((g) => {
            if (!g.isBotControlled) return;
            const botPkt = eng.exportGhostPacket(g);
            backend.updateMonsoonPacket(currentRoom.code, g.playerId, botPkt).catch(() => {});
            if (botPkt.finished && !outcomeLockedRef.current && currentRoom.monsoonLaneMatch) {
              backend
                .updateRoom({
                  ...currentRoom,
                  status: 'finished',
                  monsoonLaneMatch: {
                    ...currentRoom.monsoonLaneMatch,
                    status: 'finished',
                    winnerId: g.playerId,
                  },
                  updatedAt: Date.now(),
                })
                .catch(() => {});
            }
          });
        }
      }

      if (eng.ended && !outcomeLockedRef.current) {
        finishMatch(eng);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      if (swipeJumpTimerRef.current !== null) {
        window.clearTimeout(swipeJumpTimerRef.current);
      }
      window.cancelAnimationFrame(rafId);
      ren.dispose();
      engineRef.current = null;
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelCfg, runSeed, effectiveRivalMode?.rivalId, isRoomMatch]);

  // Desktop keyboard support (Arrow keys / WASD + Space)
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
        syncDirectionToEngine();
      } else if (
        (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') &&
        !e.repeat
      ) {
        e.preventDefault();
        dismissHint();
        setJumpPressedUI(true);
        engineRef.current?.pressJump();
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
        syncDirectionToEngine();
      } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        setJumpPressedUI(false);
        engineRef.current?.releaseJump();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [dismissHint, syncDirectionToEngine]);

  const { ring, handlers: touchHandlers } = useGameTouchControls<HTMLDivElement>({
    disabled: controlMode !== 'touch' || showHowToPlay || Boolean(outcome),
    maxRadius: 16,
    recenterDistance: 28,
    classifyPointer: (relX) => (relX <= 0.55 ? 'primary' : 'secondary'),
    onAnyInput: dismissHint,
    onPrimaryStart: () => {
      leftSwipeJumpedRef.current = false;
    },
    onPrimaryMove: ({ dx, originY, clientY }) => {
      const deadzone = 8;
      const dir: -1 | 0 | 1 = dx < -deadzone ? -1 : dx > deadzone ? 1 : 0;
      if (touchDirRef.current !== dir) {
        touchDirRef.current = dir;
        syncDirectionToEngine();
      }
      if (!leftSwipeJumpedRef.current && originY - clientY >= 38) {
        leftSwipeJumpedRef.current = true;
        setJumpPressedUI(true);
        engineRef.current?.pressJump();
        if (swipeJumpTimerRef.current !== null) {
          window.clearTimeout(swipeJumpTimerRef.current);
        }
        swipeJumpTimerRef.current = window.setTimeout(() => {
          setJumpPressedUI(false);
          engineRef.current?.releaseJump();
        }, 160);
      }
    },
    onPrimaryEnd: () => {
      leftSwipeJumpedRef.current = false;
      touchDirRef.current = 0;
      syncDirectionToEngine();
    },
    onSecondaryDown: () => {
      setJumpPressedUI(true);
      engineRef.current?.pressJump();
    },
    onSecondaryEnd: () => {
      setJumpPressedUI(false);
      engineRef.current?.releaseJump();
    },
  });

  // Multi-touch seamless directional pad slide (< | >)
  const updateDirectionFromPadX = (clientX: number) => {
    const pad = leftPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const mid = rect.left + rect.width * 0.5;
    touchDirRef.current = clientX < mid ? -1 : 1;
    syncDirectionToEngine();
  };

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pausedRef.current || outcomeLockedRef.current) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    movePointerIdRef.current = e.pointerId;
    updateDirectionFromPadX(e.clientX);
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerIdRef.current !== e.pointerId) return;
    updateDirectionFromPadX(e.clientX);
  };

  const handlePadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerIdRef.current !== e.pointerId) return;
    movePointerIdRef.current = null;
    touchDirRef.current = 0;
    syncDirectionToEngine();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleJumpPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pausedRef.current || outcomeLockedRef.current) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    jumpPointerIdRef.current = e.pointerId;
    setJumpPressedUI(true);
    engineRef.current?.pressJump();
  };

  const handleJumpPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (jumpPointerIdRef.current !== e.pointerId) return;
    jumpPointerIdRef.current = null;
    setJumpPressedUI(false);
    engineRef.current?.releaseJump();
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

  const mins = Math.floor(hud.remainingSec / 60);
  const secs = hud.remainingSec % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const isUrgent = hud.remainingSec <= 10;

  return (
    <div
      {...(controlMode === 'touch' ? touchHandlers : {})}
      className="fixed inset-0 z-[40] max-w-[430px] mx-auto w-full h-[100dvh] overflow-hidden bg-[#0E181E] select-none touch-none"
      style={{ touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
    >
      <BotTakeoverNoticePill message={botNotice} />
      {/* FULL-BLEED 60 FPS COURTYARD PLATFORMER CANVAS */}
      <canvas ref={canvasRef} className="w-full h-full block touch-none" />
      {controlMode === 'touch' && <FloatingTouchRing ring={ring} />}

      {/* FLOATING DARK-FROSTED GOLD-RIMMED TOP HUD */}
      <header
        data-hud-control="true"
        className="pointer-events-none absolute top-0 inset-x-0 z-20 px-2.5 pt-[max(10px,env(safe-area-inset-top))] space-y-1.5"
      >
        {/* Row 1: Back + Logo + MONSOON LANE + Lv.X + ? */}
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
            <div className="min-w-0">
              <h1 className="font-display font-black text-[19px] sm:text-[21px] leading-[0.95] tracking-wider text-embossed-gold uppercase">
                MONSOON LANE
              </h1>
              <span className="text-[9.5px] font-bold tracking-wider text-amber-100/80 uppercase block truncate">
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
              ariaLabel="Pause Monsoon Lane"
            />
            <HelpGuideButton
              onClick={() => setModalMode('guide')}
              sizeClass="w-8 h-8 text-sm"
              ariaLabel="Monsoon Lane How to Play"
            />
          </div>
        </div>

        {/* Row 2: Mission Kites Pill + Paw Coins + 3 Coral Diamond Lives + Timer */}
        <div className="pointer-events-auto flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 min-w-0">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/80 backdrop-blur-md border border-amber-300/40 shadow-lg min-w-0">
              <MiniKiteSvg />
              <span className="font-display font-black text-[11px] tracking-wider text-amber-100 uppercase whitespace-nowrap tabular-nums">
                RESCUE THE KITE &bull; {hud.kitesRescued} / {hud.totalKites}
              </span>
            </div>
            <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-slate-950/80 backdrop-blur-md border border-amber-300/35 shadow shrink-0">
              <MiniPawCoinSvg />
              <span className="font-sans font-extrabold text-[11px] text-amber-200 tabular-nums">
                {hud.coinsCollected}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-0.5 px-2 py-1 rounded-full bg-slate-950/75 backdrop-blur-md border border-amber-300/30">
              {[0, 1, 2].map((i) => (
                <LifeDiamondSvg key={i} active={i < hud.livesRemaining} />
              ))}
            </div>

            <div
              className={`px-2.5 py-1 rounded-full border-2 shrink-0 transition-colors ${
                isUrgent
                  ? 'border-red-400/90 bg-red-950/90 shadow-[0_6px_16px_rgba(0,0,0,0.58)]'
                  : 'border-amber-300/65 bg-gradient-to-b from-amber-900/75 to-slate-950/90 shadow-[0_6px_14px_rgba(0,0,0,0.48)]'
              }`}
            >
              <span
                className={`font-sans font-extrabold text-[12px] tabular-nums leading-none ${
                  isUrgent ? 'text-red-200' : 'text-amber-100'
                }`}
              >
                {formattedTime}
              </span>
            </div>
          </div>
        </div>

        {/* Real-Player Summit Progress Bar (Multiplayer Room) OR Live VS Rival Pill */}
        {isRoomMatch && (hud.roomRunners.length > 0 || sortedRoomPlayers.length > 0) ? (
          <div className="pointer-events-none flex justify-center pt-0.5 px-1">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-2.5 py-1 rounded-full bg-[#0E131E]/90 border border-[#DAB36C]/45 shadow-md max-w-full">
              {(hud.roomRunners.length > 0
                ? hud.roomRunners
                : sortedRoomPlayers.map((p) => {
                    const roomMode = liveRoom?.roomFormat === 'team_2v2' ? 'team_2v2' : 'ffa';
                    const idMeta = getPlayerIdentity(p.id, activeProgress.playerId, sortedRoomPlayers, roomMode);
                    return {
                      id: p.id,
                      name: idMeta.label,
                      colorHex: idMeta.colorHex,
                      isSelf: idMeta.isSelf,
                      isTeammate: idMeta.isTeammate,
                      isBotControlled: idMeta.isBotControlled,
                      teamName: idMeta.teamName,
                      progressPct: 0,
                      kitesRescued: 0,
                    };
                  })
              ).map((runner) => (
                <div
                  key={runner.id}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 border ${
                    runner.isSelf
                      ? 'bg-[#1D160B] border-[#F6D365]/60 text-[#FEF3C7]'
                      : 'bg-slate-900/80 border-slate-700/80 text-slate-200'
                  }`}
                >
                  {runner.isBotControlled ? (
                    <BotAvatarIcon className="w-3.5 h-3.5 shrink-0" accentColor={runner.colorHex} />
                  ) : (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: runner.colorHex }}
                    />
                  )}
                  {runner.isBotControlled && <BotBadge />}
                  <span className="truncate max-w-[68px] uppercase tracking-wider">
                    {runner.name}
                  </span>
                  {runner.isSelf && (
                    <span className="px-1 rounded bg-[#D4AF37] text-[#17120A] text-[8px] font-black leading-tight">
                      YOU
                    </span>
                  )}
                  {runner.teamName && !runner.isSelf && (
                    <span
                      className={`text-[8px] font-black uppercase ${
                        runner.teamName === 'GOLD' ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {runner.teamName === 'GOLD' ? 'G' : 'E'}
                    </span>
                  )}
                  <span className="text-amber-200 tabular-nums">{runner.progressPct}%</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          effectiveRivalMode && (
            <div className="pointer-events-none flex justify-center pt-0.5">
              <div className="px-3 py-1 rounded-full bg-[#0E131E]/90 border border-[#DAB36C]/50 flex items-center gap-2 shadow-md">
                <img
                  src={effectiveRivalMode.portrait}
                  alt={effectiveRivalMode.name}
                  className="w-4 h-4 rounded-full object-contain bg-[#182032]"
                />
                <span className="font-display font-black text-[11px] tracking-wider text-[#FDE68A] tabular-nums">
                  {effectiveRivalMode.name.toUpperCase()} &bull; {hud.rivalProgressPct}%
                </span>
                <span className="text-[10px] font-bold text-slate-300 tabular-nums">
                  YOU {hud.progressPct}%
                </span>
              </div>
            </div>
          )
        )}
      </header>

      <LevelTwistBanner
        level={levelCfg.level}
        twist={levelCfg.activeTwist}
        isBossLevel={levelCfg.isBossLevel}
        triggerKey={`${levelCfg.level}_${runSeed}`}
      />

      {/* Auto-fading full-screen gesture hint OR optional Classic Arrow Buttons */}
      {controlMode === 'touch' ? (
        <TouchControlHint
          text="SLIDE LEFT TO MOVE • TAP RIGHT TO JUMP"
          visible={hintVisible && !showHowToPlay && !outcome}
        />
      ) : (
        <div
          data-hud-control="true"
          className="pointer-events-none absolute bottom-0 inset-x-0 z-20 px-4 pb-[max(16px,env(safe-area-inset-bottom))] flex items-end justify-between"
        >
          {/* Bottom-Left Ergonomic Dual Run Slide Pad (< and >) */}
          <div
            ref={leftPadRef}
            data-hud-control="true"
            onPointerDown={handlePadPointerDown}
            onPointerMove={handlePadPointerMove}
            onPointerUp={handlePadPointerUp}
            onPointerCancel={handlePadPointerUp}
            role="group"
            aria-label="Run direction controls"
            className="pointer-events-auto flex items-center gap-2.5 touch-none select-none"
          >
            <div
              className={`w-[62px] h-[54px] rounded-2xl border-2 flex items-center justify-center backdrop-blur-md transition-all ${
                activeMoveDir === -1
                  ? 'border-amber-200 bg-amber-500/40 shadow-[0_4px_12px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.22)] scale-95'
                  : 'border-[#C6933E]/70 bg-gradient-to-b from-[#3A2D1E]/90 to-[#18120B]/92 shadow-[0_6px_16px_rgba(0,0,0,0.65)]'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none">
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
              className={`w-[62px] h-[54px] rounded-2xl border-2 flex items-center justify-center backdrop-blur-md transition-all ${
                activeMoveDir === 1
                  ? 'border-amber-200 bg-amber-500/40 shadow-[0_4px_12px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.22)] scale-95'
                  : 'border-[#C6933E]/70 bg-gradient-to-b from-[#3A2D1E]/90 to-[#18120B]/92 shadow-[0_6px_16px_rgba(0,0,0,0.65)]'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none">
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

          {/* Bottom-Right Beveled Golden JUMP Button (Independent Multi-Touch) */}
          <button
            type="button"
            data-hud-control="true"
            onPointerDown={handleJumpPointerDown}
            onPointerUp={handleJumpPointerUp}
            onPointerCancel={handleJumpPointerUp}
            aria-label="Jump and double-jump"
            className={`pointer-events-auto touch-none select-none w-[76px] h-[76px] rounded-full border-2 flex flex-col items-center justify-center transition-all ${
              jumpPressedUI
                ? 'border-[#FFFBEB] scale-95 shadow-[0_4px_14px_rgba(0,0,0,0.65),inset_0_2px_4px_rgba(0,0,0,0.25)]'
                : 'border-[#FDE68A]/85 shadow-[0_10px_24px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(255,255,255,0.3)]'
            }`}
            style={{
              background:
                'radial-gradient(circle at 32% 28%, #FFFBEB 0%, #FACC15 35%, #D97706 78%, #78350F 100%)',
            }}
          >
            <DoubleUpChevronSvg />
            <span className="font-display text-[17px] font-black uppercase tracking-wider text-[#2B1403] leading-none -mt-0.5">
              JUMP
            </span>
          </button>
        </div>
      )}

      {/* FRAMELESS SPATIAL VICTORY / DEFEAT OVERLAY */}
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
              : outcome.reason === 'no_lives'
              ? 'SPLASHED!'
              : outcome.reason === 'rival_won'
              ? 'RIVAL FINISHED!'
              : 'TIME UP!'
          }
          subtitle={
            trialContext
              ? trialContext.mode === 'bounty'
                ? outcome.won
                  ? `Defeated ${trialContext.rivalName} • ${trialContext.targetDesc}`
                  : `Missed ${trialContext.targetDesc} • Stake forfeited`
                : `Gauntlet Stage ${trialContext.stageIndex}/5 • ${outcome.kitesRescued}/${outcome.totalKites} Kites`
              : effectiveRivalMode
              ? outcome.won
                ? `DEFEATED ${effectiveRivalMode.name.toUpperCase()}!`
                : `${effectiveRivalMode.name} reached the kite first • Rematch!`
              : outcome.won
              ? `Monsoon Lane • Level ${level} Cleared`
              : `Rescued ${outcome.kitesRescued} / ${outcome.totalKites} Kites • ${outcome.coinsCollected} Coins`
          }
          stars={outcome.stars}
          gemsEarned={outcome.gemsEarned}
          statLabel="KITES RESCUED"
          statValue={`${outcome.kitesRescued} / ${outcome.totalKites}`}
          statSublabel={
            trialContext
              ? trialContext.targetDesc
              : effectiveRivalMode
              ? `Duel vs ${effectiveRivalMode.name}`
              : `${outcome.coinsCollected} Paw Coins`
          }
          gameId="monsoonlane"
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
          gameId="monsoonlane"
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

export default MonsoonLaneGame;
