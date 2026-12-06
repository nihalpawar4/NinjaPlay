import {
  AvatarId,
  BingoMatchState,
  BingoParticipantState,
  BingoTwist,
  GlowTrailsMatchState,
  GlowTrailsTwist,
  MarbleRushMatchState,
  MarbleRushTwist,
  MonsoonLaneMatchState,
  MonsoonLaneTwist,
  RoomRematchState,
  StackStormDropRecord,
  StackStormMatchState,
  StackStormMode,
  StackStormParticipantState,
  StackStormTwist,
} from '../types/game';

/**
 * Safely converts Firebase Realtime Database arrays, numeric-keyed objects
 * (`{ "0": a, "1": b }`), or stripped missing/null values into a dense JS array.
 */
export function asArray<T>(val: T[] | Record<string, T> | null | undefined): T[] {
  if (Array.isArray(val)) {
    return val.filter((v): v is T => v !== undefined && v !== null);
  }
  if (val && typeof val === 'object') {
    const record = val as Record<string, T>;
    const keys = Object.keys(record);
    const allNumeric = keys.length > 1 && keys.every((k) => /^\d+$/.test(k));
    const ordered = allNumeric
      ? keys.sort((a, b) => Number(a) - Number(b)).map((k) => record[k])
      : Object.values(record);
    return ordered.filter((v): v is T => v !== undefined && v !== null);
  }
  return [];
}

/**
 * Safely converts an RTDB object map (which Firebase strips when `{}`) into a plain record.
 */
export function asRecord<T>(val: Record<string, T> | null | undefined): Record<string, T> {
  return val && typeof val === 'object' && !Array.isArray(val) ? val : {};
}

export function normalizeBingoMatchState(raw: unknown): BingoMatchState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;

  const rawParticipants = asArray<BingoParticipantState>(
    r.participants as BingoParticipantState[] | Record<string, BingoParticipantState> | null | undefined
  );
  const participants: BingoParticipantState[] = rawParticipants.map((p) => {
    const completedLineIndices = asArray<number>(
      p.completedLineIndices as number[] | Record<string, number> | null | undefined
    );
    return {
      ...p,
      board: asArray<number>(p.board as number[] | Record<string, number> | null | undefined),
      completedLineIndices,
      linesCount: Number.isFinite(Number(p.linesCount))
        ? Number(p.linesCount)
        : completedLineIndices.length,
    };
  });

  const rawTurnOrder = asArray<string>(
    r.turnOrder as string[] | Record<string, string> | null | undefined
  );
  const turnOrder = rawTurnOrder.length > 0 ? rawTurnOrder : participants.map((p) => p.id);

  const turnIndexRaw = Number(r.currentTurnIndex ?? r.turnIndex ?? 0);
  const turnIndex = Number.isFinite(turnIndexRaw) ? Math.max(0, turnIndexRaw) : 0;
  const turnSeconds = Math.max(4, Number(r.turnSeconds ?? 5) || 5);
  const turnStartedAt = Number(r.turnStartedAt ?? r.startedAt ?? Date.now());
  const turnDeadline = Number(r.turnDeadline ?? turnStartedAt + turnSeconds * 1000);
  const fallbackTurnUid =
    turnOrder.length > 0 ? turnOrder[turnIndex % turnOrder.length] ?? '' : '';
  const currentTurnUid =
    typeof r.currentTurnUid === 'string' && r.currentTurnUid
      ? r.currentTurnUid
      : fallbackTurnUid;

  const calledNumbers = asArray<number>(
    r.calledNumbers as number[] | Record<string, number> | null | undefined
  );
  const bonusGemNumbers = asArray<number>(
    r.bonusGemNumbers as number[] | Record<string, number> | null | undefined
  );
  const winners = asArray<string>(
    r.winners as string[] | Record<string, string> | null | undefined
  );
  const players = asRecord<{ score?: number; linesCount?: number; ready?: boolean }>(
    r.players as Record<string, { score?: number; linesCount?: number; ready?: boolean }> | null | undefined
  );
  const calledNumberColors = asRecord<string>(
    r.calledNumberColors as Record<string, string> | null | undefined
  );

  return {
    matchId: String(r.matchId ?? `m_${Date.now()}`),
    level: Math.max(1, Number(r.level ?? 1) || 1),
    seed: typeof r.seed === 'number' ? r.seed : undefined,
    startedAt: typeof r.startedAt === 'number' ? r.startedAt : undefined,
    twist: (r.twist as BingoTwist) ?? 'Classic',
    turnSeconds,
    targetLinesNeeded:
      typeof r.targetLinesNeeded === 'number' ? r.targetLinesNeeded : undefined,
    frozenUnlocked: Boolean(r.frozenUnlocked),
    calledNumbers,
    turnIndex,
    currentTurnIndex: turnIndex,
    currentTurnUid,
    turnOrder,
    turnStartedAt,
    turnDeadline,
    doubleCallRemaining: Math.max(1, Number(r.doubleCallRemaining ?? 1) || 1),
    bonusGemNumbers,
    lockedCenterNumber:
      typeof r.lockedCenterNumber === 'number' ? r.lockedCenterNumber : null,
    participants,
    players,
    winners,
    winnerId: typeof r.winnerId === 'string' && r.winnerId ? r.winnerId : null,
    lastCalledBy: typeof r.lastCalledBy === 'string' ? r.lastCalledBy : undefined,
    lastCalledByUid:
      typeof r.lastCalledByUid === 'string' && r.lastCalledByUid ? r.lastCalledByUid : undefined,
    lastCalledNumber:
      typeof r.lastCalledNumber === 'number' ? r.lastCalledNumber : undefined,
    calledNumberColors,
  };
}

export function normalizeStackStormMatch(raw: unknown): StackStormMatchState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const drops = asArray<StackStormDropRecord>(
    r.drops as StackStormDropRecord[] | Record<string, StackStormDropRecord> | null | undefined
  );
  const participants = asArray<StackStormParticipantState>(
    r.participants as
      | StackStormParticipantState[]
      | Record<string, StackStormParticipantState>
      | null
      | undefined
  );
  const rawTurnOrder = asArray<string>(
    r.turnOrder as string[] | Record<string, string> | null | undefined
  );
  const turnOrder = rawTurnOrder.length > 0 ? rawTurnOrder : participants.map((p) => p.id);
  const turnIndex = Math.max(0, Number(r.currentTurnIndex ?? r.turnIndex ?? 0) || 0);
  const turnStartedAt = Number(r.turnStartedAt ?? r.startedAt ?? Date.now());

  return {
    matchId: String(r.matchId ?? `ss_${Date.now()}`),
    mode: (r.mode as StackStormMode) ?? 'coop',
    level: Math.max(1, Number(r.level ?? 1) || 1),
    seed: Number(r.seed ?? 1) || 1,
    startedAt: typeof r.startedAt === 'number' ? r.startedAt : undefined,
    targetHeightM: Number(r.targetHeightM ?? 3) || 3,
    twist: (r.twist as StackStormTwist) ?? 'Calm Courtyard',
    currentPieceIndex: Math.max(0, Number(r.currentPieceIndex ?? 0) || 0),
    turnIndex,
    currentTurnIndex: turnIndex,
    currentTurnUid:
      typeof r.currentTurnUid === 'string' && r.currentTurnUid
        ? r.currentTurnUid
        : turnOrder[turnIndex % Math.max(1, turnOrder.length)] ?? '',
    turnOrder,
    turnStartedAt,
    turnDeadline: Number(r.turnDeadline ?? turnStartedAt + 15_000),
    drops,
    participants,
    scores: asRecord<number>(r.scores as Record<string, number> | null | undefined),
    status: (r.status as StackStormMatchState['status']) ?? 'active',
    winnerId: typeof r.winnerId === 'string' && r.winnerId ? r.winnerId : null,
    bestHeightM: Number(r.bestHeightM ?? 0) || 0,
  };
}

export function normalizeGlowTrailsMatch(raw: unknown): GlowTrailsMatchState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const participants = asArray<GlowTrailsMatchState['participants'][number]>(
    r.participants as
      | GlowTrailsMatchState['participants']
      | Record<string, GlowTrailsMatchState['participants'][number]>
      | null
      | undefined
  );
  return {
    matchId: String(r.matchId ?? `gt_${Date.now()}`),
    level: Math.max(1, Number(r.level ?? 1) || 1),
    seed: Number(r.seed ?? 1) || 1,
    twist: (r.twist as GlowTrailsTwist) ?? 'Lantern Courtyard',
    targetPercent: Number(r.targetPercent ?? 55) || 55,
    durationSec: Number(r.durationSec ?? 75) || 75,
    startedAt: Number(r.startedAt ?? Date.now()),
    packets: asRecord(r.packets as GlowTrailsMatchState['packets'] | null | undefined),
    participants,
    scores: asRecord<number>(r.scores as Record<string, number> | null | undefined),
    winnerId: typeof r.winnerId === 'string' && r.winnerId ? r.winnerId : null,
    status: (r.status as GlowTrailsMatchState['status']) ?? 'active',
  };
}

export function normalizeMonsoonLaneMatch(raw: unknown): MonsoonLaneMatchState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  return {
    matchId: String(r.matchId ?? `ml_${Date.now()}`),
    level: Math.max(1, Number(r.level ?? 1) || 1),
    seed: Number(r.seed ?? 1) || 1,
    twist: (r.twist as MonsoonLaneTwist) ?? 'Sunlit Steps',
    timeLimitSec: Number(r.timeLimitSec ?? 60) || 60,
    startedAt: Number(r.startedAt ?? Date.now()),
    packets: asRecord(r.packets as MonsoonLaneMatchState['packets'] | null | undefined),
    scores: asRecord<number>(r.scores as Record<string, number> | null | undefined),
    finishOrder: asArray<string>(
      r.finishOrder as string[] | Record<string, string> | null | undefined
    ),
    winnerId: typeof r.winnerId === 'string' && r.winnerId ? r.winnerId : null,
    status: (r.status as MonsoonLaneMatchState['status']) ?? 'active',
  };
}

export function normalizeMarbleRushMatch(raw: unknown): MarbleRushMatchState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const participants = asArray<MarbleRushMatchState['participants'][number]>(
    r.participants as
      | Array<{
          id: string;
          name: string;
          avatarId: AvatarId;
          isHuman: boolean;
          isBot: boolean;
          colorIdx: number;
        }>
      | Record<
          string,
          {
            id: string;
            name: string;
            avatarId: AvatarId;
            isHuman: boolean;
            isBot: boolean;
            colorIdx: number;
          }
        >
      | null
      | undefined
  );
  return {
    matchId: String(r.matchId ?? `mr_${Date.now()}`),
    level: Math.max(1, Number(r.level ?? 1) || 1),
    seed: Number(r.seed ?? 1) || 1,
    twist: (r.twist as MarbleRushTwist) ?? 'Sunlit Cascade',
    laps: Math.max(1, Number(r.laps ?? 2) || 2),
    startedAt: Number(r.startedAt ?? Date.now()),
    packets: asRecord(r.packets as MarbleRushMatchState['packets'] | null | undefined),
    participants,
    scores: asRecord<number>(r.scores as Record<string, number> | null | undefined),
    finishOrder: asArray<string>(
      r.finishOrder as string[] | Record<string, string> | null | undefined
    ),
    winnerId: typeof r.winnerId === 'string' && r.winnerId ? r.winnerId : null,
    status: (r.status as MarbleRushMatchState['status']) ?? 'active',
  };
}

export function normalizeRematchState(raw: unknown): RoomRematchState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const requestId = typeof r.requestId === 'string' ? r.requestId : '';
  const requestedByUid = typeof r.requestedByUid === 'string' ? r.requestedByUid : '';
  if (!requestId || !requestedByUid) return null;

  const statusRaw = r.status;
  const status: RoomRematchState['status'] =
    statusRaw === 'accepted' || statusRaw === 'rejected' ? statusRaw : 'pending';
  const reasonRaw = r.reason;
  const reason: RoomRematchState['reason'] =
    reasonRaw === 'declined' || reasonRaw === 'left' || reasonRaw === 'timeout'
      ? reasonRaw
      : 'none';
  const rawResponses = asRecord<string>(
    r.responses as Record<string, string> | null | undefined
  );
  const responses: Record<string, 'accepted' | 'rejected'> = {};
  for (const [uid, val] of Object.entries(rawResponses)) {
    if (val === 'accepted' || val === 'rejected') {
      responses[uid] = val;
    }
  }
  return {
    requestId,
    requestedByUid,
    requestedByName: String(r.requestedByName ?? 'Player'),
    status,
    reason,
    rejectedByName: String(r.rejectedByName ?? ''),
    responses,
    createdAt: Number(r.createdAt ?? Date.now()) || Date.now(),
    expiresAt: Number(r.expiresAt ?? Date.now() + 15_000) || Date.now() + 15_000,
  };
}
