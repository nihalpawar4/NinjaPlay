import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameComponentProps } from '../registry';
import { resolveMatchOutcomeMeta } from '../../engine/trialsEngine';
import { getStackStormLevel, SOLO_CHALLENGERS } from '../../engine/levelEngine';
import { StackPhysicsSimulation, StackTelemetry } from './stackPhysics';
import { STACK_PIECE_SPECS, renderPieceThumbnail } from './stackObjects';
import {
  AvatarId,
  GameRoom,
  StackStormDropRecord,
  StackStormMode,
  StackStormPieceId,
} from '../../types/game';
import { useGameContext } from '../../context/GameContext';
import { backend } from '../../services/backend';
import { asArray, asRecord } from '../../utils/rtdbSafe';
import { getPlayerIdentity } from '../../utils/playerIdentity';
import { BotAvatarIcon, BotBadge, BotTakeoverNoticePill } from '../../components/BotAvatarIcon';
import { useRoomMatchLifecycle } from '../../hooks/useRoomMatchLifecycle';
import { sfx } from '../../utils/sfx';
import { useParticleBurst } from '../../components/ParticleBurst';
import { MatchResultOverlay } from '../../components/MatchResultOverlay';
import { HelpGuideButton, HowToPlayModal } from '../../components/HowToPlayModal';
import { LevelTwistBanner } from '../../components/LevelTwistBanner';
import { hasSeenTutorial } from '../../data/gameInstructions';
import { BackRoundButton, PauseHudButton, SoundHudButton } from '../../components/HudChrome';
import { CrossedSwordsIcon, NinjaPlayLogo } from '../../assets/svg/Icons';
import { AvatarSvg } from '../../assets/svg/AnimalAvatars';
import {
  FloatingTouchRing,
  TouchControlHint,
  useAutoFadeControlHint,
  useControlModePreference,
  useGameTouchControls,
} from '../../hooks/useGameTouchControls';

const RotateArrowSvg: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={className} fill="none">
    <path
      d="M8 12 A9 9 0 0 1 24 12"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <polygon points="26,14 25.5,7.5 19.8,11.8" fill="currentColor" />
    <path
      d="M24 20 A9 9 0 0 1 8 20"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <polygon points="6,18 6.5,24.5 12.2,20.2" fill="currentColor" />
  </svg>
);

const WindSwirlSvg: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d="M3 8.5 H15.5 C17.5 8.5 19 7.1 19 5.5 C19 4 17.6 3 16 3 C14.6 3 13.7 3.8 13.4 4.8"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M3 12.5 H19 C20.6 12.5 21.8 13.7 21.8 15.2 C21.8 16.8 20.4 18 18.8 18 C17.5 18 16.6 17.2 16.3 16.2"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path d="M3 16.5 H11.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

const ChevronArrowSvg: React.FC<{ dir: 'left' | 'right'; className?: string }> = ({
  dir,
  className = 'w-4 h-4',
}) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d={dir === 'left' ? 'M15 5 L8 12 L15 19' : 'M9 5 L16 12 L9 19'}
      stroke="currentColor"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SoloNinjaSvg: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <circle cx="12" cy="7.5" r="4" fill="currentColor" />
    <path d="M4.5 20 C4.5 15.6 7.9 13 12 13 C16.1 13 19.5 15.6 19.5 20 Z" fill="currentColor" />
  </svg>
);

const CoopTeamSvg: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <circle cx="9" cy="8" r="3.3" fill="currentColor" />
    <circle cx="16.5" cy="9.2" r="2.6" fill="currentColor" fillOpacity="0.82" />
    <path d="M2.5 19.5 C2.5 15.8 5.4 13.5 9 13.5 C12.6 13.5 15.5 15.8 15.5 19.5 Z" fill="currentColor" />
    <path d="M15.5 19.5 C15.8 16.8 17.5 14.8 20.5 14.8 C21.2 14.8 21.8 15.2 22 15.5 V19.5 Z" fill="currentColor" fillOpacity="0.82" />
  </svg>
);

interface TurnPlayer {
  id: string;
  name: string;
  avatarId: AvatarId;
  isHuman: boolean;
  isBot: boolean;
  isBotControlled?: boolean;
  colorHex?: string;
  accentHex?: string;
  isSelf?: boolean;
  isTeammate?: boolean;
  teamName?: 'GOLD' | 'EMERALD' | null;
}

interface RoundOutcome {
  won: boolean;
  reason: 'goal' | 'survived' | 'collapsed' | 'out_of_pieces';
  stars: number;
  gemsEarned: number;
  peakHeightM: number;
  droppedCount: number;
}

const INITIAL_TELEMETRY: StackTelemetry = {
  currentHeightM: 0,
  peakHeightM: 0,
  plankAngleDeg: 0,
  windKmh: 0,
  settled: true,
  stabilizingProgress: 0,
  collapsed: false,
  collapseReason: null,
  droppedCount: 0,
};

export const StackStormGame: React.FC<GameComponentProps> = ({
  level,
  progress,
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
  const activeProgress = ctxProgress ?? progress;
  const [controlMode] = useControlModePreference();
  const levelCfg = useMemo(() => getStackStormLevel(level), [level]);
  const { burst, burstCenter } = useParticleBurst();
  const [modalMode, setModalMode] = useState<'guide' | 'pause' | null>(() =>
    hasSeenTutorial('stackstorm') ? null : 'guide'
  );
  const showHowToPlay = modalMode !== null;
  const pausedRef = useRef<boolean>(showHowToPlay);
  pausedRef.current = showHowToPlay;
  const handleToggleSound = useCallback(() => {
    const muted = sfx.toggleMute();
    updateProgress?.((prev) => ({ ...prev, soundMuted: muted }));
  }, [updateProgress]);

  // Room sync state (when playing via Friends Room)
  const [liveRoom, setLiveRoom] = useState<GameRoom | null>(initialRoom ?? null);
  const isRoomMatch = Boolean(initialRoom?.code || liveRoom?.code);
  const effectiveRivalMode = isRoomMatch ? null : rivalMode;
  const { sortedRoomPlayers, effectiveHostUid, botNotice } = useRoomMatchLifecycle(
    isRoomMatch ? liveRoom : null,
    progress.playerId
  );
  const effectiveHostUidRef = useRef<string>(effectiveHostUid);
  effectiveHostUidRef.current = effectiveHostUid;
  const botVirtualHeightsRef = useRef<Map<string, number>>(new Map());
  const lastBotScoreSyncRef = useRef<number>(0);
  const lastRoomMatchIdRef = useRef<string | null>(
    initialRoom?.stackStormMatch?.matchId ?? null
  );

  const [mode, setMode] = useState<StackStormMode>(() => {
    if (initialRoom?.stackStormMatch?.mode) return initialRoom.stackStormMatch.mode;
    if (initialRoom?.gameMode) return initialRoom.gameMode;
    if (rivalMode && !initialRoom?.code) return 'solo';
    return initialRoom ? 'coop' : 'solo';
  });

  useEffect(() => {
    if (effectiveRivalMode && !isRoomMatch) {
      setMode('solo');
    }
  }, [isRoomMatch, effectiveRivalMode]);

  const [rivalHeightM, setRivalHeightM] = useState<number>(0);
  const rivalHeightRef = useRef<number>(0);

  // Match roster: strictly real joined players in rooms (ZERO bots, preserving takeover state)
  const turnPlayers: TurnPlayer[] = useMemo(() => {
    if (isRoomMatch && liveRoom) {
      const roomMode = liveRoom.roomFormat === 'team_2v2' ? 'team_2v2' : 'ffa';
      const roomParticipants = asArray(liveRoom.stackStormMatch?.participants).filter(
        (p) => !p.isBot
      );

      const baseRoster =
        sortedRoomPlayers.length > 0
          ? sortedRoomPlayers.map((rp) => {
              const pMatch = roomParticipants.find((pt) => pt.id === rp.id);
              return {
                id: rp.id,
                name: pMatch?.name ?? rp.name,
                avatarId: pMatch?.avatarId ?? rp.avatarId,
                isHuman: !rp.isBotControlled,
                isBot: false,
                isBotControlled: Boolean(rp.isBotControlled),
              };
            })
          : roomParticipants.map((p) => ({
              id: p.id,
              name: p.name,
              avatarId: p.avatarId,
              isHuman: true,
              isBot: false,
              isBotControlled: false,
            }));

      const identityRoster =
        sortedRoomPlayers.length > 0
          ? sortedRoomPlayers
          : baseRoster.map((b) => ({
              id: b.id,
              name: b.name,
              avatarId: b.avatarId,
              level: 1,
              isHost: false,
              ready: true,
            }));

      if (baseRoster.length > 0) {
        return baseRoster.map((p) => {
          const idMeta = getPlayerIdentity(p.id, progress.playerId, identityRoster, roomMode);
          return {
            ...p,
            colorHex: idMeta.colorHex,
            accentHex: idMeta.accentHex,
            isSelf: idMeta.isSelf,
            isTeammate: idMeta.isTeammate,
            teamName: idMeta.teamName,
          };
        });
      }
    }

    if (mode === 'solo') {
      return [
        {
          id: progress.playerId,
          name: progress.playerName,
          avatarId: progress.avatarId,
          isHuman: true,
          isBot: false,
        },
      ];
    }

    const challengerPicks = SOLO_CHALLENGERS.slice(0, levelCfg.botCount).map((b) => ({
      id: b.id,
      name: b.name,
      avatarId: b.avatarId,
      isHuman: false,
      isBot: true,
    }));

    return [
      {
        id: progress.playerId,
        name: progress.playerName,
        avatarId: progress.avatarId,
        isHuman: true,
        isBot: false,
      },
      ...challengerPicks,
    ];
  }, [isRoomMatch, liveRoom, mode, progress.avatarId, progress.playerId, progress.playerName, levelCfg.botCount, sortedRoomPlayers]);

  // Gameplay turn & interactive aiming state
  const [runSeed, setRunSeed] = useState(1);
  const [pieceIndex, setPieceIndex] = useState(0);
  const [turnIndex, setTurnIndex] = useState(0);
  const [aimXNorm, setAimXNorm] = useState(0);
  const [aimAngleDeg, setAimAngleDeg] = useState(0);
  const [isSettlingDrop, setIsSettlingDrop] = useState(false);
  const [telemetry, setTelemetry] = useState<StackTelemetry>(INITIAL_TELEMETRY);
  const [outcome, setOutcome] = useState<RoundOutcome | null>(null);
  const [screenShake, setScreenShake] = useState(false);

  // Refs for 60fps canvas & Matter loop without React re-render stalls
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nextThumbRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<StackPhysicsSimulation | null>(null);
  const aimXRef = useRef(0);
  const aimAngleRef = useRef(0);
  const currentPieceIdRef = useRef<StackStormPieceId>('oakBeam');
  const lastDropperIdRef = useRef<string>(progress.playerId);
  const draggingRef = useRef(false);
  const hoveringVisibleRef = useRef(true);
  const outcomeLockedRef = useRef(false);
  const appliedRoomDropIdsRef = useRef<Set<string>>(new Set());
  const settleTimerRef = useRef<number | null>(null);
  const botTimerRef = useRef<number | null>(null);
  const lastTelemetrySyncRef = useRef(0);
  const liveRoomRef = useRef<GameRoom | null>(liveRoom);
  liveRoomRef.current = liveRoom;
  const lastScoreSyncRef = useRef(0);
  const lastSyncedHeightRef = useRef(-1);

  aimXRef.current = aimXNorm;
  aimAngleRef.current = aimAngleDeg;

  const activePlayer = turnPlayers[turnIndex % turnPlayers.length] ?? turnPlayers[0];
  const isMyTurn =
    !outcome &&
    !isSettlingDrop &&
    pieceIndex < levelCfg.pieceSequence.length &&
    activePlayer?.id === progress.playerId;

  const isMyTurnRef = useRef(false);
  isMyTurnRef.current = Boolean(isMyTurn);
  const isRoomMatchRef = useRef(isRoomMatch);
  isRoomMatchRef.current = isRoomMatch;
  const { visible: hintVisible, dismissHint } = useAutoFadeControlHint(
    `${levelCfg.level}_${runSeed}_${controlMode}`,
    controlMode === 'touch'
  );

  const currentPieceId: StackStormPieceId =
    levelCfg.pieceSequence[Math.min(pieceIndex, levelCfg.pieceSequence.length - 1)] ?? 'oakBeam';
  const nextPieceId: StackStormPieceId | null =
    pieceIndex + 1 < levelCfg.pieceSequence.length ? levelCfg.pieceSequence[pieceIndex + 1] : null;
  currentPieceIdRef.current = currentPieceId;

  hoveringVisibleRef.current =
    !outcome &&
    !isSettlingDrop &&
    pieceIndex < levelCfg.pieceSequence.length &&
    (!isRoomMatch || activePlayer?.id === progress.playerId || activePlayer?.isBot);

  // Publish live status presence
  useEffect(() => {
    backend.publishPresence(progress, 'Stack Storm');
  }, [progress]);

  // Render next piece preview thumbnail whenever nextPieceId updates
  useEffect(() => {
    if (nextThumbRef.current && nextPieceId) {
      renderPieceThumbnail(nextThumbRef.current, nextPieceId);
    }
  }, [nextPieceId, runSeed]);

  const finishRound = useCallback(
    (result: RoundOutcome) => {
      if (outcomeLockedRef.current) return;
      outcomeLockedRef.current = true;
      hoveringVisibleRef.current = false;

      const matchId = isRoomMatch && liveRoom
        ? liveRoom.code
        : effectiveRivalMode
        ? `stack_${effectiveRivalMode.rivalId}_${runSeed}_${Date.now()}`
        : `stack_${level}_${runSeed}`;

      let effectiveWon = result.won;
      if (effectiveRivalMode) {
        const beatRivalHeight = result.peakHeightM >= Math.max(0.8, rivalHeightRef.current - 0.05);
        effectiveWon = result.won ? beatRivalHeight || result.reason === 'goal' : false;
      }

      const meta = resolveMatchOutcomeMeta({
        gameId: 'stackstorm',
        level,
        baseWon: effectiveWon,
        stars: result.stars,
        progress,
        closeEffort: result.peakHeightM >= 2.0,
        metricValue: result.peakHeightM,
        trialContext,
        rivalMode: effectiveRivalMode,
      });

      const finalOutcome: RoundOutcome = {
        ...result,
        won: meta.won,
        stars: meta.stars,
        gemsEarned: meta.gemsEarned,
      };
      setOutcome(finalOutcome);

      if (meta.isTrial) {
        if (meta.won) {
          sfx.win();
          burstCenter('gold', 46);
        } else {
          sfx.playTowerCollapse();
          setScreenShake(true);
          window.setTimeout(() => setScreenShake(false), 450);
        }
        onTrialComplete?.({
          won: meta.won,
          stars: meta.stars,
          gemsEarned: meta.gemsEarned,
          metricValue: result.peakHeightM,
          matchId,
        });
        onProgressTick?.('matches', 1);
      } else if (meta.won) {
        sfx.win();
        burstCenter('gold', 46);
        onWinLevel({
          gameId: 'stackstorm',
          level,
          stars: meta.stars,
          gemsEarned: meta.gemsEarned,
          linesCompleted: Math.max(1, Math.round(result.peakHeightM)),
          bestHeightM: result.peakHeightM,
          matchId,
          rivalId: effectiveRivalMode?.rivalId,
        });
      } else {
        sfx.playTowerCollapse();
        setScreenShake(true);
        window.setTimeout(() => setScreenShake(false), 450);
        onProgressTick?.('matches', 1, meta.gemsEarned, matchId);
      }

      if (isRoomMatch && liveRoom && effectiveHostUidRef.current === progress.playerId) {
        const nextMatchState = liveRoom.stackStormMatch
          ? {
              ...liveRoom.stackStormMatch,
              status: meta.won ? ('won' as const) : ('collapsed' as const),
              winnerId: meta.won ? progress.playerId : null,
              bestHeightM: Math.max(liveRoom.stackStormMatch.bestHeightM, result.peakHeightM),
            }
          : undefined;
        backend
          .updateRoom({
            ...liveRoom,
            status: 'finished',
            stackStormMatch: nextMatchState,
            updatedAt: Date.now(),
          })
          .catch(() => {});
      }
    },
    [burstCenter, effectiveRivalMode, isRoomMatch, level, liveRoom, onProgressTick, onTrialComplete, onWinLevel, progress, runSeed, trialContext]
  );

  // Initialize & run the Matter.js physics + DPR Canvas RAF simulation loop
  useEffect(() => {
    outcomeLockedRef.current = false;
    appliedRoomDropIdsRef.current.clear();
    setOutcome(null);
    setPieceIndex(0);
    setTurnIndex(0);
    setAimXNorm(0);
    setAimAngleDeg(0);
    setIsSettlingDrop(false);
    setTelemetry(INITIAL_TELEMETRY);
    rivalHeightRef.current = effectiveRivalMode ? 0.2 : 0;
    setRivalHeightM(effectiveRivalMode ? 0.2 : 0);
    lastDropperIdRef.current = progress.playerId;

    const sim = new StackPhysicsSimulation(levelCfg, {
      onImpact: (heavy) => {
        sfx.playBlockLand(heavy);
      },
      onCollapse: (reason) => {
        if (outcomeLockedRef.current) return;
        const snap = sim.getTelemetry();
        // In Versus mode: if another player / AI toppled the tower on their own drop after stack was standing,
        // the human player survives and wins if they weren't the clumsy last dropper!
        const causedByOpponent =
          mode === 'versus' &&
          turnPlayers.length > 1 &&
          lastDropperIdRef.current !== progress.playerId &&
          snap.droppedCount >= 2;

        if (causedByOpponent) {
          finishRound({
            won: true,
            reason: 'survived',
            stars: snap.peakHeightM >= levelCfg.targetHeightM * 0.85 ? 3 : 2,
            gemsEarned: levelCfg.gemReward + 6,
            peakHeightM: snap.peakHeightM,
            droppedCount: snap.droppedCount,
          });
        } else {
          finishRound({
            won: false,
            reason: reason === 'out_of_pieces' ? 'out_of_pieces' : 'collapsed',
            stars: 0,
            gemsEarned: snap.peakHeightM >= 2.0 ? 5 : 0,
            peakHeightM: snap.peakHeightM,
            droppedCount: snap.droppedCount,
          });
        }
      },
    });

    simRef.current = sim;

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(40, Math.max(8, now - lastTime));
      lastTime = now;

      const t = sim.step(dt, !outcomeLockedRef.current && !pausedRef.current);

      if (effectiveRivalMode && !outcomeLockedRef.current && !pausedRef.current) {
        const rivalCapM = Number(
          Math.max(1.2, levelCfg.targetHeightM * (0.72 + effectiveRivalMode.skillFactor * 0.28)).toFixed(2)
        );
        const climbRateMPerSec = 0.055 + effectiveRivalMode.skillFactor * 0.095;
        rivalHeightRef.current = Math.min(
          rivalCapM,
          rivalHeightRef.current + (climbRateMPerSec * dt) / 1000
        );
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const cssW = canvas.clientWidth || 360;
          const cssH = canvas.clientHeight || 520;
          const targetW = Math.round(cssW * dpr);
          const targetH = Math.round(cssH * dpr);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }

          ctx.save();
          ctx.scale(dpr, dpr);
          sim.render(ctx, cssW, cssH, {
            visible: hoveringVisibleRef.current,
            pieceId: currentPieceIdRef.current,
            xNorm: aimXRef.current,
            angleDeg: aimAngleRef.current,
          });
          ctx.restore();
        }
      }

      // Throttle telemetry state updates cleanly (~20fps UI HUD updates, 60fps canvas rendering)
      if (now - lastTelemetrySyncRef.current > 50) {
        lastTelemetrySyncRef.current = now;
        setTelemetry(t);
        if (effectiveRivalMode) {
          setRivalHeightM(Number(rivalHeightRef.current.toFixed(1)));
        }
        const curRoom = liveRoomRef.current;
        if (
          isRoomMatchRef.current &&
          curRoom?.code &&
          !outcomeLockedRef.current &&
          now - lastScoreSyncRef.current > 240 &&
          Math.abs(t.currentHeightM - lastSyncedHeightRef.current) >= 0.04
        ) {
          lastScoreSyncRef.current = now;
          lastSyncedHeightRef.current = t.currentHeightM;
          backend
            .updateStackHeightScore(curRoom.code, progress.playerId, t.currentHeightM)
            .catch(() => {});
        }
        // Host-driven 3 Hz fair tower height simulation for disconnected isBotControlled players
        if (
          isRoomMatchRef.current &&
          curRoom?.code &&
          curRoom.status === 'playing' &&
          !outcomeLockedRef.current &&
          !pausedRef.current &&
          effectiveHostUidRef.current === progress.playerId &&
          now - lastBotScoreSyncRef.current > 320
        ) {
          lastBotScoreSyncRef.current = now;
          const roomPlayersNow = asArray(curRoom.players);
          const roomScoresNow = asRecord<number>(curRoom.stackStormMatch?.scores);
          for (const rp of roomPlayersNow) {
            if (!rp.isBotControlled || rp.id === progress.playerId) continue;
            const prevBotH =
              botVirtualHeightsRef.current.get(rp.id) ?? Number(roomScoresNow[rp.id] ?? 0);
            const botCap = Number((levelCfg.targetHeightM * 0.92).toFixed(2));
            const phase = ((now / 1000 + rp.id.charCodeAt(0)) % 9);
            const wobbleDelta = phase > 7.4 ? -0.04 : 0.032;
            const nextBotH = Number(
              Math.max(0.2, Math.min(botCap, prevBotH + wobbleDelta)).toFixed(2)
            );
            botVirtualHeightsRef.current.set(rp.id, nextBotH);
            void backend.updateStackHeightScore(curRoom.code, rp.id, nextBotH);
          }
        }
      }

      // Check victory stability hold (2.2s continuous >= targetHeightM)
      if (!outcomeLockedRef.current && !t.collapsed && t.stabilizingProgress >= 1) {
        const leftoverPieces = Math.max(0, levelCfg.pieceLimit - t.droppedCount);
        const stars = leftoverPieces >= 2 && Math.abs(t.plankAngleDeg) < 12 ? 3 : leftoverPieces >= 1 ? 2 : 1;
        const starBonusGems = stars === 3 ? 8 : stars === 2 ? 4 : 0;
        finishRound({
          won: true,
          reason: 'goal',
          stars,
          gemsEarned: levelCfg.gemReward + starBonusGems,
          peakHeightM: Math.max(t.currentHeightM, t.peakHeightM),
          droppedCount: t.droppedCount,
        });
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
      sim.destroy();
      simRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelCfg, mode, runSeed]);

  // Execute a physics piece drop cleanly and advance turns once settled
  const executePieceDrop = useCallback(
    (pieceId: StackStormPieceId, xNorm: number, angleDeg: number, dropperId: string, recordToRoom: boolean) => {
      const sim = simRef.current;
      if (!sim || outcomeLockedRef.current) return;

      lastDropperIdRef.current = dropperId;
      setIsSettlingDrop(true);
      sim.dropPiece(pieceId, xNorm, angleDeg);
      sfx.softTap();
      onProgressTick?.('calls', 1);

      const usedPieceIdx = pieceIndex;
      const nextPieceIdx = pieceIndex + 1;
      const nextTurnIdx = (turnIndex + 1) % turnPlayers.length;

      // Sync drop to live multiplayer room if playing online/friends
      if (recordToRoom && isRoomMatch && liveRoom) {
        const dropRec: StackStormDropRecord = {
          id: `${dropperId}-${usedPieceIdx}-${Date.now()}`,
          pieceId,
          playerId: dropperId,
          xNorm,
          angleDeg,
          droppedAt: Date.now(),
        };
        appliedRoomDropIdsRef.current.add(dropRec.id);
        const currentMatch = liveRoom.stackStormMatch;
        if (currentMatch) {
          const prevDrops = asArray(currentMatch.drops);
          const nextOrder = asArray(currentMatch.turnOrder);
          const nextTurnUid =
            nextOrder.length > 0
              ? nextOrder[nextTurnIdx % nextOrder.length] ?? ''
              : turnPlayers[nextTurnIdx % Math.max(1, turnPlayers.length)]?.id ?? '';
          const peakH = Math.max(currentMatch.bestHeightM || 0, sim.getTelemetry().peakHeightM);
          backend
            .updateRoom({
              ...liveRoom,
              stackStormMatch: {
                ...currentMatch,
                currentPieceIndex: nextPieceIdx,
                turnIndex: nextTurnIdx,
                currentTurnIndex: nextTurnIdx,
                currentTurnUid: nextTurnUid,
                turnStartedAt: Date.now(),
                drops: [...prevDrops, dropRec],
                scores: {
                  ...asRecord(currentMatch.scores),
                  [dropperId]: Number(peakH.toFixed(2)),
                },
                bestHeightM: peakH,
              },
              updatedAt: Date.now(),
            })
            .catch(() => {});
        }
      }

      // Wait briefly (~650ms..1900ms) for piece impact & initial balance before handing turn over
      let elapsedWait = 0;
      const pollSettle = () => {
        if (outcomeLockedRef.current || !simRef.current) return;
        elapsedWait += 140;
        const settled = simRef.current.isSettled();
        const t = simRef.current.getTelemetry();

        if (t.collapsed) return;

        // If goal already reached & currently holding steady, pause further turn drops
        if (t.stabilizingProgress > 0.05 && t.currentHeightM >= levelCfg.targetHeightM) {
          settleTimerRef.current = window.setTimeout(pollSettle, 150);
          return;
        }

        if ((settled && elapsedWait >= 520) || elapsedWait >= 2100) {
          setPieceIndex(nextPieceIdx);
          setTurnIndex(nextTurnIdx);
          setAimAngleDeg(0);
          setIsSettlingDrop(false);

          // Check out-of-pieces condition if final piece settled below targetHeightM
          if (
            nextPieceIdx >= levelCfg.pieceSequence.length &&
            t.currentHeightM < levelCfg.targetHeightM &&
            !outcomeLockedRef.current
          ) {
            window.setTimeout(() => {
              if (outcomeLockedRef.current || !simRef.current) return;
              const finalT = simRef.current.getTelemetry();
              if (!finalT.collapsed && finalT.currentHeightM < levelCfg.targetHeightM && finalT.stabilizingProgress === 0) {
                finishRound({
                  won: false,
                  reason: 'out_of_pieces',
                  stars: 0,
                  gemsEarned: finalT.peakHeightM >= 2.0 ? 5 : 0,
                  peakHeightM: finalT.peakHeightM,
                  droppedCount: finalT.droppedCount,
                });
              }
            }, 900);
          }
          return;
        }

        settleTimerRef.current = window.setTimeout(pollSettle, 140);
      };

      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = window.setTimeout(pollSettle, 460);
    },
    [
      finishRound,
      isRoomMatch,
      levelCfg.pieceSequence.length,
      levelCfg.targetHeightM,
      liveRoom,
      onProgressTick,
      pieceIndex,
      turnIndex,
      turnPlayers.length,
    ]
  );

  // Handle solo challenger turn OR host-driven Bot Takeover turn for disconnected room players
  useEffect(() => {
    if (outcome || isSettlingDrop || showHowToPlay) return;
    if (pieceIndex >= levelCfg.pieceSequence.length) return;
    const isBotTurn = Boolean(activePlayer && (activePlayer.isBot || activePlayer.isBotControlled));
    if (!activePlayer || !isBotTurn) return;
    // In a live multiplayer room, ONLY effectiveHostUid executes bot takeover drops
    if (isRoomMatch && liveRoom && effectiveHostUid !== progress.playerId) return;

    const pieceId = levelCfg.pieceSequence[pieceIndex];
    const delayMs = 780 + Math.round(Math.random() * 350);

    botTimerRef.current = window.setTimeout(() => {
      if (outcomeLockedRef.current || pausedRef.current || !simRef.current) return;
      const choice = simRef.current.chooseBotDropTarget(pieceId);
      setAimXNorm(choice.xNorm);
      setAimAngleDeg(choice.angleDeg);

      botTimerRef.current = window.setTimeout(() => {
        if (outcomeLockedRef.current || pausedRef.current || !simRef.current) return;
        executePieceDrop(pieceId, choice.xNorm, choice.angleDeg, activePlayer.id, isRoomMatch);
      }, 360);
    }, delayMs);

    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    };
  }, [
    activePlayer,
    effectiveHostUid,
    executePieceDrop,
    isRoomMatch,
    isSettlingDrop,
    levelCfg.pieceSequence,
    liveRoom,
    outcome,
    pieceIndex,
    progress.playerId,
    showHowToPlay,
  ]);

  // Subscribe to Live Room updates and replay remote drops deterministically
  useEffect(() => {
    if (!initialRoom?.code) return;
    const unsub = backend.subscribeRoom(initialRoom.code, (updated) => {
      if (!updated) return;
      setLiveRoom(updated);
      const match = updated.stackStormMatch;
      if (!match) return;

      if (
        lastRoomMatchIdRef.current &&
        match.matchId !== lastRoomMatchIdRef.current &&
        updated.status === 'playing'
      ) {
        lastRoomMatchIdRef.current = match.matchId;
        outcomeLockedRef.current = false;
        appliedRoomDropIdsRef.current.clear();
        botVirtualHeightsRef.current.clear();
        lastSyncedHeightRef.current = -1;
        setRunSeed((s) => s + 1);
        return;
      }
      lastRoomMatchIdRef.current = match.matchId;

      for (const dropRec of asArray(match.drops)) {
        if (appliedRoomDropIdsRef.current.has(dropRec.id)) continue;
        appliedRoomDropIdsRef.current.add(dropRec.id);
        if (dropRec.playerId !== progress.playerId && simRef.current && !outcomeLockedRef.current) {
          lastDropperIdRef.current = dropRec.playerId;
          simRef.current.dropPiece(dropRec.pieceId, dropRec.xNorm, dropRec.angleDeg);
          sfx.softTap();
          setPieceIndex(match.currentPieceIndex);
          setTurnIndex(match.turnIndex);
        }
      }

      if (match.status === 'won' && !outcomeLockedRef.current) {
        const snap = simRef.current?.getTelemetry();
        finishRound({
          won: true,
          reason: 'goal',
          stars: 3,
          gemsEarned: levelCfg.gemReward + 6,
          peakHeightM: Math.max(match.bestHeightM, snap?.peakHeightM ?? levelCfg.targetHeightM),
          droppedCount: snap?.droppedCount ?? pieceIndex + 1,
        });
      }
    });
    return unsub;
  }, [finishRound, initialRoom?.code, levelCfg.gemReward, levelCfg.targetHeightM, pieceIndex, progress.playerId]);

  // Interactive Pointer Drag / Tap Aiming on Canvas
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isMyTurn || !simRef.current || pausedRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    const rect = e.currentTarget.getBoundingClientRect();
    setAimXNorm(simRef.current.screenToXNorm(e.clientX, rect));
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current || !isMyTurn || !simRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setAimXNorm(simRef.current.screenToXNorm(e.clientX, rect));
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const handleRotatePiece = useCallback(() => {
    if (!isMyTurn) return;
    sfx.playClick();
    setAimAngleDeg((prev) => (prev + 45) % 360);
  }, [isMyTurn]);

  const handleNudge = useCallback(
    (delta: number) => {
      if (!isMyTurn) return;
      sfx.softTap();
      setAimXNorm((prev) => Math.max(-0.88, Math.min(0.88, Number((prev + delta).toFixed(2)))));
    },
    [isMyTurn]
  );

  const handleDropButton = useCallback(
    (e?: React.MouseEvent<HTMLButtonElement>) => {
      if (!isMyTurn) return;
      if (e) {
        burst(e.clientX, e.clientY, 'gold', 10);
      }
      executePieceDrop(currentPieceId, aimXNorm, aimAngleDeg, progress.playerId, isRoomMatch);
    },
    [aimAngleDeg, aimXNorm, burst, currentPieceId, executePieceDrop, isMyTurn, isRoomMatch, progress.playerId]
  );

  // Keyboard support for desktop convenience
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isMyTurn) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        dismissHint();
        handleNudge(-0.08);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        dismissHint();
        handleNudge(0.08);
      } else if (e.key === 'ArrowUp' || e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        dismissHint();
        handleRotatePiece();
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        dismissHint();
        executePieceDrop(currentPieceId, aimXNorm, aimAngleDeg, progress.playerId, isRoomMatch);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    aimAngleDeg,
    aimXNorm,
    currentPieceId,
    dismissHint,
    executePieceDrop,
    handleNudge,
    handleRotatePiece,
    isMyTurn,
    isRoomMatch,
    progress.playerId,
  ]);

  const syncAimToClientX = useCallback((clientX: number, fallbackRect: DOMRect) => {
    const sim = simRef.current;
    if (!sim) return;
    const rect = canvasRef.current?.getBoundingClientRect() ?? fallbackRect;
    const nextX = sim.screenToXNorm(clientX, rect);
    aimXRef.current = nextX;
    setAimXNorm(nextX);
  }, []);

  const { ring, handlers: touchHandlers } = useGameTouchControls<HTMLDivElement>({
    disabled: controlMode !== 'touch' || showHowToPlay || Boolean(outcome),
    maxRadius: 16,
    recenterDistance: 28,
    onAnyInput: dismissHint,
    onPrimaryStart: ({ clientX, rect }) => {
      if (!isMyTurnRef.current) return;
      syncAimToClientX(clientX, rect);
    },
    onPrimaryMove: ({ clientX, rect }) => {
      if (!isMyTurnRef.current) return;
      syncAimToClientX(clientX, rect);
    },
    onPrimaryEnd: ({ cancelled }) => {
      if (cancelled || controlMode !== 'touch') return;
      if (!isMyTurnRef.current || pausedRef.current) return;
      executePieceDrop(
        currentPieceIdRef.current,
        aimXRef.current,
        aimAngleRef.current,
        progress.playerId,
        isRoomMatchRef.current
      );
    },
  });

  const handleRetry = () => {
    sfx.playClick();
    setRunSeed((s) => s + 1);
  };

  const handleSwitchMode = (nextMode: StackStormMode) => {
    if (isRoomMatch) return;
    sfx.playClick();
    setMode(nextMode);
    setRunSeed((s) => s + 1);
  };

  // Left vertical height ruler calculations
  const roomScores = asRecord(liveRoom?.stackStormMatch?.scores);
  const roomPlayerHeights = isRoomMatch
    ? turnPlayers.map((tp) => {
        const rawH =
          tp.id === progress.playerId
            ? telemetry.currentHeightM
            : Number(roomScores[tp.id] ?? 0);
        return {
          ...tp,
          heightM: Number.isFinite(rawH) ? Math.max(0, rawH) : 0,
        };
      })
    : [];
  const highestRemoteFriendM = roomPlayerHeights
    .filter((p) => p.id !== progress.playerId)
    .reduce((acc, p) => Math.max(acc, p.heightM), 0);
  const isTeamMatch = isRoomMatch && liveRoom?.roomFormat === 'team_2v2';
  const teamGoldTotalM = isTeamMatch
    ? roomPlayerHeights
        .filter((p) => p.teamName === 'GOLD')
        .reduce((acc, p) => acc + p.heightM, 0)
    : 0;
  const teamEmeraldTotalM = isTeamMatch
    ? roomPlayerHeights
        .filter((p) => p.teamName === 'EMERALD')
        .reduce((acc, p) => acc + p.heightM, 0)
    : 0;

  const maxGaugeM = Math.max(
    levelCfg.targetHeightM + 0.5,
    telemetry.currentHeightM + 0.3,
    highestRemoteFriendM + 0.3,
    2.6
  );
  const currentPct = Math.max(4, Math.min(96, (telemetry.currentHeightM / maxGaugeM) * 100));
  const goalPct = Math.max(10, Math.min(92, (levelCfg.targetHeightM / maxGaugeM) * 100));
  const goalMet = telemetry.currentHeightM >= levelCfg.targetHeightM;
  const piecesRemaining = Math.max(0, levelCfg.pieceSequence.length - pieceIndex);
  const absWind = Math.abs(Math.round(telemetry.windKmh));

  return (
    <div
      {...(controlMode === 'touch' ? touchHandlers : {})}
      className={`relative flex flex-col w-full h-full overflow-hidden select-none touch-none transition-transform duration-300 ${
        screenShake ? 'scale-[0.988]' : ''
      }`}
      style={{ touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
    >
      <BotTakeoverNoticePill message={botNotice} />
      {controlMode === 'touch' && <FloatingTouchRing ring={ring} />}
      {/* Top Beveled Header HUD matching reference screenshot */}
      <header
        data-hud-control="true"
        className="relative z-20 flex items-center justify-between gap-2 px-3 pt-2.5 pb-1.5"
      >
        <div className="flex items-center gap-2 min-w-0">
          <BackRoundButton
            onClick={() => {
              sfx.playClick();
              onExit();
            }}
          />
          <NinjaPlayLogo className="w-9 h-9 shrink-0" />
          <div className="flex flex-col leading-none">
            <h1 className="font-display text-[21px] sm:text-2xl font-black uppercase tracking-wider bg-gradient-to-b from-[#FFF1A8] via-[#FBBF24] to-[#B45309] bg-clip-text text-transparent drop-shadow-[0_2px_2px_rgba(0,0,0,0.85)]">
              STACK STORM
            </h1>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80">
              {levelCfg.twist}
            </span>
          </div>
        </div>

        {/* Right Player Turn Portrait Strip */}
        <div className="flex items-center gap-1.5 shrink-0">
          {turnPlayers.map((tp) => {
            const isActive = activePlayer?.id === tp.id && !outcome;
            const isHumanTurnBadge = isActive && tp.id === progress.playerId;
            return (
              <div key={tp.id} className="relative flex flex-col items-center">
                <div
                  className={`w-10 h-10 rounded-xl p-[2px] border transition-all duration-200 ${
                    isActive
                      ? 'bg-[#1D160B] scale-105'
                      : 'bg-stone-900 opacity-90 scale-95'
                  }`}
                  style={{
                    borderColor: tp.colorHex ?? (isActive ? '#F59E0B' : 'rgba(217, 119, 6, 0.45)'),
                    borderWidth: isActive ? 2 : 1.5,
                  }}
                >
                  <div className="w-full h-full rounded-[9px] overflow-hidden bg-slate-900 flex items-center justify-center">
                    {tp.isBotControlled ? (
                      <BotAvatarIcon className="w-8 h-8" accentColor={tp.colorHex} />
                    ) : (
                      <AvatarSvg avatarId={tp.avatarId} />
                    )}
                  </div>
                </div>
                {tp.colorHex && (
                  <span
                    className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border border-[#0B111E]"
                    style={{ backgroundColor: tp.colorHex }}
                  />
                )}
                {isActive ? (
                  <div
                    className="absolute -bottom-2.5 px-1.5 py-[1px] rounded border border-[#FFF3B0] shadow-md"
                    style={{ backgroundColor: tp.colorHex ?? '#F59E0B' }}
                  >
                    <span className="block font-display text-[8px] font-black uppercase tracking-wider text-[#17120A] whitespace-nowrap">
                      {isHumanTurnBadge ? 'YOUR TURN' : `${tp.isBotControlled ? 'BOT • ' : ''}${tp.name}`}
                    </span>
                  </div>
                ) : (
                  tp.isBotControlled ? (
                    <BotBadge className="absolute -bottom-2" />
                  ) : (
                    tp.isSelf &&
                    isRoomMatch && (
                      <div className="absolute -bottom-2 px-1 py-[0.5px] rounded bg-[#D4AF37] border border-[#FFF3B0]">
                        <span className="block font-display text-[7px] font-black uppercase tracking-wider text-[#17120A]">
                          YOU
                        </span>
                      </div>
                    )
                  )
                )}
              </div>
            );
          })}
        </div>
      </header>

      {/* Level Badge + Solo/Versus Mode Switcher + Piece Queue Pill */}
      <div data-hud-control="true" className="relative z-20 flex items-center justify-between px-3 pt-1">
        {/* Mode Switcher when not locked in Friend Room OR Rival Benchmark Pill */}
        {effectiveRivalMode && !isRoomMatch ? (
          <div className="hud-panel px-2.5 py-1 rounded-full border border-[#DAB36C]/55 flex items-center gap-1.5">
            <img
              src={effectiveRivalMode.portrait}
              alt={effectiveRivalMode.name}
              className="w-4 h-4 rounded-full object-contain bg-[#111827]"
            />
            <span className="font-display font-black text-[11px] tracking-wider text-[#FDE68A] tabular-nums">
              {effectiveRivalMode.name.toUpperCase()} &bull; {rivalHeightM.toFixed(1)}m
            </span>
          </div>
        ) : !isRoomMatch ? (
          <div className="hud-panel flex items-center gap-0.5 p-0.5 rounded-full">
            {(
              [
                { id: 'solo', label: 'SOLO' },
                { id: 'coop', label: 'CO-OP' },
                { id: 'versus', label: 'VS' },
              ] as const
            ).map(({ id, label }) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSwitchMode(id)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider transition-all ${
                    active
                      ? 'bg-gradient-to-b from-[#FDE047] to-[#D97706] text-[#2A1503] shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {id === 'solo' && <SoloNinjaSvg className="w-3 h-3" />}
                  {id === 'coop' && <CoopTeamSvg className="w-3 h-3" />}
                  {id === 'versus' && <CrossedSwordsIcon className="w-3 h-3" />}
                  {label}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="hud-panel px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-lime-300">
            ROOM {liveRoom?.code} • {liveRoom?.roomFormat === 'team_2v2' ? '2V2' : mode.toUpperCase()}
          </div>
        )}

        {/* Centered Level Pill + Pause + Help + Sound */}
        <div className="flex items-center gap-1">
          <div className="hud-panel px-2.5 py-1 rounded-full border border-amber-300/35 shadow-md">
            <span className="font-display text-xs sm:text-sm font-black tracking-wide text-amber-100">
              {trialContext
                ? trialContext.mode === 'gauntlet'
                  ? `G${trialContext.stageIndex}/5 • Lv. ${levelCfg.level}`
                  : `DUEL • Lv. ${levelCfg.level}`
                : `Lv. ${levelCfg.level}`}
            </span>
          </div>
          <SoundHudButton
            muted={Boolean(activeProgress.soundMuted)}
            onToggle={handleToggleSound}
            sizeClass="w-7 h-7"
          />
          <PauseHudButton
            onClick={() => setModalMode('pause')}
            sizeClass="w-7 h-7"
            ariaLabel="Pause Stack Storm"
          />
          <HelpGuideButton
            onClick={() => setModalMode('guide')}
            sizeClass="w-7 h-7 text-xs"
            ariaLabel="Stack Storm How to Play"
          />
        </div>

        {/* Next Piece + Remaining Pieces Counter */}
        <div className="hud-panel flex items-center gap-1.5 px-2 py-0.5 rounded-xl">
          <div className="flex flex-col items-end leading-tight">
            <span className="text-[9px] font-bold uppercase tracking-wider text-amber-200/75">
              PIECES
            </span>
            <span className="text-xs font-extrabold tabular-nums text-white">
              {piecesRemaining}/{levelCfg.pieceLimit}
            </span>
          </div>
          {nextPieceId && (
            <div className="relative w-8 h-8 rounded-lg bg-slate-900/75 border border-amber-300/25 flex items-center justify-center overflow-hidden">
              <canvas ref={nextThumbRef} className="w-8 h-8" />
            </div>
          )}
        </div>
      </div>

      {/* Compact Multiplayer Live Height Bar (Real Players Only + Team Gold vs Emerald totals) */}
      {isRoomMatch && roomPlayerHeights.length > 0 && (
        <div
          data-hud-control="true"
          className="relative z-20 flex flex-wrap items-center justify-center gap-1.5 px-3 pt-1.5"
        >
          {roomPlayerHeights.map((rp) => (
            <div
              key={`bar_${rp.id}`}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                rp.isSelf
                  ? 'bg-[#1D160B] border-[#F6D365]/65 text-[#FEF3C7]'
                  : 'bg-[#0B111E]/88 border-slate-700/80 text-slate-200'
              }`}
            >
              {rp.isBotControlled ? (
                <BotAvatarIcon className="w-3.5 h-3.5 shrink-0" accentColor={rp.colorHex} />
              ) : (
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: rp.colorHex ?? '#FBBF24' }}
                />
              )}
              {rp.isBotControlled && <BotBadge />}
              <span className="truncate max-w-[70px] uppercase tracking-wider">{rp.name}</span>
              {rp.isSelf && (
                <span className="px-1 rounded bg-[#D4AF37] text-[#17120A] text-[8px] font-black leading-tight">
                  YOU
                </span>
              )}
              {rp.teamName && (
                <span
                  className={`text-[8px] font-black uppercase ${
                    rp.teamName === 'GOLD' ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {rp.teamName}
                </span>
              )}
              <span className="text-amber-200 tabular-nums">{rp.heightM.toFixed(1)}m</span>
            </div>
          ))}
          {isTeamMatch && (
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0B111E]/92 border border-amber-300/35 text-[10px] font-black tabular-nums">
              <span className="text-amber-300">GOLD {teamGoldTotalM.toFixed(1)}m</span>
              <span className="text-slate-500">VS</span>
              <span className="text-emerald-300">EMERALD {teamEmeraldTotalM.toFixed(1)}m</span>
            </div>
          )}
        </div>
      )}

      {/* Stabilizing Progress Callout Banner */}
      {telemetry.stabilizingProgress > 0 && !outcome && (
        <div className="pointer-events-none absolute top-[112px] left-1/2 -translate-x-1/2 z-30">
          <div className="hud-panel flex items-center gap-2.5 px-4 py-1.5 rounded-full border border-emerald-400/65 shadow-[0_8px_18px_rgba(0,0,0,0.55)]">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            <span className="font-display text-sm font-black uppercase tracking-wider text-emerald-300">
              HOLD STEADY {(Math.max(0, (1 - telemetry.stabilizingProgress) * 2.2)).toFixed(1)}s
            </span>
          </div>
        </div>
      )}

      <LevelTwistBanner
        level={levelCfg.level}
        twist={levelCfg.activeTwist}
        isBossLevel={levelCfg.isBossLevel}
        triggerKey={`${levelCfg.level}_${runSeed}`}
      />

      {/* Main Physics Courtyard Playfield + Left Height Ruler */}
      <div className="relative flex-1 w-full min-h-0 overflow-hidden">
        {/* Interactive Physics Canvas */}
        <canvas
          ref={canvasRef}
          {...(controlMode === 'classic'
            ? {
                onPointerDown: handleCanvasPointerDown,
                onPointerMove: handleCanvasPointerMove,
                onPointerUp: handleCanvasPointerUp,
                onPointerCancel: handleCanvasPointerUp,
              }
            : {})}
          className="w-full h-full block touch-none cursor-grab active:cursor-grabbing"
        />

        {/* Horizontal Dotted Live Height-Marker Lines Across Playfield (Remote Room Friends) */}
        {isRoomMatch &&
          roomPlayerHeights
            .filter((rp) => !rp.isSelf && rp.heightM > 0.05)
            .map((rp) => {
              const markerPct = Math.max(4, Math.min(94, (rp.heightM / maxGaugeM) * 100));
              return (
                <div
                  key={`line_${rp.id}`}
                  className="pointer-events-none absolute left-10 right-2 z-10 flex items-center transition-all duration-150"
                  style={{ bottom: `${markerPct}%`, transform: 'translateY(50%)' }}
                >
                  <div
                    className="flex-1 border-t-2 border-dotted opacity-85"
                    style={{ borderColor: rp.colorHex ?? '#FBBF24' }}
                  />
                  <div
                    className="ml-1.5 px-2 py-0.5 rounded-full bg-[#0B111E]/92 border flex items-center gap-1 whitespace-nowrap"
                    style={{ borderColor: rp.colorHex ?? '#FBBF24' }}
                  >
                    {rp.isBotControlled ? (
                      <BotAvatarIcon className="w-3 h-3 shrink-0" accentColor={rp.colorHex} />
                    ) : (
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: rp.colorHex ?? '#FBBF24' }}
                      />
                    )}
                    {rp.isBotControlled && <BotBadge />}
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-100">
                      {rp.name}
                    </span>
                    <span className="text-[10px] font-extrabold tabular-nums text-amber-200">
                      {rp.heightM.toFixed(1)}m
                    </span>
                  </div>
                </div>
              );
            })}

        {/* Left Ornate Vertical Height Ruler (matching screenshot gauge) */}
        <div className="pointer-events-none absolute left-2.5 sm:left-4 top-5 bottom-6 w-12 flex items-center z-20">
          {/* Ornate Gold Frame Track */}
          <div className="relative h-full w-4 rounded-full bg-slate-950/80 border-2 border-[#D4A138]/75 shadow-[inset_0_0_8px_rgba(0,0,0,0.9),0_4px_14px_rgba(0,0,0,0.5)] overflow-visible">
            {/* Golden Tip Ornament top & bottom */}
            <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-gradient-to-br from-[#FDE68A] to-[#B45309] border border-[#FFFBEB]" />
            <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-gradient-to-br from-[#FDE68A] to-[#B45309] border border-[#FFFBEB]" />

            {/* Tick notches along vertical gauge */}
            <div className="absolute inset-x-0.5 inset-y-2 flex flex-col justify-between pointer-events-none opacity-65">
              {Array.from({ length: 16 }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-[1.5px] bg-amber-200/75 ${idx % 4 === 0 ? 'w-2.5' : 'w-1.5'}`}
                />
              ))}
            </div>

            {/* Inner Illuminated Golden Progress Fill */}
            <div
              className="absolute bottom-0.5 left-0.5 right-0.5 rounded-full transition-all duration-100"
              style={{
                height: `calc(${currentPct}% - 4px)`,
                background: goalMet
                  ? 'linear-gradient(to top, #16A34A, #84CC16, #C6FF00)'
                  : 'linear-gradient(to top, #B45309, #F59E0B, #FEF08A)',
                boxShadow: goalMet
                  ? '0 0 14px rgba(198, 255, 0, 0.7)'
                  : '0 0 12px rgba(251, 191, 36, 0.65)',
              }}
            />

            {/* Goal Marker Pill right at targetHeightM */}
            <div
              className="absolute left-5 flex items-center"
              style={{ bottom: `${goalPct}%`, transform: 'translateY(50%)' }}
            >
              <div className="w-2.5 h-[2px] bg-amber-300/80 mr-1" />
              <div
                className={`hud-panel px-2 py-0.5 rounded-lg border text-center leading-tight whitespace-nowrap ${
                  goalMet ? 'border-[#C6FF00]/75' : 'border-amber-300/45'
                }`}
              >
                <div className="text-[9px] font-bold uppercase tracking-wider text-amber-200/80">
                  Goal
                </div>
                <div className="text-[11px] font-extrabold tabular-nums text-white">
                  {levelCfg.targetHeightM.toFixed(1)}m
                </div>
              </div>
            </div>

            {/* Floating Current Stack Height Badge */}
            <div
              className="absolute left-5 flex items-center transition-all duration-100"
              style={{ bottom: `${currentPct}%`, transform: 'translateY(50%)' }}
            >
              <div className="w-2 h-[2px] bg-amber-200 mr-1" />
              <div className="px-2 py-0.5 rounded-full bg-slate-950/90 border border-amber-300/65 shadow-md whitespace-nowrap">
                <span className="text-[11px] font-extrabold tabular-nums text-amber-200">
                  {telemetry.currentHeightM.toFixed(1)}m
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Subtle Left / Right Precision Micro-Nudge Buttons (Classic Mode ONLY) OR Touch Hint */}
        {controlMode === 'touch' ? (
          <TouchControlHint
            text="DRAG TO ALIGN • RELEASE OR TAP TO DROP"
            visible={hintVisible && !showHowToPlay && !outcome}
            className="bottom-3"
          />
        ) : (
          isMyTurn && (
            <div data-hud-control="true" className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-3 z-20">
              <button
                type="button"
                data-hud-control="true"
                onClick={() => handleNudge(-0.07)}
                aria-label="Nudge piece left"
                className="w-8 h-8 rounded-full bg-slate-950/75 border border-amber-300/35 text-amber-200 flex items-center justify-center active:scale-90 transition"
              >
                <ChevronArrowSvg dir="left" className="w-4 h-4" />
              </button>
              <span className="hud-panel px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider text-amber-100/90">
                {STACK_PIECE_SPECS[currentPieceId]?.label} • Drag or Nudge
              </span>
              <button
                type="button"
                data-hud-control="true"
                onClick={() => handleNudge(0.07)}
                aria-label="Nudge piece right"
                className="w-8 h-8 rounded-full bg-slate-950/75 border border-amber-300/35 text-amber-200 flex items-center justify-center active:scale-90 transition"
              >
                <ChevronArrowSvg dir="right" className="w-4 h-4" />
              </button>
            </div>
          )
        )}
      </div>

      {/* Ornate Golden Filigree Divider Accent above Bottom Dock */}
      <div className="relative z-20 flex justify-center -mb-1 pointer-events-none">
        <svg width="150" height="14" viewBox="0 0 150 14" fill="none">
          <path
            d="M4 7H56L64 3L75 11L86 3L94 7H146"
            stroke="#FBBF24"
            strokeOpacity="0.65"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="75" cy="7" r="3" fill="#FDE047" />
        </svg>
      </div>

      {/* Bottom Action Dock: Slim ROTATE + WIND in Touch Mode, Full Dock in Classic Mode */}
      <footer
        data-hud-control="true"
        className="relative z-20 px-3 pb-4 pt-1.5 bg-gradient-to-t from-slate-950/95 via-slate-950/75 to-transparent"
      >
        <div className="max-w-md mx-auto flex items-center justify-between gap-2.5">
          {/* Circular Bronze ROTATE Button */}
          <button
            type="button"
            data-hud-control="true"
            onClick={handleRotatePiece}
            disabled={!isMyTurn}
            className={`relative w-[68px] h-[68px] shrink-0 rounded-full flex flex-col items-center justify-center border-2 transition-all active:translate-y-[2px] ${
              isMyTurn
                ? 'bg-gradient-to-b from-[#8F6029] via-[#5E3A13] to-[#3B2208] border-[#FBBF24]/75 text-amber-100 shadow-[0_4px_0_#241304,0_0_16px_rgba(245,158,11,0.28)] hover:brightness-110'
                : 'bg-slate-900/80 border-slate-700 text-slate-500 opacity-70 cursor-not-allowed'
            }`}
          >
            <RotateArrowSvg className="w-6 h-6 text-amber-200 mb-0.5" />
            <span className="font-display text-[11px] font-black uppercase tracking-wider leading-none">
              ROTATE
            </span>
          </button>

          {controlMode === 'classic' ? (
            <button
              type="button"
              data-hud-control="true"
              onClick={handleDropButton}
              disabled={!isMyTurn}
              className={`flex-1 h-[60px] rounded-2xl font-display text-xl sm:text-2xl font-black uppercase tracking-wider flex items-center justify-center transition-all ${
                isMyTurn
                  ? 'btn-gold-glow text-[#2A1503]'
                  : 'bg-slate-800/90 border border-amber-300/20 text-amber-200/75 cursor-not-allowed'
              }`}
            >
              {outcome
                ? outcome.won
                  ? 'CLEARED!'
                  : 'TOPPLED'
                : telemetry.stabilizingProgress > 0
                ? 'STABILIZING...'
                : isSettlingDrop
                ? 'SETTLING...'
                : activePlayer?.isBot
                ? `${activePlayer.name.toUpperCase()} AIMING...`
                : !isMyTurn
                ? `${activePlayer?.name.toUpperCase()} TURN`
                : 'DROP PIECE'}
            </button>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="hud-panel px-3 py-1 rounded-full border border-amber-300/30 text-[11px] font-extrabold uppercase tracking-wider text-amber-100">
                {outcome
                  ? outcome.won
                    ? 'CLEARED!'
                    : 'TOPPLED'
                  : telemetry.stabilizingProgress > 0
                  ? 'STABILIZING...'
                  : isSettlingDrop
                  ? 'SETTLING...'
                  : activePlayer?.isBot
                  ? `${activePlayer.name.toUpperCase()} AIMING...`
                  : !isMyTurn
                  ? `${activePlayer?.name.toUpperCase()} TURN`
                  : `${STACK_PIECE_SPECS[currentPieceId]?.label} • READY`}
              </span>
            </div>
          )}

          {/* Right Circular WIND km/h Dial */}
          <div className="relative w-[68px] h-[68px] shrink-0 rounded-full bg-gradient-to-b from-[#4B3923] via-[#271E14] to-[#17110B] border-2 border-[#D4A138]/75 shadow-[0_4px_0_#0E0A06] flex flex-col items-center justify-center text-center px-1">
            <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-200/80 leading-none">
              WIND
            </span>
            <div className="flex items-center justify-center gap-0.5 my-0.5">
              <WindSwirlSvg
                className={`w-3.5 h-3.5 ${
                  absWind === 0
                    ? 'text-slate-400'
                    : telemetry.windKmh >= 0
                    ? 'text-lime-300'
                    : 'text-amber-300 -scale-x-100'
                }`}
              />
              <span className="font-display text-lg font-black tabular-nums text-white leading-none">
                {absWind}
              </span>
            </div>
            <span className="text-[9px] font-bold text-amber-200/75 leading-none">
              km/h
            </span>
          </div>
        </div>
      </footer>

      {/* FRAMELESS SPATIAL VICTORY / COLLAPSE OVERLAY */}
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
              ? outcome.reason === 'survived'
                ? 'RIVAL TOPPLED!'
                : 'VICTORY!'
              : outcome.reason === 'out_of_pieces'
              ? 'ROUND COMPLETE'
              : 'TOWER COLLAPSED'
          }
          subtitle={
            trialContext
              ? trialContext.mode === 'bounty'
                ? outcome.won
                  ? `Defeated ${trialContext.rivalName} • ${trialContext.targetDesc}`
                  : `Missed ${trialContext.targetDesc} • Stake forfeited`
                : `Gauntlet Stage ${trialContext.stageIndex}/5 • Peak ${outcome.peakHeightM.toFixed(1)}m`
              : effectiveRivalMode
              ? outcome.won
                ? `DEFEATED ${effectiveRivalMode.name.toUpperCase()}!`
                : `${effectiveRivalMode.name} stood taller (${rivalHeightM.toFixed(1)}m) • Rematch!`
              : outcome.won
              ? `Stack Storm • Level ${level} Cleared`
              : `Peak Height ${outcome.peakHeightM.toFixed(1)}m / Goal ${levelCfg.targetHeightM.toFixed(1)}m`
          }
          stars={outcome.stars}
          gemsEarned={outcome.gemsEarned}
          statLabel="PEAK HEIGHT"
          statValue={`${outcome.peakHeightM.toFixed(1)}m`}
          statSublabel={
            trialContext
              ? trialContext.targetDesc
              : effectiveRivalMode
              ? `${effectiveRivalMode.name}: ${rivalHeightM.toFixed(1)}m`
              : `Goal ${levelCfg.targetHeightM.toFixed(1)}m`
          }
          gameId="stackstorm"
          level={level}
          progress={progress}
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
          gameId="stackstorm"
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

export default StackStormGame;
