import {
  BINGO_LINES,
  SOLO_CHALLENGERS,
  generateBingoBoard,
  getBingo25Level,
  hashSeed,
} from '../../engine/levelEngine';
import { getRivalMeta } from '../../data/rivals';
import {
  AvatarId,
  BingoMatchState,
  BingoParticipantState,
  RivalModeConfig,
} from '../../types/game';

export const BINGO_TURN_DURATION_MS = 5000;
export const BINGO_URGENT_MS = 2000;
export const BINGO_BOT_MIN_MS = 850;
export const BINGO_BOT_MAX_MS = 1250;
export const BINGO_RESOLVE_MS = 420;

export type BingoTurnPhase =
  | 'PLAYER_TURN'
  | 'RESOLVE_CALL'
  | 'BOT_TURN'
  | 'PAUSED'
  | 'MATCH_END';

export function createInitialSoloBingoMatch(
  level: number,
  playerId: string,
  playerName: string,
  avatarId: AvatarId,
  rivalMode?: RivalModeConfig | null
): BingoMatchState {
  const cfg = getBingo25Level(level);
  const salt = Date.now() % 10000;
  const playerBoard = generateBingoBoard(hashSeed('bingo25', level, salt));
  const participants: BingoParticipantState[] = [
    {
      id: playerId,
      name: playerName,
      avatarId,
      isHuman: true,
      isBot: false,
      board: playerBoard,
      linesCount: 0,
      completedLineIndices: [],
    },
  ];

  if (rivalMode) {
    const meta = getRivalMeta(rivalMode.rivalId);
    participants.push({
      id: `rival_${rivalMode.rivalId}`,
      name: meta.name,
      avatarId: meta.avatarId,
      portraitSrc: meta.portrait,
      isHuman: false,
      isBot: true,
      board: generateBingoBoard(hashSeed('bingo25', level, salt + 79)),
      linesCount: 0,
      completedLineIndices: [],
    });
  } else {
    for (let i = 0; i < cfg.botCount; i++) {
      const rival = SOLO_CHALLENGERS[i % SOLO_CHALLENGERS.length];
      participants.push({
        id: rival.id,
        name: rival.name,
        avatarId: rival.avatarId,
        isHuman: false,
        isBot: true,
        board: generateBingoBoard(hashSeed('bingo25', level, salt + (i + 1) * 37)),
        linesCount: 0,
        completedLineIndices: [],
      });
    }
  }

  return {
    matchId: `solo_b25_${level}_${Date.now()}`,
    level: cfg.level,
    twist: cfg.twist,
    turnSeconds: cfg.turnSeconds,
    targetLinesNeeded: cfg.targetLinesNeeded,
    frozenUnlocked: false,
    calledNumbers: [],
    turnIndex: 0,
    turnStartedAt: Date.now(),
    doubleCallRemaining: cfg.twist === 'Double Call' ? 2 : 1,
    bonusGemNumbers: cfg.bonusGemNumbers,
    lockedCenterNumber:
      cfg.twist === 'Frozen Center' || cfg.twist === 'Locked Center'
        ? playerBoard[12]
        : null,
    participants,
    winnerId: null,
  };
}

export function getBingoLineCoords(lineIdx: number): {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
} {
  const line = BINGO_LINES[lineIdx];
  const first = line[0];
  const last = line[4];
  return {
    x1: (first % 5) * 20 + 10,
    y1: Math.floor(first / 5) * 20 + 10,
    x2: (last % 5) * 20 + 10,
    y2: Math.floor(last / 5) * 20 + 10,
  };
}

/**
 * Picks a tactical fallback number on timeout if the player hasn't selected one,
 * favoring unmarked tiles along the player's closest-to-complete Bingo lines.
 */
export function pickSmartTimeoutNumber(
  board: number[],
  calledSet: Set<number>,
  lockedCenterNumber: number | null
): number | undefined {
  let bestNum: number | undefined;
  let bestScore = -1;

  for (const line of BINGO_LINES) {
    let markedInLine = 0;
    const openInLine: number[] = [];
    for (const cellIdx of line) {
      const n = board[cellIdx];
      if (calledSet.has(n)) {
        markedInLine++;
      } else if (n !== lockedCenterNumber) {
        openInLine.push(n);
      }
    }
    if (openInLine.length === 0) continue;
    const score = markedInLine * 10;
    if (score > bestScore) {
      bestScore = score;
      bestNum = openInLine[0];
    }
  }

  if (bestNum !== undefined) return bestNum;
  return board.find((n) => !calledSet.has(n) && n !== lockedCenterNumber);
}

export function rollBotThinkDurationMs(): number {
  return Math.round(
    BINGO_BOT_MIN_MS + Math.random() * (BINGO_BOT_MAX_MS - BINGO_BOT_MIN_MS)
  );
}
