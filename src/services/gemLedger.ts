/**
 * Authoritative, synchronous, idempotent Gem Wallet Ledger for NinjaPlay.
 * Guarantees single-source-of-truth gem accounting across spins, surprise boxes,
 * daily rewards, shop purchases, milestones, and match victories.
 */

export const GEM_LEDGER_STORAGE_KEY = 'ninjaplay_gem_balance_v2';
export const GEM_TX_STORAGE_KEY = 'ninjaplay_gem_txs_v2';
const LEGACY_PROGRESS_KEY = 'ninjaplay_player_progress_v1';
const DEFAULT_STARTING_GEMS = 120;
const MAX_RECORDED_TX_IDS = 250;

export interface GemTxResult {
  ok: boolean;
  applied: boolean;
  balance: number;
  delta: number;
  reason: string;
  txId?: string;
  duplicate: boolean;
}

type LedgerListener = (balance: number) => void;
type TxObserver = (tx: GemTxResult) => void;

interface LedgerMemory {
  initialized: boolean;
  balance: number;
  txIds: string[];
  txSet: Set<string>;
  listeners: Set<LedgerListener>;
  txObservers: Set<TxObserver>;
}

const state: LedgerMemory = {
  initialized: false,
  balance: DEFAULT_STARTING_GEMS,
  txIds: [],
  txSet: new Set<string>(),
  listeners: new Set<LedgerListener>(),
  txObservers: new Set<TxObserver>(),
};

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // ignore unavailable storage
  }
  return null;
}

function sanitizeAmount(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.floor(val));
}

function readPersistedBalance(): { found: boolean; balance: number } {
  const storage = getStorage();
  if (!storage) return { found: false, balance: DEFAULT_STARTING_GEMS };

  try {
    const raw = storage.getItem(GEM_LEDGER_STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as unknown;
      if (typeof parsed === 'number' && Number.isFinite(parsed)) {
        return { found: true, balance: sanitizeAmount(parsed) };
      }
      if (parsed && typeof parsed === 'object' && 'balance' in parsed) {
        const b = Number((parsed as { balance: unknown }).balance);
        if (Number.isFinite(b)) {
          return { found: true, balance: sanitizeAmount(b) };
        }
      }
    }
  } catch {
    // fallback below
  }

  try {
    const legacyRaw = storage.getItem(LEGACY_PROGRESS_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as { gems?: unknown };
      if (typeof parsed?.gems === 'number' && Number.isFinite(parsed.gems)) {
        return { found: false, balance: sanitizeAmount(parsed.gems) };
      }
    }
  } catch {
    // ignore corrupt legacy data
  }

  return { found: false, balance: DEFAULT_STARTING_GEMS };
}

function readPersistedTxIds(): string[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(GEM_TX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(-MAX_RECORDED_TX_IDS);
  } catch {
    return [];
  }
}

function persistBalance(balance: number): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(
      GEM_LEDGER_STORAGE_KEY,
      JSON.stringify({ balance, updatedAt: Date.now() })
    );
  } catch {
    // ignore storage quota errors
  }

  // Keep player progress mirror synchronized atomically on disk
  try {
    const raw = storage.getItem(LEGACY_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        parsed.gems = balance;
        storage.setItem(LEGACY_PROGRESS_KEY, JSON.stringify(parsed));
      }
    }
  } catch {
    // ignore
  }
}

function persistTxIds(txIds: string[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(GEM_TX_STORAGE_KEY, JSON.stringify(txIds));
  } catch {
    // ignore
  }
}

function recordTxId(txId: string): void {
  if (!txId || state.txSet.has(txId)) return;
  state.txIds.push(txId);
  state.txSet.add(txId);
  while (state.txIds.length > MAX_RECORDED_TX_IDS) {
    const dropped = state.txIds.shift();
    if (dropped) state.txSet.delete(dropped);
  }
  persistTxIds(state.txIds);
}

function ensureInitialized(): void {
  if (state.initialized) return;
  const persisted = readPersistedBalance();
  const txIds = readPersistedTxIds();
  state.balance = persisted.balance;
  state.txIds = txIds;
  state.txSet = new Set(txIds);
  state.initialized = true;
  if (!persisted.found) {
    persistBalance(state.balance);
  }
}

function notifyListeners(): void {
  const current = state.balance;
  state.listeners.forEach((cb) => cb(current));
}

function notifyTxObservers(tx: GemTxResult): void {
  if (!tx.applied) return;
  state.txObservers.forEach((cb) => cb(tx));
}

export function getGemBalance(): number {
  ensureInitialized();
  return state.balance;
}

/**
 * Seeds the ledger from saved PlayerProgress on initial boot ONLY if the v2 ledger
 * key does not exist yet; otherwise keeps the authoritative ledger balance.
 */
export function initLedgerFromProgress(progressGems: number): number {
  ensureInitialized();
  const storage = getStorage();
  const hasV2 = Boolean(storage?.getItem(GEM_LEDGER_STORAGE_KEY));
  if (!hasV2 && Number.isFinite(progressGems)) {
    state.balance = sanitizeAmount(progressGems);
    persistBalance(state.balance);
    notifyListeners();
  }
  return state.balance;
}

export function setLedgerBalance(nextBalance: number): number {
  ensureInitialized();
  state.balance = sanitizeAmount(nextBalance);
  state.txIds = [];
  state.txSet.clear();
  persistBalance(state.balance);
  persistTxIds(state.txIds);
  notifyListeners();
  return state.balance;
}

export function hasProcessedTx(txId: string): boolean {
  ensureInitialized();
  if (!txId) return false;
  return state.txSet.has(txId);
}

/**
 * Synchronously debits gems if sufficient funds exist and txId has not already executed.
 */
export function debitGems(amount: number, reason: string, txId?: string): GemTxResult {
  ensureInitialized();
  const cleanAmount = sanitizeAmount(amount);

  if (txId && state.txSet.has(txId)) {
    return {
      ok: false,
      applied: false,
      balance: state.balance,
      delta: 0,
      reason,
      txId,
      duplicate: true,
    };
  }

  if (cleanAmount <= 0) {
    if (txId) recordTxId(txId);
    return {
      ok: true,
      applied: false,
      balance: state.balance,
      delta: 0,
      reason,
      txId,
      duplicate: false,
    };
  }

  if (state.balance < cleanAmount) {
    return {
      ok: false,
      applied: false,
      balance: state.balance,
      delta: 0,
      reason,
      txId,
      duplicate: false,
    };
  }

  state.balance = state.balance - cleanAmount;
  if (txId) recordTxId(txId);
  persistBalance(state.balance);
  notifyListeners();

  const res: GemTxResult = {
    ok: true,
    applied: true,
    balance: state.balance,
    delta: -cleanAmount,
    reason,
    txId,
    duplicate: false,
  };
  notifyTxObservers(res);
  return res;
}

/**
 * Synchronously credits gems once per unique txId.
 */
export function creditGems(amount: number, reason: string, txId?: string): GemTxResult {
  ensureInitialized();
  const cleanAmount = sanitizeAmount(amount);

  if (txId && state.txSet.has(txId)) {
    return {
      ok: true,
      applied: false,
      balance: state.balance,
      delta: 0,
      reason,
      txId,
      duplicate: true,
    };
  }

  state.balance = state.balance + cleanAmount;
  if (txId) recordTxId(txId);
  persistBalance(state.balance);
  notifyListeners();

  const res: GemTxResult = {
    ok: true,
    applied: true,
    balance: state.balance,
    delta: cleanAmount,
    reason,
    txId,
    duplicate: false,
  };
  notifyTxObservers(res);
  return res;
}

export function subscribeGemTransactions(cb: TxObserver): () => void {
  ensureInitialized();
  state.txObservers.add(cb);
  return () => {
    state.txObservers.delete(cb);
  };
}

export function subscribeGemLedger(cb: LedgerListener): () => void {
  ensureInitialized();
  state.listeners.add(cb);
  return () => {
    state.listeners.delete(cb);
  };
}

/**
 * Resets in-memory ledger state cleanly (for unit testing or full storage reload).
 */
export function _resetGemLedgerForTests(initialBalance?: number): void {
  state.txIds = [];
  state.txSet.clear();
  if (typeof initialBalance === 'number') {
    state.balance = sanitizeAmount(initialBalance);
    state.initialized = true;
    persistBalance(state.balance);
    persistTxIds([]);
  } else {
    state.initialized = false;
    state.balance = DEFAULT_STARTING_GEMS;
  }
  notifyListeners();
}
