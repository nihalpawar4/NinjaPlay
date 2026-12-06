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
import { BingoMatchState, BingoParticipantState } from '../../types/game';
import { AvatarSvg } from '../../assets/svg/AnimalAvatars';
import { GemIcon, PadlockIcon } from '../../assets/svg/Icons';
import { NinjaPlayLogo } from '../../assets/svg/BrandAndIcons';
import { BackRoundButton } from '../../components/HudChrome';
import { backend } from '../../services/backend';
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
  onWinLevel,
  onTrialComplete,
  onProgressTick,
  onSelectNextLevel,
}) => {
  const levelConfig = useMemo(() => getBingo25Level(level), [level]);
  const { burstCenter } = useParticleBurst();

  const [match, setMatch] = useState<BingoMatchState>(() =>
    room?.matchState
      ? room.matchState
      : createInitialSoloBingoMatch(
          level,
          progress.playerId,
          progress.playerName,
          progress.avatarId,
          rivalMode
        )
  );
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(() => levelConfig.turnSeconds);
  const [isUrgentTime, setIsUrgentTime] = useState<boolean>(false);
  const [justCalledTile, setJustCalledTile] = useState<number | null>(null);
  const [bonusPopTile, setBonusPopTile] = useState<number | null>(null);
  const [bonusGemsCollected, setBonusGemsCollected] = useState<number>(0);
  const [tickerText, setTickerText] = useState<string>('Your turn • Tap any number');
  const [showHowToPlay, setShowHowToPlay] = useState<boolean>(() => !hasSeenTutorial('bingo25'));
  const [phaseUi, setPhaseUi] = useState<BingoTurnPhase>(() =>
    hasSeenTutorial('bingo25') ? 'PLAYER_TURN' : 'PAUSED'
  );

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
  const roomRef = useRef(room);
  roomRef.current = room;

  const myParticipant =
    match.participants.find((p) => p.id === progress.playerId) ?? match.participants[0];
  const activeParticipant =
    match.participants[match.turnIndex % match.participants.length];
  const calledSet = useMemo(() => new Set(match.calledNumbers), [match.calledNumbers]);
  const targetLines = match.targetLinesNeeded ?? levelConfig.targetLinesNeeded;
  const anyLineCompleted = match.participants.some((p) => p.linesCount >= 1);

  const effectiveLockedNumber =
    match.lockedCenterNumber === null
      ? null
      : match.twist === 'Frozen Center'
      ? anyLineCompleted
        ? null
        : match.lockedCenterNumber
      : match.twist === 'Locked Center' && match.calledNumbers.length < 4
      ? match.lockedCenterNumber
      : null;

  const isPlayerTurnActive =
    !match.winnerId &&
    activeParticipant?.id === myParticipant?.id &&
    phaseUi !== 'RESOLVE_CALL' &&
    phaseUi !== 'MATCH_END';

  const setPhaseSafe = useCallback((next: BingoTurnPhase) => {
    phaseRef.current = next;
    setPhaseUi(next);
  }, []);

  const enterNextTurnPhase = useCallback(
    (m: BingoMatchState, syncedRemainingMs?: number) => {
      if (m.winnerId) {
        setPhaseSafe('MATCH_END');
        return;
      }
      const nextActive = m.participants[m.turnIndex % m.participants.length];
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
        turnRemainingMsRef.current = fullTurnMs;
        botTargetMsRef.current = rollBotThinkDurationMs();
        botElapsedMsRef.current = 0;
        urgentTickSecondRef.current = baseTurnSec;
        setSecondsLeft(baseTurnSec);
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
      const nextMatch = updated?.matchState;
      if (!nextMatch) return;
      const prev = matchRef.current;
      const changed =
        nextMatch.calledNumbers.length !== prev.calledNumbers.length ||
        nextMatch.turnIndex !== prev.turnIndex ||
        nextMatch.doubleCallRemaining !== prev.doubleCallRemaining ||
        nextMatch.winnerId !== prev.winnerId;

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
        rivalMode
      );
      matchRef.current = fresh;
      setMatch(fresh);
      enterNextTurnPhase(fresh, Math.max(4, fresh.turnSeconds || 5) * 1000);
    },
    [enterNextTurnPhase, progress.avatarId, progress.playerId, progress.playerName, rivalMode]
  );

  useEffect(() => {
    if (!room) {
      restartSoloMatch(level);
    } else {
      enterNextTurnPhase(matchRef.current, Math.max(4, matchRef.current.turnSeconds || 5) * 1000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, room?.code, rivalMode?.rivalId]);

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
      if (prev.winnerId || prev.calledNumbers.includes(num)) return;

      const nextCalled = [...prev.calledNumbers, num];
      const nextSet = new Set(nextCalled);

      const nextParticipants = prev.participants.map((p) => {
        const lineIndices = evaluateBoardLines(p.board, nextSet);
        return {
          ...p,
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

      const prevHuman = prev.participants.find((p) => p.id === progress.playerId);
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
        caller.id === progress.playerId && prev.bonusGemNumbers.includes(num);
      if (hitBonusTile) {
        setBonusGemsCollected((g) => Math.min(3, g + 1));
        setBonusPopTile(num);
        window.setTimeout(() => setBonusPopTile((cur) => (cur === num ? null : cur)), 850);
        sfx.reward();
      }

      let nextTurnIndex = prev.turnIndex;
      let nextDoubleRemaining = prev.doubleCallRemaining;

      if (!winnerId) {
        if (prev.twist === 'Double Call' && prev.doubleCallRemaining > 1) {
          nextDoubleRemaining = prev.doubleCallRemaining - 1;
        } else {
          nextTurnIndex = (prev.turnIndex + 1) % nextParticipants.length;
          const upcomingIsDouble =
            prev.twist === 'Double Call' && nextCalled.length % 4 === 0;
          nextDoubleRemaining = upcomingIsDouble ? 2 : 1;
        }
      }

      const nextActive = nextParticipants[nextTurnIndex % nextParticipants.length];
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
        setTickerText(`${caller.name} called ${num} • ${nextActive?.name}'s turn`);
      }

      setJustCalledTile(num);
      if (selectedNumRef.current === num) {
        setSelectedNumber(null);
      }

      const updated: BingoMatchState = {
        ...prev,
        calledNumbers: nextCalled,
        participants: nextParticipants,
        turnIndex: nextTurnIndex,
        turnStartedAt: Date.now(),
        doubleCallRemaining: nextDoubleRemaining,
        winnerId,
        lastCalledBy: caller.name,
        lastCalledNumber: num,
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
    [burstCenter, onProgressTick, progress.playerId, setPhaseSafe]
  );

  // Dispatch Win / Loss atomic ledger payout once match concludes
  useEffect(() => {
    if (!match.winnerId || resultDispatchedRef.current) return;
    resultDispatchedRef.current = true;
    setPhaseSafe('MATCH_END');

    const directHumanWon = match.winnerId === myParticipant?.id;
    const isTeam2v2 = room?.roomFormat === 'team_2v2';
    const myTeam = room?.players.find((rp) => rp.id === progress.playerId)?.team ?? 'gold';
    const winnerTeam = room?.players.find((rp) => rp.id === match.winnerId)?.team;
    const humanWon = isTeam2v2 && winnerTeam ? winnerTeam === myTeam : directHumanWon;
    const myLines = myParticipant?.linesCount ?? 0;
    const callsUsed = match.calledNumbers.length;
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
      rivalMode,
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
        rivalId: rivalMode?.rivalId,
      });
    } else {
      sfx.lose();
      onProgressTick?.('matches', 1, meta.gemsEarned, match.matchId);
    }
  }, [
    bonusGemsCollected,
    burstCenter,
    match.calledNumbers.length,
    match.level,
    match.matchId,
    match.winnerId,
    myParticipant?.id,
    myParticipant?.linesCount,
    onProgressTick,
    onTrialComplete,
    onWinLevel,
    progress,
    rivalMode,
    room?.players,
    room?.roomFormat,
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

      if (!curMatch.winnerId && curPhase !== 'PAUSED' && curPhase !== 'MATCH_END') {
        const curTurnMs = Math.max(4, curMatch.turnSeconds || 5) * 1000;
        const someoneHasLine = curMatch.participants.some((p) => p.linesCount >= 1);
        const curLocked =
          curMatch.lockedCenterNumber === null
            ? null
            : curMatch.twist === 'Frozen Center'
            ? someoneHasLine
              ? null
              : curMatch.lockedCenterNumber
            : curMatch.twist === 'Locked Center' && curMatch.calledNumbers.length < 4
            ? curMatch.lockedCenterNumber
            : null;

        if (curPhase === 'RESOLVE_CALL') {
          resolveElapsedMsRef.current += dtMs;
          if (resolveElapsedMsRef.current >= BINGO_RESOLVE_MS) {
            setJustCalledTile(null);
            enterNextTurnPhase(curMatch, curTurnMs);
          }
        } else if (curPhase === 'BOT_TURN') {
          const active = curMatch.participants[curMatch.turnIndex % curMatch.participants.length];
          const isHostAllowed = !roomRef.current || roomRef.current.hostId === progress.playerId;

          if (!active?.isBot) {
            enterNextTurnPhase(curMatch, curTurnMs);
          } else if (isHostAllowed) {
            botElapsedMsRef.current += dtMs;
            if (botElapsedMsRef.current >= botTargetMsRef.current) {
              const curSet = new Set(curMatch.calledNumbers);
              const pick = chooseBotCallNumber(
                active.board,
                curSet,
                rivalMode ? rivalMode.skillFactor : levelConfig.botIQ,
                curLocked
              );
              sfx.softTap();
              commitCallNumber(pick, active);
            }
          }
        } else if (curPhase === 'PLAYER_TURN') {
          const active = curMatch.participants[curMatch.turnIndex % curMatch.participants.length];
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
              const curSet = new Set(curMatch.calledNumbers);
              const pre = selectedNumRef.current;
              const autoChoice =
                pre !== null && !curSet.has(pre) && pre !== curLocked
                  ? pre
                  : pickSmartTimeoutNumber(active.board, curSet, curLocked);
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
  }, [commitCallNumber, enterNextTurnPhase, levelConfig.botIQ, progress.playerId, rivalMode]);

  const handleTileTap = (num: number) => {
    if (match.winnerId || calledSet.has(num)) return;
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
      !isPlayerTurnActive ||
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
    myParticipant?.completedLineIndices.forEach((lineIdx) => {
      BINGO_LINES[lineIdx].forEach((cellIdx) => set.add(cellIdx));
    });
    return set;
  }, [myParticipant?.completedLineIndices]);

  const humanWon = match.winnerId === myParticipant?.id;
  const winnerObj = match.participants.find((p) => p.id === match.winnerId);
  const callsUsed = match.calledNumbers.length;
  const earnedStars = humanWon ? (callsUsed <= 16 ? 3 : callsUsed <= 20 ? 2 : 1) : 0;

  // Compact responsive display roster (up to 4 visible evenly spaced portraits with human prioritized)
  const visibleRoster = useMemo(() => {
    if (match.participants.length <= 4) return match.participants;
    const withoutMe = match.participants.filter((p) => p.id !== myParticipant?.id).slice(0, 3);
    return myParticipant ? [myParticipant, ...withoutMe] : match.participants.slice(0, 4);
  }, [match.participants, myParticipant]);

  return (
    <div className="fixed inset-0 z-[40] max-w-[430px] mx-auto w-full h-[100dvh] flex flex-col justify-between overflow-hidden pt-[max(10px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] select-none">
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

        <div className="flex items-center gap-1.5 shrink-0">
          <HelpGuideButton
            onClick={() => setShowHowToPlay(true)}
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
            {String(isPlayerTurnActive ? secondsLeft : match.turnSeconds || 5).padStart(2, '0')}s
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
        <div className="flex items-start justify-around gap-1.5">
          {visibleRoster.map((p) => {
            const isTurn =
              !match.winnerId &&
              activeParticipant?.id === p.id &&
              phaseUi !== 'MATCH_END';
            const isHumanTurn = isTurn && p.id === progress.playerId;
            const ringUrgent = isHumanTurn && isUrgentTime;

            return (
              <div
                key={p.id}
                className="relative flex flex-col items-center min-w-[66px] max-w-[84px]"
              >
                <div className="relative w-[54px] h-[54px] flex items-center justify-center">
                  {/* Live 60 FPS Radial 5-Second Progress Ring */}
                  {isTurn ? (
                    <svg
                      viewBox="0 0 60 60"
                      className={`pointer-events-none absolute inset-0 w-full h-full -rotate-90 transition-colors ${
                        ringUrgent
                          ? 'drop-shadow-[0_0_10px_rgba(255,90,78,0.9)]'
                          : 'drop-shadow-[0_0_10px_rgba(52,211,153,0.75)]'
                      }`}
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
                        stroke={ringUrgent ? '#FF5A4E' : '#34D399'}
                        strokeWidth="3.8"
                        strokeLinecap="round"
                        strokeDasharray={RING_CIRCUMFERENCE}
                        strokeDashoffset={0}
                      />
                    </svg>
                  ) : null}

                  {/* Ornate Portrait Medallion */}
                  <div
                    className={`w-11 h-11 rounded-full p-[2px] transition-transform ${
                      isTurn
                        ? 'scale-105 bg-gradient-to-b from-[#FEF08A] via-[#F59E0B] to-[#92400E]'
                        : 'bg-gradient-to-b from-[#9B7332] via-[#5E441D] to-[#271C0B]'
                    }`}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden bg-slate-900 border border-slate-950 flex items-center justify-center">
                      {!p.isHuman && p.portraitSrc ? (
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

                  {/* Line Progress Badge on Lower-Right Rim */}
                  <span className="absolute -bottom-0.5 -right-1 px-1.5 py-[1px] rounded-full bg-[#090F1A] border border-[#C6933E]/85 text-[9px] font-black text-amber-100 tabular-nums shadow">
                    {p.linesCount}/{targetLines}
                  </span>
                </div>

                <span className="mt-1 font-sans font-bold text-[10.5px] text-slate-100 truncate max-w-full leading-tight">
                  {p.name}
                </span>
                {room?.roomFormat === 'team_2v2' && (() => {
                  const pTeam = room.players.find((rp) => rp.id === p.id)?.team ?? 'gold';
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

                {isHumanTurn && (
                  <span className="mt-0.5 px-2 py-[1px] rounded-full bg-gradient-to-r from-[#D97706] via-[#FDE047] to-[#D97706] text-[#2A1503] font-display font-black text-[9px] tracking-wider leading-tight shadow">
                    YOUR TURN
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. COMPACT LIVE TURN-FLOW TICKER PILL */}
      <div className="relative z-20 shrink-0 -mb-2.5 mt-1 flex justify-center px-4">
        <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0B121D]/95 backdrop-blur-md border border-[#C6933E]/70 shadow-[0_6px_18px_rgba(0,0,0,0.7)] max-w-full">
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
              {myParticipant.board.map((num, idx) => {
                const marked = calledSet.has(num);
                const inCompletedLine = completedLineCells.has(idx);
                const selected = selectedNumber === num;
                const isJustCalled = justCalledTile === num;
                const isBonus = match.bonusGemNumbers.includes(num);
                const isLockedCenter = effectiveLockedNumber === num;

                return (
                  <button
                    key={num}
                    type="button"
                    disabled={marked || Boolean(match.winnerId)}
                    onClick={() => handleTileTap(num)}
                    className={`relative rounded-xl font-display font-black text-[22px] sm:text-2xl tabular-nums flex items-center justify-center transition-all duration-200 ${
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

                    {/* Radiant Pulsing Golden Halo Ring on Selected or Pre-Selected Tile */}
                    {selected && !marked && (
                      <span className="pointer-events-none absolute -inset-1 rounded-full border-[3px] border-[#FEF08A] shadow-[0_0_20px_rgba(250,204,21,0.92),inset_0_0_12px_rgba(254,240,138,0.65)] animate-pulse z-20" />
                    )}

                    {/* Fresh Call Impact Ripple */}
                    {isJustCalled && (
                      <span className="pointer-events-none absolute -inset-1.5 rounded-2xl border-2 border-[#FEF08A] bg-amber-300/20 animate-ping z-20" />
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
            {myParticipant.completedLineIndices.length > 0 && (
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
                {myParticipant.completedLineIndices.map((lineIdx) => {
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
              onClick={handleCallButton}
              className="btn-gold-glow w-full py-3 rounded-2xl text-[22px] sm:text-[24px] leading-none pr-24"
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
      {match.winnerId && (() => {
        const isTeam2v2 = room?.roomFormat === 'team_2v2';
        const myTeam = room?.players.find((rp) => rp.id === progress.playerId)?.team ?? 'gold';
        const winnerTeam = room?.players.find((rp) => rp.id === match.winnerId)?.team;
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
          rivalMode,
        });
        const goldTeamLines = match.participants
          .filter((p) => (room?.players.find((rp) => rp.id === p.id)?.team ?? 'gold') === 'gold')
          .reduce((sum, p) => sum + p.linesCount, 0);
        const emeraldTeamLines = match.participants
          .filter((p) => room?.players.find((rp) => rp.id === p.id)?.team === 'emerald')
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
            primaryActionLabel={
              trialContext
                ? trialContext.mode === 'gauntlet' && resultMeta.won && trialContext.stageIndex === 5
                  ? 'CLAIM GAUNTLET VAULT'
                  : 'BACK TO TRIALS'
                : rivalMode
                ? 'REMATCH'
                : resultMeta.won && !room
                ? `NEXT LEVEL (LV. ${match.level + 1})`
                : 'PLAY AGAIN'
            }
            onPrimaryAction={() => {
              if (trialContext) {
                onExit();
              } else if (rivalMode) {
                restartSoloMatch(match.level);
              } else if (resultMeta.won && !room) {
                onSelectNextLevel(match.level + 1);
              } else {
                restartSoloMatch(match.level);
              }
            }}
            secondaryActionLabel={
              rivalMode
                ? 'SWITCH RIVAL'
                : !trialContext && resultMeta.won && !room
                ? 'REPLAY'
                : undefined
            }
            onSecondaryAction={
              rivalMode
                ? () => (onSwitchRival ? onSwitchRival() : onExit())
                : !trialContext && resultMeta.won && !room
                ? () => restartSoloMatch(match.level)
                : undefined
            }
            onExitHome={onExit}
            exitHomeLabel={trialContext ? 'BACK TO TRIALS' : rivalMode ? 'BACK TO GAMES' : 'WORLD MAP'}
          />
        );
      })()}

      {showHowToPlay && (
        <HowToPlayModal gameId="bingo25" onClose={() => setShowHowToPlay(false)} />
      )}
    </div>
  );
};

export default Bingo25Game;
