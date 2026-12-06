import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameComponentProps } from '../registry';
import { resolveMatchOutcomeMeta } from '../../engine/trialsEngine';
import {
  BINGO_LINES,
  chooseBotCallNumber,
  evaluateBoardLines,
  getBingo25Level,
} from '../../engine/levelEngine';
import {
  BINGO_RESOLVE_MS,
  BINGO_TURN_DURATION_MS,
  BINGO_URGENT_MS,
  BingoTurnPhase,
  createInitialSoloBingoMatch,
  getBingoLineCoords,
  pickSmartTimeoutNumber,
  rollBotThinkDurationMs,
} from './bingoTurnEngine';
import { BingoMatchState, BingoParticipantState, GameRoom } from '../../types/game';
import { AvatarSvg } from '../../assets/svg/AnimalAvatars';
import { GemIcon, PadlockIcon } from '../../assets/svg/Icons';
import { NinjaPlayLogo } from '../../assets/svg/BrandAndIcons';
import { BackRoundButton, PauseHudButton, SoundHudButton } from '../../components/HudChrome';
import { useGameContext } from '../../context/GameContext';
import { backend } from '../../services/backend';
import { asArray, asRecord, normalizeBingoMatchState } from '../../utils/rtdbSafe';
import { getPlayerIdentity } from '../../utils/playerIdentity';
import { BotAvatarIcon, BotBadge, BotTakeoverNoticePill } from '../../components/BotAvatarIcon';
import { useRoomMatchLifecycle } from '../../hooks/useRoomMatchLifecycle';
import { useParticleBurst } from '../../components/ParticleBurst';
import { MatchResultOverlay } from '../../components/MatchResultOverlay';
import { HelpGuideButton, HowToPlayModal } from '../../components/HowToPlayModal';
import { LevelTwistBanner } from '../../components/LevelTwistBanner';
import { hasSeenTutorial } from '../../data/gameInstructions';
import { sfx } from '../../utils/sfx';

const BINGO_LETTERS = ['B', 'I', 'N', 'G', 'O'] as const;
const RING_RADIUS = 27;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const BINGO_DUST_MOTES = [
  { left: '12%', top: '20%', size: 3.5, delay: '0s' },
  { left: '86%', top: '28%', size: 3, delay: '0.7s' },
  { left: '18%', top: '62%', size: 4, delay: '1.1s' },
  { left: '88%', top: '72%', size: 3, delay: '0.4s' },
];

const BoardCornerFiligree: React.FC = () => (
  <>
    <svg
      viewBox="0 0 24 24"
      className="pointer-events-none absolute -top-1 -left-1 w-6 h-6 text-[#F5C96B]"
      fill="none"
      aria-hidden="true"
    >
      <path d="M3 19 V7 C3 4.2 4.2 3 7 3 H19" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="7" cy="7" r="2" fill="#FEF08A" />
    </svg>
    <svg
      viewBox="0 0 24 24"
      className="pointer-events-none absolute -top-1 -right-1 w-6 h-6 text-[#F5C96B] -scale-x-100"
      fill="none"
      aria-hidden="true"
    >
      <path d="M3 19 V7 C3 4.2 4.2 3 7 3 H19" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="7" cy="7" r="2" fill="#FEF08A" />
    </svg>
    <svg
      viewBox="0 0 24 24"
      className="pointer-events-none absolute -bottom-1 -left-1 w-6 h-6 text-[#F5C96B] -scale-y-100"
      fill="none"
      aria-hidden="true"
    >
      <path d="M3 19 V7 C3 4.2 4.2 3 7 3 H19" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="7" cy="7" r="2" fill="#FEF08A" />
    </svg>
    <svg
      viewBox="0 0 24 24"
      className="pointer-events-none absolute -bottom-1 -right-1 w-6 h-6 text-[#F5C96B] scale-[-1]"
      fill="none"
      aria-hidden="true"
    >
      <path d="M3 19 V7 C3 4.2 4.2 3 7 3 H19" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="7" cy="7" r="2" fill="#FEF08A" />
    </svg>
  </>
);

const SmallTokenSvg: React.FC = () => (
  <svg viewBox="0 0 18 18" className="w-3.5 h-3.5 shrink-0" fill="none" aria-hidden="true">
    <circle cx="9" cy="9" r="7" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.4" />
    <circle cx="9" cy="9" r="3.4" fill="#92400E" />
  </svg>
);

export const Bingo25Game: React.FC<GameComponentProps> = ({
  level,
  progress,
  room,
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
  const levelConfig = useMemo(() => getBingo25Level(level), [level]);
  const { burstCenter } = useParticleBurst();

  const [liveRoom, setLiveRoom] = useState<GameRoom | null>(room ?? null);
  const isMultiplayer = Boolean(room?.code || liveRoom?.code);
  const effectiveRivalMode = isMultiplayer ? null : rivalMode;
  const [match, setMatch] = useState<BingoMatchState>(() => {
    const normalized = room?.matchState ? normalizeBingoMatchState(room.matchState) : undefined;
    if (normalized) return normalized;
    if (room) {
      return {
        matchId: `pending_${room.code}`,
        level,
        twist: levelConfig.twist,
        turnSeconds: levelConfig.turnSeconds,
        targetLinesNeeded: levelConfig.targetLinesNeeded,
        frozenUnlocked: false,
        calledNumbers: [],
        turnIndex: 0,
        currentTurnIndex: 0,
        currentTurnUid: '',
        turnOrder: [],
        turnStartedAt: Date.now(),
        doubleCallRemaining: 1,
        bonusGemNumbers: [],
        lockedCenterNumber: null,
        participants: [],
        players: {},
        winners: [],
        winnerId: null,
      };
    }
    return createInitialSoloBingoMatch(
      level,
      progress.playerId,
      progress.playerName,
      progress.avatarId,
      effectiveRivalMode
    );
  });
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(() => levelConfig.turnSeconds);
  const [isUrgentTime, setIsUrgentTime] = useState<boolean>(false);
  const [justCalledTile, setJustCalledTile] = useState<number | null>(null);
  const [bonusPopTile, setBonusPopTile] = useState<number | null>(null);
  const [bonusGemsCollected, setBonusGemsCollected] = useState<number>(0);
  const [tickerText, setTickerText] = useState<string>('Your turn • Tap any number');
  const [modalMode, setModalMode] = useState<'guide' | 'pause' | null>(() =>
    hasSeenTutorial('bingo25') ? null : 'guide'
  );
  const showHowToPlay = modalMode !== null;
  const [phaseUi, setPhaseUi] = useState<BingoTurnPhase>(() =>
    hasSeenTutorial('bingo25') ? 'PLAYER_TURN' : 'PAUSED'
  );

  const handleToggleSound = useCallback(() => {
    const muted = sfx.toggleMute();
    updateProgress?.((prev) => ({ ...prev, soundMuted: muted }));
  }, [updateProgress]);

  // Authoritative synchronized state-machine refs (60 FPS smooth ring + pause-safe timers)
  const matchRef = useRef<BingoMatchState>(match);
  matchRef.current = match;
  const phaseRef = useRef<BingoTurnPhase>(phaseUi);
  const prePausePhaseRef = useRef<Exclude<BingoTurnPhase, 'PAUSED'>>('PLAYER_TURN');
  const turnRemainingMsRef = useRef<number>(BINGO_TURN_DURATION_MS);
  const botTargetMsRef = useRef<number>(rollBotThinkDurationMs());
  const botElapsedMsRef = useRef<number>(0);
  const resolveElapsedMsRef = useRef<number>(0);
  const urgentTickSecondRef = useRef<number>(5);
  const selectedNumRef = useRef<number | null>(null);
  selectedNumRef.current = selectedNumber;
  const pausedRef = useRef<boolean>(showHowToPlay);
  pausedRef.current = showHowToPlay;
  const resultDispatchedRef = useRef<boolean>(false);
  const radialCircleRef = useRef<SVGCircleElement | null>(null);
  const roomRef = useRef<GameRoom | null>(liveRoom);
  roomRef.current = liveRoom;
  const isMultiplayerRef = useRef<boolean>(isMultiplayer);
  isMultiplayerRef.current = isMultiplayer;
  const lastPointerTileRef = useRef<{ num: number; at: number } | null>(null);
  const lastPointerCallAtRef = useRef<number>(0);

  const { sortedRoomPlayers, effectiveHostUid, botNotice } = useRoomMatchLifecycle(
    isMultiplayer ? liveRoom ?? room ?? null : null,
    activeProgress.playerId
  );
  const effectiveHostUidRef = useRef<string>(effectiveHostUid);
  effectiveHostUidRef.current = effectiveHostUid;
  const botControlledUidsRef = useRef<Set<string>>(new Set());
  botControlledUidsRef.current = new Set(
    sortedRoomPlayers.filter((p) => p.isBotControlled).map((p) => p.id)
  );

  const safeParticipants = useMemo(() => {
    const raw = asArray<BingoParticipantState>(match.participants);
    if (!isMultiplayer) return raw;
    const realOnly = raw.filter((p) => !p.isBot);
    if (sortedRoomPlayers.length === 0) return realOnly;
    const orderIdx = new Map(sortedRoomPlayers.map((rp, idx) => [rp.id, idx]));
    return [...realOnly].sort(
      (a, b) => (orderIdx.get(a.id) ?? 999) - (orderIdx.get(b.id) ?? 999)
    );
  }, [isMultiplayer, match.participants, sortedRoomPlayers]);

  const playerIdentityMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getPlayerIdentity>>();
    if (!isMultiplayer) return map;
    const roomMode = (liveRoom ?? room)?.roomFormat === 'team_2v2' ? 'team_2v2' : 'ffa';
    const rosterForIdentity =
      sortedRoomPlayers.length > 0
        ? sortedRoomPlayers
        : safeParticipants.map((p) => ({
            id: p.id,
            name: p.name,
            avatarId: p.avatarId,
            level: 1,
            isHost: false,
            ready: true,
          }));
    for (const p of safeParticipants) {
      map.set(p.id, getPlayerIdentity(p.id, progress.playerId, rosterForIdentity, roomMode));
    }
    return map;
  }, [isMultiplayer, liveRoom, progress.playerId, room, safeParticipants, sortedRoomPlayers]);

  const safeCalledNumbers = useMemo(
    () => asArray<number>(match.calledNumbers),
    [match.calledNumbers]
  );
  const safeBonusGemNumbers = useMemo(
    () => asArray<number>(match.bonusGemNumbers),
    [match.bonusGemNumbers]
  );
  const safeTurnOrder = useMemo(() => {
    if (isMultiplayer) {
      const realIds = new Set(safeParticipants.map((p) => p.id));
      const baseOrder = asArray<string>(match.turnOrder).filter((id) => realIds.has(id));
      if (sortedRoomPlayers.length > 0) {
        return sortedRoomPlayers.map((rp) => rp.id);
      }
      if (baseOrder.length > 0) return baseOrder;
      return safeParticipants.map((p) => p.id);
    }
    const order = asArray<string>(match.turnOrder);
    return order.length > 0 ? order : safeParticipants.map((p) => p.id);
  }, [isMultiplayer, match.turnOrder, safeParticipants, sortedRoomPlayers]);
  const safeWinners = useMemo(() => asArray<string>(match.winners), [match.winners]);
  const safeRoomPlayers = useMemo(
    () => asArray((liveRoom ?? room)?.players),
    [liveRoom, room]
  );
  const safeWinnerId = match.winnerId ?? safeWinners[0] ?? null;

  const myParticipant =
    safeParticipants.find((p) => p.id === progress.playerId) ?? safeParticipants[0];
  const activeTurnUid =
    match.currentTurnUid ||
    (safeTurnOrder.length > 0
      ? safeTurnOrder[(match.currentTurnIndex ?? match.turnIndex ?? 0) % safeTurnOrder.length]
      : '');
  const activeParticipant =
    safeParticipants.find((p) => p.id === activeTurnUid) ??
    (safeParticipants.length > 0
      ? safeParticipants[(match.turnIndex ?? 0) % safeParticipants.length]
      : undefined);
  const calledSet = useMemo(() => new Set(safeCalledNumbers), [safeCalledNumbers]);
  const safeCalledNumberColors = useMemo(
    () => asRecord<string>(match.calledNumberColors),
    [match.calledNumberColors]
  );
  const targetLines = match.targetLinesNeeded ?? levelConfig.targetLinesNeeded;
  const anyLineCompleted = safeParticipants.some((p) => (p.linesCount ?? 0) >= 1);

  const isSyncingMultiplayer =
    isMultiplayer &&
    (safeTurnOrder.length === 0 ||
      safeParticipants.length === 0 ||
      !myParticipant ||
      asArray(myParticipant.board).length === 0);

  const effectiveLockedNumber =
    match.lockedCenterNumber === null || match.lockedCenterNumber === undefined
      ? null
      : match.twist === 'Frozen Center'
      ? anyLineCompleted
        ? null
        : match.lockedCenterNumber
      : match.twist === 'Locked Center' && safeCalledNumbers.length < 4
      ? match.lockedCenterNumber
      : null;

  const isPlayerTurnActive =
    !isSyncingMultiplayer &&
    !safeWinnerId &&
    Boolean(activeParticipant && myParticipant && activeParticipant.id === myParticipant.id) &&
    phaseUi !== 'RESOLVE_CALL' &&
    phaseUi !== 'MATCH_END';

  const setPhaseSafe = useCallback((next: BingoTurnPhase) => {
    phaseRef.current = next;
    setPhaseUi(next);
  }, []);

  const enterNextTurnPhase = useCallback(
    (m: BingoMatchState, syncedRemainingMs?: number) => {
      const mParticipants = asArray<BingoParticipantState>(m.participants);
      const mWinners = asArray<string>(m.winners);
      if (m.winnerId || mWinners[0]) {
        setPhaseSafe('MATCH_END');
        return;
      }
      if (mParticipants.length === 0) return;

      const mTurnOrder = asArray<string>(m.turnOrder);
      const mIdx = Math.max(0, Number(m.currentTurnIndex ?? m.turnIndex ?? 0) || 0);
      const activeUid =
        m.currentTurnUid ||
        (mTurnOrder.length > 0 ? mTurnOrder[mIdx % mTurnOrder.length] : '');
      const nextActive =
        mParticipants.find((p) => p.id === activeUid) ??
        mParticipants[mIdx % mParticipants.length];
      if (!nextActive) return;

      const baseTurnSec = Math.max(4, m.turnSeconds || levelConfig.turnSeconds || 5);
      const fullTurnMs = baseTurnSec * 1000;
      const effectiveRem = syncedRemainingMs ?? fullTurnMs;

      if (nextActive.id === progress.playerId) {
        turnRemainingMsRef.current = effectiveRem;
        urgentTickSecondRef.current = Math.ceil(effectiveRem / 1000);
        setSecondsLeft(Math.max(0, Math.ceil(effectiveRem / 1000)));
        setIsUrgentTime(effectiveRem <= BINGO_URGENT_MS);

        if (pausedRef.current) {
          prePausePhaseRef.current = 'PLAYER_TURN';
          setPhaseSafe('PAUSED');
        } else {
          setPhaseSafe('PLAYER_TURN');
        }
      } else {
        turnRemainingMsRef.current = effectiveRem;
        botTargetMsRef.current = rollBotThinkDurationMs();
        botElapsedMsRef.current = 0;
        urgentTickSecondRef.current = Math.max(0, Math.ceil(effectiveRem / 1000));
        setSecondsLeft(Math.max(0, Math.ceil(effectiveRem / 1000)));
        setIsUrgentTime(false);

        if (pausedRef.current) {
          prePausePhaseRef.current = 'BOT_TURN';
          setPhaseSafe('PAUSED');
        } else {
          setPhaseSafe('BOT_TURN');
        }
      }
    },
    [levelConfig.turnSeconds, progress.playerId, setPhaseSafe]
  );

  // Sync live room updates smoothly without double-starting phases
  useEffect(() => {
    if (!room?.code) return;
    const unsub = backend.subscribeRoom(room.code, (updated) => {
      if (!updated) return;
      roomRef.current = updated;
      setLiveRoom(updated);
      const nextMatch = normalizeBingoMatchState(updated.matchState);
      if (!nextMatch) return;

      const prev = matchRef.current;
      const prevCalled = asArray<number>(prev.calledNumbers);
      const nextCalled = asArray<number>(nextMatch.calledNumbers);
      const isFreshRematch =
        prev.matchId !== nextMatch.matchId && updated.status === 'playing';
      if (isFreshRematch) {
        resultDispatchedRef.current = false;
        setSelectedNumber(null);
        setBonusGemsCollected(0);
        setJustCalledTile(null);
        setBonusPopTile(null);
        setTickerText('Rematch started • Tap any number');
      }
      const changed =
        prev.matchId !== nextMatch.matchId ||
        nextCalled.length !== prevCalled.length ||
        (nextMatch.currentTurnIndex ?? nextMatch.turnIndex) !==
          (prev.currentTurnIndex ?? prev.turnIndex) ||
        nextMatch.doubleCallRemaining !== prev.doubleCallRemaining ||
        nextMatch.winnerId !== prev.winnerId ||
        asArray(prev.participants).length === 0;

      matchRef.current = nextMatch;
      setMatch(nextMatch);

      const baseTurnMs = Math.max(4, nextMatch.turnSeconds || 5) * 1000;
      if (changed) {
        const lastCalled = nextMatch.lastCalledNumber ?? null;
        if (lastCalled !== null) {
          setJustCalledTile(lastCalled);
          if (selectedNumRef.current === lastCalled) {
            setSelectedNumber(null);
          }
          setTickerText(
            nextMatch.winnerId
              ? `${nextMatch.lastCalledBy ?? 'Player'} completed ${nextMatch.targetLinesNeeded ?? 5} lines!`
              : `${nextMatch.lastCalledBy ?? 'Rival'} called ${lastCalled} • Tap to call`
          );
          resolveElapsedMsRef.current = 0;
          setPhaseSafe(nextMatch.winnerId ? 'MATCH_END' : 'RESOLVE_CALL');
        } else {
          const rem = Math.max(
            500,
            Math.min(
              baseTurnMs,
              baseTurnMs - (Date.now() - nextMatch.turnStartedAt)
            )
          );
          enterNextTurnPhase(nextMatch, rem);
        }
      }
    });
    return unsub;
  }, [enterNextTurnPhase, room?.code, setPhaseSafe]);

  const restartSoloMatch = useCallback(
    (targetLevel: number) => {
      resultDispatchedRef.current = false;
      setSelectedNumber(null);
      setBonusGemsCollected(0);
      setJustCalledTile(null);
      setBonusPopTile(null);
      setTickerText('Your turn • Pick a number');

      const fresh = createInitialSoloBingoMatch(
        targetLevel,
        progress.playerId,
        progress.playerName,
        progress.avatarId,
        effectiveRivalMode
      );
      matchRef.current = fresh;
      setMatch(fresh);
      enterNextTurnPhase(fresh, Math.max(4, fresh.turnSeconds || 5) * 1000);
    },
    [enterNextTurnPhase, progress.avatarId, progress.playerId, progress.playerName, effectiveRivalMode]
  );

  useEffect(() => {
    if (!room) {
      restartSoloMatch(level);
    } else {
      enterNextTurnPhase(matchRef.current, Math.max(4, matchRef.current.turnSeconds || 5) * 1000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, room?.code, effectiveRivalMode?.rivalId]);

  // Pause & Resume handler synchronized seamlessly with HowToPlayModal
  useEffect(() => {
    if (matchRef.current.winnerId) return;
    if (showHowToPlay) {
      if (phaseRef.current !== 'PAUSED' && phaseRef.current !== 'MATCH_END') {
        prePausePhaseRef.current = phaseRef.current;
        setPhaseSafe('PAUSED');
      }
    } else if (phaseRef.current === 'PAUSED') {
      setPhaseSafe(prePausePhaseRef.current);
    }
  }, [setPhaseSafe, showHowToPlay]);

  const commitCallNumber = useCallback(
    (num: number, caller: BingoParticipantState) => {
      const prev = matchRef.current;
      const prevCalled = asArray<number>(prev.calledNumbers);
      const prevParticipants = asArray<BingoParticipantState>(prev.participants);
      const prevBonusGemNumbers = asArray<number>(prev.bonusGemNumbers);
      if (prev.winnerId || prevCalled.includes(num) || prevParticipants.length === 0) return;

      const nextCalled = [...prevCalled, num];
      const nextSet = new Set(nextCalled);

      const nextParticipants = prevParticipants.map((p) => {
        const pBoard = asArray<number>(p.board);
        const lineIndices = evaluateBoardLines(pBoard, nextSet);
        return {
          ...p,
          board: pBoard,
          completedLineIndices: lineIndices,
          linesCount: lineIndices.length,
        };
      });

      const winTarget = prev.targetLinesNeeded ?? levelConfig.targetLinesNeeded ?? 5;
      let winnerId: string | null = null;
      const callerUpdated = nextParticipants.find((p) => p.id === caller.id);
      if (callerUpdated && callerUpdated.linesCount >= winTarget) {
        winnerId = callerUpdated.id;
      } else {
        const otherWinner = nextParticipants.find((p) => p.linesCount >= winTarget);
        if (otherWinner) winnerId = otherWinner.id;
      }

      const prevHuman = prevParticipants.find((p) => p.id === progress.playerId);
      const nextHuman = nextParticipants.find((p) => p.id === progress.playerId);
      const humanCompletedNewLine = Boolean(
        prevHuman && nextHuman && nextHuman.linesCount > prevHuman.linesCount
      );

      if (humanCompletedNewLine && prevHuman && nextHuman) {
        sfx.lineComplete();
        burstCenter('gold', 28);
        onProgressTick?.('lines', nextHuman.linesCount - prevHuman.linesCount);
      }

      const hitBonusTile =
        caller.id === progress.playerId && prevBonusGemNumbers.includes(num);
      if (hitBonusTile) {
        setBonusGemsCollected((g) => Math.min(3, g + 1));
        setBonusPopTile(num);
        window.setTimeout(() => setBonusPopTile((cur) => (cur === num ? null : cur)), 850);
        sfx.reward();
      }

      const turnOrder =
        asArray<string>(prev.turnOrder).length > 0
          ? asArray<string>(prev.turnOrder)
          : nextParticipants.map((p) => p.id);
      const curIdx = Math.max(0, Number(prev.currentTurnIndex ?? prev.turnIndex ?? 0) || 0);
      let nextTurnIndex = curIdx;
      let nextDoubleRemaining = prev.doubleCallRemaining || 1;

      if (!winnerId) {
        if (prev.twist === 'Double Call' && prev.doubleCallRemaining > 1) {
          nextDoubleRemaining = prev.doubleCallRemaining - 1;
        } else {
          nextTurnIndex = (curIdx + 1) % Math.max(1, turnOrder.length);
          const upcomingIsDouble =
            prev.twist === 'Double Call' && nextCalled.length % 4 === 0;
          nextDoubleRemaining = upcomingIsDouble ? 2 : 1;
        }
      }

      const nextTurnUid = turnOrder[nextTurnIndex % Math.max(1, turnOrder.length)] ?? '';
      const nextActive =
        nextParticipants.find((p) => p.id === nextTurnUid) ??
        nextParticipants[nextTurnIndex % nextParticipants.length];
      if (winnerId) {
        setTickerText(
          winnerId === progress.playerId
            ? `BINGO! All ${winTarget} lines complete!`
            : `${caller.name} reached ${winTarget}/${winTarget} lines!`
        );
      } else if (hitBonusTile) {
        setTickerText(`+1 Bonus Gem on #${num}!`);
      } else if (humanCompletedNewLine) {
        setTickerText(`${caller.name} called ${num} • Line Complete!`);
      } else if (nextActive?.id === progress.playerId) {
        setTickerText(`${caller.name} called ${num} • Tap to call`);
      } else {
        setTickerText(`${caller.name} called ${num} • ${nextActive?.name ?? 'Opponent'}'s turn`);
      }

      setJustCalledTile(num);
      if (selectedNumRef.current === num) {
        setSelectedNumber(null);
      }

      const now = Date.now();
      const baseTurnSec = Math.max(4, prev.turnSeconds || levelConfig.turnSeconds || 5);
      const nextPlayersMap: Record<
        string,
        { score?: number; linesCount?: number; ready?: boolean }
      > = { ...asRecord(prev.players) };
      nextParticipants.forEach((p) => {
        nextPlayersMap[p.id] = {
          ...(nextPlayersMap[p.id] ?? {}),
          score: p.linesCount,
          linesCount: p.linesCount,
          ready: true,
        };
      });

      const callerColorHex =
        playerIdentityMap.get(caller.id)?.colorHex ?? '#FBBF24';

      const updated: BingoMatchState = {
        ...prev,
        calledNumbers: nextCalled,
        bonusGemNumbers: prevBonusGemNumbers,
        participants: nextParticipants,
        players: nextPlayersMap,
        turnOrder,
        turnIndex: nextTurnIndex,
        currentTurnIndex: nextTurnIndex,
        currentTurnUid: nextTurnUid,
        turnStartedAt: now,
        turnDeadline: now + baseTurnSec * 1000,
        doubleCallRemaining: nextDoubleRemaining,
        winners: winnerId ? [winnerId] : [],
        winnerId,
        lastCalledBy: caller.name,
        lastCalledByUid: caller.id,
        lastCalledNumber: num,
        calledNumberColors: {
          ...asRecord<string>(prev.calledNumberColors),
          [String(num)]: callerColorHex,
        },
      };

      matchRef.current = updated;
      setMatch(updated);

      if (winnerId) {
        setPhaseSafe('MATCH_END');
      } else {
        resolveElapsedMsRef.current = 0;
        setPhaseSafe('RESOLVE_CALL');
      }

      const activeRoom = roomRef.current;
      if (activeRoom) {
        backend.updateRoom({
          ...activeRoom,
          status: winnerId ? 'finished' : 'playing',
          matchState: updated,
        });
      }
    },
    [burstCenter, levelConfig.targetLinesNeeded, levelConfig.turnSeconds, onProgressTick, playerIdentityMap, progress.playerId, setPhaseSafe]
  );

  // Dispatch Win / Loss atomic ledger payout once match concludes
  useEffect(() => {
    if (!safeWinnerId || resultDispatchedRef.current) return;
    resultDispatchedRef.current = true;
    setPhaseSafe('MATCH_END');

    const directHumanWon = safeWinnerId === myParticipant?.id;
    const isTeam2v2 = (liveRoom ?? room)?.roomFormat === 'team_2v2';
    const myTeam = safeRoomPlayers.find((rp) => rp.id === progress.playerId)?.team ?? 'gold';
    const winnerTeam = safeRoomPlayers.find((rp) => rp.id === safeWinnerId)?.team;
    const humanWon = isTeam2v2 && winnerTeam ? winnerTeam === myTeam : directHumanWon;
    const myLines = myParticipant?.linesCount ?? 0;
    const callsUsed = safeCalledNumbers.length;
    const rawStars = callsUsed <= 16 ? 3 : callsUsed <= 20 ? 2 : 1;

    const meta = resolveMatchOutcomeMeta({
      gameId: 'bingo25',
      level: match.level,
      baseWon: humanWon,
      stars: rawStars,
      progress,
      inMatchBonus: bonusGemsCollected,
      closeEffort: myLines >= 1,
      metricValue: callsUsed,
      trialContext,
      rivalMode: effectiveRivalMode,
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
        metricValue: callsUsed,
        matchId: match.matchId,
      });
      onProgressTick?.('matches', 1);
      return;
    }

    if (humanWon) {
      sfx.win();
      burstCenter('gold', 46);
      onWinLevel({
        gameId: 'bingo25',
        level: match.level,
        stars: meta.stars,
        gemsEarned: meta.gemsEarned,
        linesCompleted: myLines,
        matchId: match.matchId,
        rivalId: effectiveRivalMode?.rivalId,
      });
    } else {
      sfx.lose();
      onProgressTick?.('matches', 1, meta.gemsEarned, match.matchId);
    }
  }, [
    bonusGemsCollected,
    burstCenter,
    effectiveRivalMode,
    liveRoom,
    match.level,
    match.matchId,
    myParticipant?.id,
    myParticipant?.linesCount,
    onProgressTick,
    onTrialComplete,
    onWinLevel,
    progress,
    room,
    safeCalledNumbers.length,
    safeRoomPlayers,
    safeWinnerId,
    setPhaseSafe,
    trialContext,
  ]);

  // Unified 60 FPS High-Precision Turn State Machine & Radial Countdown Ring Loop
  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();

    const step = (now: number) => {
      const dtMs = Math.min(80, Math.max(0, now - lastNow));
      lastNow = now;
      const curPhase = phaseRef.current;
      const curMatch = matchRef.current;
      const curParticipants = asArray<BingoParticipantState>(curMatch.participants);
      const curCalled = asArray<number>(curMatch.calledNumbers);
      const curTurnOrder =
        asArray<string>(curMatch.turnOrder).length > 0
          ? asArray<string>(curMatch.turnOrder)
          : curParticipants.map((p) => p.id);

      if (
        curParticipants.length > 0 &&
        curTurnOrder.length > 0 &&
        !curMatch.winnerId &&
        curPhase !== 'PAUSED' &&
        curPhase !== 'MATCH_END'
      ) {
        const curTurnMs = Math.max(4, curMatch.turnSeconds || 5) * 1000;
        const someoneHasLine = curParticipants.some((p) => (p.linesCount ?? 0) >= 1);
        const curLocked =
          curMatch.lockedCenterNumber === null || curMatch.lockedCenterNumber === undefined
            ? null
            : curMatch.twist === 'Frozen Center'
            ? someoneHasLine
              ? null
              : curMatch.lockedCenterNumber
            : curMatch.twist === 'Locked Center' && curCalled.length < 4
            ? curMatch.lockedCenterNumber
            : null;
        const curIdx = Math.max(0, Number(curMatch.currentTurnIndex ?? curMatch.turnIndex ?? 0) || 0);
        const curActiveUid =
          curMatch.currentTurnUid || curTurnOrder[curIdx % curTurnOrder.length] || '';
        const active =
          curParticipants.find((p) => p.id === curActiveUid) ??
          curParticipants[curIdx % curParticipants.length];

        if (curPhase === 'RESOLVE_CALL') {
          resolveElapsedMsRef.current += dtMs;
          if (resolveElapsedMsRef.current >= BINGO_RESOLVE_MS) {
            setJustCalledTile(null);
            enterNextTurnPhase(curMatch, curTurnMs);
          }
        } else if (curPhase === 'BOT_TURN') {
          if (isMultiplayerRef.current) {
            if (active?.id === progress.playerId) {
              enterNextTurnPhase(curMatch, curTurnMs);
            } else {
              const isRemoteBotControlled = Boolean(
                active && botControlledUidsRef.current.has(active.id)
              );
              const isHostDriver = effectiveHostUidRef.current === progress.playerId;

              turnRemainingMsRef.current = Math.max(0, turnRemainingMsRef.current - dtMs);
              const wholeSec = Math.max(0, Math.ceil(turnRemainingMsRef.current / 1000));
              if (wholeSec !== urgentTickSecondRef.current) {
                urgentTickSecondRef.current = wholeSec;
                setSecondsLeft(wholeSec);
              }

              if (isRemoteBotControlled && isHostDriver && active) {
                botElapsedMsRef.current += dtMs;
                if (botElapsedMsRef.current >= 1200) {
                  const curSet = new Set(curCalled);
                  const pick = chooseBotCallNumber(
                    asArray<number>(active.board),
                    curSet,
                    0.72,
                    curLocked
                  );
                  sfx.softTap();
                  commitCallNumber(pick, active);
                }
              }
            }
          } else {
            const isHostAllowed = !roomRef.current || roomRef.current.hostId === progress.playerId;

            if (!active?.isBot) {
              enterNextTurnPhase(curMatch, curTurnMs);
            } else if (isHostAllowed) {
              botElapsedMsRef.current += dtMs;
              if (botElapsedMsRef.current >= botTargetMsRef.current) {
                const curSet = new Set(curCalled);
                const pick = chooseBotCallNumber(
                  asArray<number>(active.board),
                  curSet,
                  effectiveRivalMode ? effectiveRivalMode.skillFactor : levelConfig.botIQ,
                  curLocked
                );
                sfx.softTap();
                commitCallNumber(pick, active);
              }
            }
          }
        } else if (curPhase === 'PLAYER_TURN') {
          if (!active || active.id !== progress.playerId) {
            enterNextTurnPhase(curMatch, curTurnMs);
          } else {
            turnRemainingMsRef.current = Math.max(0, turnRemainingMsRef.current - dtMs);
            const remMs = turnRemainingMsRef.current;
            const ratio = Math.max(0, Math.min(1, remMs / curTurnMs));

            if (radialCircleRef.current) {
              radialCircleRef.current.style.strokeDashoffset = `${(
                RING_CIRCUMFERENCE *
                (1 - ratio)
              ).toFixed(2)}`;
            }

            const wholeSec = Math.max(0, Math.ceil(remMs / 1000));
            if (wholeSec !== urgentTickSecondRef.current) {
              urgentTickSecondRef.current = wholeSec;
              setSecondsLeft(wholeSec);
              if (remMs <= BINGO_URGENT_MS && wholeSec > 0) {
                setIsUrgentTime(true);
                sfx.playSpinTick(0.45);
              } else if (remMs > BINGO_URGENT_MS) {
                setIsUrgentTime(false);
              }
            }

            // Guarantee smooth zero-stall auto-call when turn timer expires
            if (remMs <= 0) {
              const curSet = new Set(curCalled);
              const pre = selectedNumRef.current;
              const autoChoice =
                pre !== null && !curSet.has(pre) && pre !== curLocked
                  ? pre
                  : pickSmartTimeoutNumber(asArray<number>(active.board), curSet, curLocked);
              if (autoChoice !== undefined) {
                sfx.tileCall();
                setSelectedNumber(null);
                commitCallNumber(autoChoice, active);
              }
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [commitCallNumber, effectiveRivalMode, enterNextTurnPhase, levelConfig.botIQ, progress.playerId]);

  const handleTileTap = (num: number) => {
    if (isSyncingMultiplayer || safeWinnerId || calledSet.has(num) || !myParticipant) return;
    if (effectiveLockedNumber === num) {
      sfx.error();
      setTickerText(
        match.twist === 'Frozen Center'
          ? 'Center frozen until any 1 line completes!'
          : 'Center locked until 4 calls are made!'
      );
      return;
    }

    // Fast Double-Tap Shortcut on player's own turn: tapping the already-selected tile calls it immediately!
    if (isPlayerTurnActive && phaseRef.current === 'PLAYER_TURN') {
      if (selectedNumber === num) {
        sfx.tileCall();
        setSelectedNumber(null);
        commitCallNumber(num, myParticipant);
        return;
      }
      sfx.tileSelect();
      setSelectedNumber(num);
      return;
    }

    // Pre-Selection during BOT_TURN or RESOLVE_CALL (tapping toggles pre-selected number cleanly)
    sfx.tileSelect();
    setSelectedNumber((prev) => (prev === num ? null : num));
  };

  const handleCallButton = () => {
    if (
      isSyncingMultiplayer ||
      !isPlayerTurnActive ||
      !myParticipant ||
      phaseRef.current !== 'PLAYER_TURN' ||
      selectedNumber === null ||
      calledSet.has(selectedNumber)
    ) {
      return;
    }
    sfx.tileCall();
    const toCall = selectedNumber;
    setSelectedNumber(null);
    commitCallNumber(toCall, myParticipant);
  };

  const completedLineCells = useMemo(() => {
    const set = new Set<number>();
    asArray<number>(myParticipant?.completedLineIndices).forEach((lineIdx) => {
      BINGO_LINES[lineIdx]?.forEach((cellIdx) => set.add(cellIdx));
    });
    return set;
  }, [myParticipant?.completedLineIndices]);

  const humanWon = Boolean(safeWinnerId && myParticipant && safeWinnerId === myParticipant.id);
  const winnerObj = safeParticipants.find((p) => p.id === safeWinnerId);
  const callsUsed = safeCalledNumbers.length;
  const earnedStars = humanWon ? (callsUsed <= 16 ? 3 : callsUsed <= 20 ? 2 : 1) : 0;

  // Compact responsive display roster (all real players in multiplayer rooms; up to 4 in Solo)
  const visibleRoster = useMemo(() => {
    if (isMultiplayer) return safeParticipants;
    if (safeParticipants.length <= 4) return safeParticipants;
    const withoutMe = safeParticipants.filter((p) => p.id !== myParticipant?.id).slice(0, 3);
    return myParticipant ? [myParticipant, ...withoutMe] : safeParticipants.slice(0, 4);
  }, [isMultiplayer, safeParticipants, myParticipant]);

  if (isSyncingMultiplayer) {
    return (
      <div
        className="fixed inset-0 z-[40] max-w-[430px] mx-auto w-full h-[100dvh] flex flex-col justify-between bg-[#0B0F17] p-4 select-none touch-none"
        style={{ touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
      >
        <div className="flex items-center justify-between" data-hud-control="true">
          <BackRoundButton
            onClick={() => {
              sfx.click();
              onExit();
            }}
          />
          <span className="px-3 py-1 rounded-full bg-[#141B28] border border-[#DAB36C]/45 text-[11px] font-extrabold text-[#F4D284] tracking-wider uppercase">
            Room {room?.code}
          </span>
        </div>

        <div className="my-auto mx-auto w-full max-w-[300px] rounded-3xl bg-[#121722] border border-[#DAB36C]/55 p-6 text-center shadow-[0_18px_42px_rgba(0,0,0,0.75)] space-y-3">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[#1B2231] border border-[#DAB36C]/45 p-1 flex items-center justify-center">
            <NinjaPlayLogo className="w-full h-full rounded-xl" />
          </div>
          <h2 className="font-display font-black text-2xl tracking-wider text-embossed-gold uppercase">
            Syncing Match...
          </h2>
          <p className="text-xs font-semibold text-slate-300">
            Waiting for the live 5x5 board state from Room {room?.code}.
          </p>
        </div>

        <div />
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[40] max-w-[430px] mx-auto w-full h-[100dvh] flex flex-col justify-between overflow-hidden pt-[max(10px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] select-none touch-none"
      style={{ touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
    >
      <BotTakeoverNoticePill message={botNotice} />
      {/* Softly Blurred Sunlit Temple Courtyard Backdrop + Warm Obsidian Vignette */}
      <img
        src="/art/courtyard-bg.jpg"
        alt=""
        className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-105 blur-[2px] brightness-[0.42]"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(251, 191, 36, 0.14) 0%, rgba(10, 14, 22, 0.72) 58%, rgba(6, 9, 15, 0.92) 100%)',
        }}
      />

      {/* Ambient Floating Golden Temple Dust Motes */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {BINGO_DUST_MOTES.map((m, idx) => (
          <span
            key={idx}
            style={{
              left: m.left,
              top: m.top,
              width: `${m.size}px`,
              height: `${m.size}px`,
              animationDelay: m.delay,
            }}
            className="absolute rounded-full bg-amber-200/80 shadow-[0_0_8px_#FDE047] anim-splash-dust"
          />
        ))}
      </div>

      {/* 1. TOP DARK FROSTED HUD BAR */}
      <header className="relative z-20 shrink-0 px-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BackRoundButton
            onClick={() => {
              sfx.click();
              onExit();
            }}
          />
          <NinjaPlayLogo className="w-8 h-8 rounded-xl shadow-lg shrink-0" />
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="font-display font-black text-[23px] sm:text-[26px] leading-none tracking-wide text-embossed-gold uppercase truncate">
              BINGO 25
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-slate-950/85 border border-[#C6933E]/50 text-[10px] font-extrabold text-amber-200 tabular-nums shrink-0">
              {trialContext
                ? trialContext.mode === 'gauntlet'
                  ? `G${trialContext.stageIndex}/5 • Lv. ${match.level}`
                  : `BOUNTY • Lv. ${match.level}`
                : `Lv. ${match.level}`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0" data-hud-control="true">
          <SoundHudButton
            muted={Boolean(activeProgress.soundMuted)}
            onToggle={handleToggleSound}
            sizeClass="w-8 h-8"
          />
          <PauseHudButton
            onClick={() => setModalMode('pause')}
            sizeClass="w-8 h-8"
            ariaLabel="Pause Bingo 25"
          />
          <HelpGuideButton
            onClick={() => setModalMode('guide')}
            sizeClass="w-8 h-8 text-sm"
            ariaLabel="Bingo 25 How to Play"
          />
          <div
            className={`min-w-[54px] px-3 py-1 rounded-full border-2 text-center font-sans font-extrabold text-sm tabular-nums shadow transition-all ${
              isUrgentTime && isPlayerTurnActive
                ? 'bg-[#7F1D1D]/90 border-[#FF5A4E] text-[#FFE4E6]'
                : 'bg-gradient-to-b from-[#0C5E44] to-[#063325] border-[#34D399]/80 text-white'
            }`}
          >
            {String(secondsLeft).padStart(2, '0')}s
          </div>
        </div>
      </header>

      <LevelTwistBanner
        level={match.level}
        twist={levelConfig.activeTwist}
        isBossLevel={levelConfig.isBossLevel}
        triggerKey={`${match.matchId}_${match.level}`}
      />

      {/* 2. PLAYER TURN STRIP WITH 60 FPS SVG RADIAL PROGRESS RING */}
      <div className="relative z-20 shrink-0 mx-3.5 mt-1.5 rounded-2xl bg-[#0B111C]/86 backdrop-blur-md border border-[#C6933E]/55 px-2.5 py-2 shadow-[0_10px_24px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(254,243,199,0.2)]">
        <div
          className={`flex items-start gap-1.5 ${
            visibleRoster.length > 4 ? 'overflow-x-auto no-scrollbar justify-start' : 'justify-around'
          }`}
        >
          {visibleRoster.map((p) => {
            const isTurn =
              !safeWinnerId &&
              activeParticipant?.id === p.id &&
              phaseUi !== 'MATCH_END';
            const isHumanTurn = isTurn && p.id === progress.playerId;
            const ringUrgent = isHumanTurn && isUrgentTime;
            const idMeta = playerIdentityMap.get(p.id);
            const playerColorHex = idMeta?.colorHex;
            const isSelf = idMeta?.isSelf ?? p.id === progress.playerId;

            return (
              <div
                key={p.id}
                className="relative flex flex-col items-center min-w-[64px] max-w-[84px] shrink-0"
              >
                <div className="relative w-[54px] h-[54px] flex items-center justify-center">
                  {/* Live 60 FPS Radial Progress Ring */}
                  {isTurn ? (
                    <svg
                      viewBox="0 0 60 60"
                      className="pointer-events-none absolute inset-0 w-full h-full -rotate-90 transition-colors"
                      aria-hidden="true"
                    >
                      <circle
                        cx="30"
                        cy="30"
                        r={RING_RADIUS}
                        fill="none"
                        stroke="rgba(255,255,255,0.14)"
                        strokeWidth="3.5"
                      />
                      <circle
                        ref={isHumanTurn ? radialCircleRef : undefined}
                        cx="30"
                        cy="30"
                        r={RING_RADIUS}
                        fill="none"
                        stroke={ringUrgent ? '#FF5A4E' : playerColorHex ?? '#34D399'}
                        strokeWidth="3.8"
                        strokeLinecap="round"
                        strokeDasharray={RING_CIRCUMFERENCE}
                        strokeDashoffset={0}
                      />
                    </svg>
                  ) : null}

                  {/* Ornate Portrait Medallion */}
                  <div
                    className={`w-11 h-11 rounded-full p-[2px] border-2 transition-transform ${
                      isTurn ? 'scale-105 bg-[#1D160B]' : 'bg-[#0E1420]'
                    }`}
                    style={{
                      borderColor:
                        playerColorHex ?? (isTurn ? '#F59E0B' : 'rgba(155, 115, 50, 0.7)'),
                    }}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden bg-slate-900 border border-slate-950 flex items-center justify-center">
                      {idMeta?.isBotControlled ? (
                        <BotAvatarIcon className="w-7 h-7" accentColor={playerColorHex} />
                      ) : !p.isHuman && p.portraitSrc ? (
                        <img
                          src={p.portraitSrc}
                          alt={p.name}
                          className="w-full h-full object-contain bg-[#0E131E]"
                        />
                      ) : (
                        <AvatarSvg avatarId={p.avatarId} />
                      )}
                    </div>
                  </div>

                  {/* Deterministic Player Color Dot */}
                  {playerColorHex && (
                    <span
                      className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full border border-[#0B111C]"
                      style={{ backgroundColor: playerColorHex }}
                    />
                  )}

                  {/* Line Progress Badge on Lower-Right Rim */}
                  <span className="absolute -bottom-0.5 -right-1 px-1.5 py-[1px] rounded-full bg-[#090F1A] border border-[#C6933E]/85 text-[9px] font-black text-amber-100 tabular-nums shadow">
                    {p.linesCount}/{targetLines}
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-center gap-1 max-w-full">
                  {idMeta?.isBotControlled && <BotBadge />}
                  <span className="font-sans font-bold text-[10.5px] text-slate-100 truncate max-w-[54px] leading-tight">
                    {p.name}
                  </span>
                  {isMultiplayer && isSelf && (
                    <span className="px-1 rounded bg-[#D4AF37] text-[#17120A] text-[8px] font-black leading-tight shrink-0">
                      YOU
                    </span>
                  )}
                </div>

                {(liveRoom ?? room)?.roomFormat === 'team_2v2' && (() => {
                  const pTeam = safeRoomPlayers.find((rp) => rp.id === p.id)?.team ?? 'gold';
                  return (
                    <span
                      className={`mt-0.5 px-1.5 py-[1px] rounded-full text-[8px] font-black uppercase ${
                        pTeam === 'gold'
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                          : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
                      }`}
                    >
                      {pTeam === 'gold' ? 'GOLD' : 'EMERALD'}
                    </span>
                  );
                })()}

                {isTurn && (
                  <span
                    className="mt-0.5 px-2 py-[1px] rounded-full text-[#17120A] font-display font-black text-[9px] tracking-wider leading-tight shadow"
                    style={{
                      backgroundColor: isHumanTurn
                        ? '#F6D365'
                        : playerColorHex ?? '#F59E0B',
                    }}
                  >
                    {isHumanTurn ? 'YOUR TURN' : 'TURN'}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. COMPACT LIVE ACTIVE TURN & TICKER PILL */}
      <div className="relative z-20 shrink-0 -mb-2.5 mt-1 flex items-center justify-center gap-1.5 px-3 max-w-full">
        {!safeWinnerId && activeParticipant && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#121927]/95 border border-[#C6933E]/75 shadow shrink-0">
            {playerIdentityMap.get(activeParticipant.id)?.isBotControlled ? (
              <BotAvatarIcon
                className="w-3.5 h-3.5 shrink-0"
                accentColor={playerIdentityMap.get(activeParticipant.id)?.colorHex}
              />
            ) : (
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor:
                    playerIdentityMap.get(activeParticipant.id)?.colorHex ??
                    (isPlayerTurnActive ? '#F6D365' : '#34D399'),
                }}
              />
            )}
            <span className="font-display font-black text-[10.5px] tracking-wider uppercase text-amber-100 tabular-nums whitespace-nowrap">
              {isPlayerTurnActive
                ? `YOUR TURN • ${String(secondsLeft).padStart(2, '0')}s`
                : `${
                    playerIdentityMap.get(activeParticipant.id)?.isBotControlled ? 'BOT • ' : ''
                  }${activeParticipant.name.toUpperCase()}'S TURN • ${String(secondsLeft).padStart(2, '0')}s`}
            </span>
          </div>
        )}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B121D]/95 backdrop-blur-md border border-[#C6933E]/60 shadow-[0_6px_18px_rgba(0,0,0,0.7)] max-w-full min-w-0">
          <span className="font-sans font-extrabold text-[11px] text-amber-100 tracking-wide truncate">
            {tickerText}
          </span>
          <SmallTokenSvg />
        </div>
      </div>

      {/* 4. ORNATE 5x5 SCULPTED STONE BOARD */}
      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-3.5 py-1">
        <div
          className="relative aspect-square rounded-3xl bg-gradient-to-b from-[#171F2E] via-[#0E1420] to-[#080B12] border-2 border-[#C6933E]/85 p-2.5 sm:p-3 shadow-[0_18px_42px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(253,224,71,0.3)]"
          style={{
            width: 'min(100%, 364px)',
            maxHeight: '100%',
          }}
        >
          <BoardCornerFiligree />

          <div className="relative w-full h-full">
            <div className="grid grid-cols-5 grid-rows-5 gap-1.5 w-full h-full">
              {asArray<number>(myParticipant?.board).map((num, idx) => {
                const marked = calledSet.has(num);
                const inCompletedLine = completedLineCells.has(idx);
                const selected = selectedNumber === num;
                const isJustCalled = justCalledTile === num || (marked && match.lastCalledNumber === num);
                const isBonus = safeBonusGemNumbers.includes(num);
                const isLockedCenter = effectiveLockedNumber === num;
                const callerColorHex =
                  safeCalledNumberColors[String(num)] ??
                  (isJustCalled && match.lastCalledByUid
                    ? playerIdentityMap.get(match.lastCalledByUid)?.colorHex
                    : undefined);

                return (
                  <button
                    key={num}
                    type="button"
                    disabled={marked || Boolean(safeWinnerId)}
                    style={{ touchAction: 'manipulation' }}
                    onPointerDown={(e) => {
                      if (e.pointerType === 'mouse' && e.button !== 0) return;
                      e.preventDefault();
                      lastPointerTileRef.current = { num, at: performance.now() };
                      handleTileTap(num);
                    }}
                    onClick={() => {
                      const prev = lastPointerTileRef.current;
                      if (prev && prev.num === num && performance.now() - prev.at < 500) {
                        lastPointerTileRef.current = null;
                        return;
                      }
                      handleTileTap(num);
                    }}
                    className={`touch-manipulation select-none relative rounded-xl font-display font-black text-[22px] sm:text-2xl tabular-nums flex items-center justify-center transition-all duration-150 ${
                      inCompletedLine
                        ? 'bg-gradient-to-b from-[#E13D52] via-[#B42437] to-[#771221] border border-[#FDA4AF]/80 text-[#FEF3C7] shadow-[inset_0_1px_1px_rgba(254,205,211,0.45),0_3px_0_#4C0519]'
                        : marked
                        ? 'bg-gradient-to-b from-[#138A62] via-[#0B5D42] to-[#053526] border border-[#34D399]/80 text-[#FEF08A] shadow-[inset_0_1px_1px_rgba(167,243,208,0.42),0_3px_0_#022C22]'
                        : 'bg-gradient-to-b from-[#FAF1DF] via-[#EFE0C3] to-[#D9C298] border border-[#FFFDF7] text-[#2A1C0E] shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.92),0_3px_0_#9B7D52] hover:brightness-105 active:translate-y-[1.5px]'
                    } ${selected ? 'scale-[1.04] z-10' : 'scale-100'}`}
                  >
                    <span className="relative z-10 drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
                      {num}
                    </span>

                    {/* Caller Identity Color Pip on Called Tiles */}
                    {marked && callerColorHex && (
                      <span
                        className="pointer-events-none absolute top-1 left-1 w-2 h-2 rounded-full border border-[#0B111C] z-20"
                        style={{ backgroundColor: callerColorHex }}
                      />
                    )}

                    {/* Crisp Selection Ring on Pending Tile */}
                    {selected && !marked && (
                      <span className="pointer-events-none absolute -inset-0.5 rounded-xl border-2 border-[#FEF08A] z-20" />
                    )}

                    {/* Most Recently Called Tile Highlight in Caller Color */}
                    {isJustCalled && (
                      <span
                        className="pointer-events-none absolute -inset-0.5 rounded-xl border-[2.5px] z-20"
                        style={{ borderColor: callerColorHex ?? '#FEF08A' }}
                      />
                    )}

                    {/* Miniature Bonus Gem Marker */}
                    {isBonus && !marked && (
                      <GemIcon className="w-3.5 h-3.5 absolute top-0.5 right-0.5 drop-shadow" />
                    )}

                    {/* Bonus +5 Pop Sparkle */}
                    {bonusPopTile === num && (
                      <span className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-black shadow z-30">
                        +5
                      </span>
                    )}

                    {/* Frozen / Locked Center Scrim */}
                    {isLockedCenter && !marked && (
                      <div
                        className={`absolute inset-0 rounded-xl flex items-center justify-center z-10 ${
                          match.twist === 'Frozen Center'
                            ? 'bg-sky-950/75 border border-sky-300/65'
                            : 'bg-slate-950/65'
                        }`}
                      >
                        <PadlockIcon className="w-4 h-4" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Luminous Golden Light Beam Overlay Across Completed BINGO Lines */}
            {asArray<number>(myParticipant?.completedLineIndices).length > 0 && (
              <svg
                viewBox="0 0 100 100"
                className="pointer-events-none absolute inset-0 w-full h-full z-20"
                aria-hidden="true"
              >
                <defs>
                  <filter id="bingo-beam-glow-v2" x="-35%" y="-35%" width="170%" height="170%">
                    <feGaussianBlur stdDeviation="2.2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                {asArray<number>(myParticipant?.completedLineIndices).map((lineIdx) => {
                  const coords = getBingoLineCoords(lineIdx);
                  return (
                    <g key={lineIdx} filter="url(#bingo-beam-glow-v2)">
                      <line
                        x1={coords.x1}
                        y1={coords.y1}
                        x2={coords.x2}
                        y2={coords.y2}
                        stroke="#FACC15"
                        strokeOpacity="0.88"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                      <line
                        x1={coords.x1}
                        y1={coords.y1}
                        x2={coords.x2}
                        y2={coords.y2}
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <circle cx={coords.x1} cy={coords.y1} r="2.8" fill="#FFFBEB" />
                      <circle cx={coords.x2} cy={coords.y2} r="2.8" fill="#FFFBEB" />
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>
      </div>

      {/* 5. SCULPTED METALLIC B-I-N-G-O LETTER EMBLEMS */}
      <div className="relative z-20 shrink-0 flex items-center justify-center gap-3.5 py-0.5">
        {BINGO_LETTERS.slice(0, targetLines).map((letter, idx) => {
          const lit = myParticipant.linesCount > idx;
          return (
            <span
              key={letter}
              className={`font-display font-black text-[30px] sm:text-[34px] leading-none transition-all duration-300 ${
                lit
                  ? 'text-[#A7F3D0] drop-shadow-[0_0_16px_rgba(16,185,129,0.95)] scale-110'
                  : 'text-[#6B5C4A] drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]'
              }`}
              style={
                lit
                  ? {
                      WebkitTextStroke: '1px #34D399',
                    }
                  : {
                      WebkitTextStroke: '0.8px #9B8465',
                    }
              }
            >
              {letter}
            </span>
          );
        })}
      </div>

      {/* 6. BOTTOM PRIMARY CALL CTA BAR WITH INLAID GEM PAYOUT CAPSULE */}
      <div className="relative z-20 shrink-0 px-3.5 pt-0.5">
        <div className="relative flex items-center">
          <div className="cta-aura-wrap flex-1">
            <button
              type="button"
              disabled={!isPlayerTurnActive || selectedNumber === null}
              style={{ touchAction: 'manipulation' }}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.preventDefault();
                lastPointerCallAtRef.current = performance.now();
                handleCallButton();
              }}
              onClick={() => {
                if (performance.now() - lastPointerCallAtRef.current < 500) {
                  lastPointerCallAtRef.current = 0;
                  return;
                }
                handleCallButton();
              }}
              className="btn-gold-glow touch-manipulation select-none w-full py-3 rounded-2xl text-[22px] sm:text-[24px] leading-none pr-24"
            >
              <span>
                {!isPlayerTurnActive
                  ? selectedNumber !== null
                    ? `${activeParticipant?.name?.toUpperCase() ?? 'OPPONENT'} • LOCKED #${selectedNumber}`
                    : `${activeParticipant?.name?.toUpperCase() ?? 'OPPONENT'} THINKING...`
                  : selectedNumber !== null
                  ? `CALL ${selectedNumber}`
                  : 'TAP A NUMBER TILE'}
              </span>
            </button>
          </div>

          <div className="pointer-events-none absolute right-2 z-30 flex items-center gap-1.5 rounded-xl bg-[#062C22]/95 border border-emerald-400/75 px-3 py-1.5 shadow-xl">
            <GemIcon variant="emerald" className="w-4 h-4 shrink-0" />
            <span className="font-sans font-extrabold text-sm text-emerald-200 tabular-nums">
              +{levelConfig.gemReward}
            </span>
          </div>
        </div>
      </div>

      {/* FRAMELESS ZERO-XP VICTORY / ROUND OVER OVERLAY */}
      {safeWinnerId && myParticipant && (() => {
        const isTeam2v2 = (liveRoom ?? room)?.roomFormat === 'team_2v2';
        const myTeam = safeRoomPlayers.find((rp) => rp.id === progress.playerId)?.team ?? 'gold';
        const winnerTeam = safeRoomPlayers.find((rp) => rp.id === safeWinnerId)?.team;
        const effectiveWon = isTeam2v2 && winnerTeam ? winnerTeam === myTeam : humanWon;
        const resultMeta = resolveMatchOutcomeMeta({
          gameId: 'bingo25',
          level: match.level,
          baseWon: effectiveWon,
          stars: earnedStars,
          progress,
          inMatchBonus: bonusGemsCollected,
          closeEffort: myParticipant.linesCount >= 1,
          metricValue: callsUsed,
          trialContext,
          rivalMode: effectiveRivalMode,
        });
        const goldTeamLines = safeParticipants
          .filter((p) => (safeRoomPlayers.find((rp) => rp.id === p.id)?.team ?? 'gold') === 'gold')
          .reduce((sum, p) => sum + p.linesCount, 0);
        const emeraldTeamLines = safeParticipants
          .filter((p) => safeRoomPlayers.find((rp) => rp.id === p.id)?.team === 'emerald')
          .reduce((sum, p) => sum + p.linesCount, 0);

        return (
          <MatchResultOverlay
            won={resultMeta.won}
            title={
              resultMeta.trialTitle ??
              (resultMeta.won ? 'VICTORY!' : `${winnerObj?.name.toUpperCase()} WON!`)
            }
            subtitle={
              resultMeta.trialSubtitle ??
              (isTeam2v2
                ? `Team Gold ${goldTeamLines} vs Team Emerald ${emeraldTeamLines} Lines`
                : resultMeta.won
                ? `Bingo 25 • Level ${match.level} Cleared`
                : `Completed ${myParticipant.linesCount}/5 lines. Try again!`)
            }
            stars={resultMeta.stars}
            gemsEarned={resultMeta.gemsEarned}
            statLabel="LINES CLEARED"
            statValue={`${myParticipant.linesCount} / ${targetLines}`}
            statSublabel={`${callsUsed} Calls`}
            gameId="bingo25"
            level={match.level}
            progress={progress}
            room={isMultiplayer ? liveRoom ?? room : undefined}
            primaryActionLabel={
              trialContext
                ? trialContext.mode === 'gauntlet' && resultMeta.won && trialContext.stageIndex === 5
                  ? 'CLAIM GAUNTLET VAULT'
                  : 'BACK TO TRIALS'
                : effectiveRivalMode
                ? 'REMATCH'
                : resultMeta.won && !room
                ? `NEXT LEVEL (LV. ${match.level + 1})`
                : 'PLAY AGAIN'
            }
            onPrimaryAction={() => {
              if (trialContext) {
                onExit();
              } else if (effectiveRivalMode) {
                restartSoloMatch(match.level);
              } else if (resultMeta.won && !room) {
                onSelectNextLevel(match.level + 1);
              } else {
                restartSoloMatch(match.level);
              }
            }}
            secondaryActionLabel={
              effectiveRivalMode
                ? 'SWITCH RIVAL'
                : !trialContext && resultMeta.won && !room
                ? 'REPLAY'
                : undefined
            }
            onSecondaryAction={
              effectiveRivalMode
                ? () => (onSwitchRival ? onSwitchRival() : onExit())
                : !trialContext && resultMeta.won && !room
                ? () => restartSoloMatch(match.level)
                : undefined
            }
            onPlayVsBot={onPlayVsBot}
            onCreateNewRoom={onCreateNewRoom}
            onReturnToLobby={onReturnToLobby}
            onExitHome={onExit}
            exitHomeLabel={trialContext ? 'BACK TO TRIALS' : effectiveRivalMode ? 'BACK TO GAMES' : 'WORLD MAP'}
          />
        );
      })()}

      {showHowToPlay && (
        <HowToPlayModal
          gameId="bingo25"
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

export default Bingo25Game;
