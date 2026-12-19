import type { IDBPDatabase, IDBPTransaction } from 'idb';
import { applyScoreDelta, createEmptyScoreRow, deriveScope } from '../../domain/scoring';
import { replayMoves } from '../../domain/rules/replay';
import type {
  Expected,
  Finished,
  Game,
  Preferences,
  Scope,
  ScoreRow,
} from '../../domain/types';
import { decodeFinished, decodeGame, decodePreferences } from '../../domain/validation';
import {
  DEFAULT_PREFERENCES,
  LIFETIME_GROUP_ID,
  WRITER_VERSION,
  openChessDb,
  scoreKey,
  type ChessNookDB,
  type ControlRecord,
} from './schema';

export type HistoryFilter = Scope | 'cpu' | 'all';

export type Mutation =
  | Readonly<{ kind: 'start'; game: Game }>
  | Readonly<{ kind: 'update'; game: Game }>
  | Readonly<{ kind: 'finish'; game: Finished }>
  | Readonly<{ kind: 'reset'; scope: Scope; nextGroupId: string }>
  | Readonly<{ kind: 'clear'; nextEpoch: string }>;

export type Change = Readonly<{
  id: string;
  expected: Expected;
  mutation: Mutation;
}>;

export type CommitResult =
  | Readonly<{ status: 'ok' | 'duplicate'; epoch: string; dataVersion: number }>
  | Readonly<{ status: 'conflict' | 'incompatible' }>
  | Readonly<{ status: 'unavailable'; cause: 'quota' | 'denied' | 'io' }>;

export type LoadedSnapshot = Readonly<{
  expected: Expected;
  active: Game | null;
  activeCorrupt: boolean;
  groups: Readonly<Partial<Record<Scope, string>>>;
  scores: Readonly<Record<string, ScoreRow>>;
  preferences: Preferences;
  historyCount: number;
  quarantineCount: number;
}>;

export type HistoryPage = Readonly<{
  items: readonly Finished[];
  hasMore: boolean;
  nextCursor: readonly [number, string] | null;
}>;

export interface GameRepository {
  load(): Promise<LoadedSnapshot>;
  claimOwnership(ownerToken: string, leaseMs: number, force?: boolean): Promise<Expected | null>;
  renewOwnership(ownerToken: string, leaseMs: number): Promise<boolean>;
  commit(change: Change): Promise<CommitResult>;
  page(filter: HistoryFilter, before?: readonly [number, string]): Promise<HistoryPage>;
  getFinished(id: string): Promise<Finished | null>;
  savePreferences(prefs: Preferences): Promise<void>;
  close(): void;
}

const SHARED_STORES = ['control', 'active', 'games', 'groups', 'scores', 'quarantine'] as const;
type SharedTx = IDBPTransaction<ChessNookDB, typeof SHARED_STORES, 'readwrite'>;

function randomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function classifyStorageError(err: unknown): 'quota' | 'denied' | 'io' {
  if (err instanceof DOMException) {
    if (err.name === 'QuotaExceededError') {
      return 'quota';
    }
    if (err.name === 'SecurityError' || err.name === 'InvalidStateError') {
      return 'denied';
    }
  }
  return 'io';
}

async function ensureControl(db: IDBPDatabase<ChessNookDB>): Promise<ControlRecord> {
  const tx = db.transaction('control', 'readwrite');
  const existing = await tx.store.get('state');
  if (existing) {
    await tx.done;
    return existing;
  }
  const initial: ControlRecord = {
    key: 'state',
    epoch: randomId(),
    dataVersion: 1,
    ownerToken: '',
    leaseUntil: 0,
    minWriterVersion: WRITER_VERSION,
    lastCommitId: '',
  };
  await tx.store.put(initial);
  await tx.done;
  return initial;
}

function validatePlayableGame(raw: unknown): Game | null {
  const decoded = decodeGame(raw);
  if (!decoded) {
    return null;
  }
  try {
    const pos = replayMoves(decoded.initialFen, decoded.moves);
    return pos.outcome === null ? decoded : null;
  } catch {
    return null;
  }
}

async function quarantineActive(
  db: IDBPDatabase<ChessNookDB>,
  raw: unknown,
  reason: string,
): Promise<void> {
  const tx = db.transaction(['active', 'quarantine'], 'readwrite');
  await tx.objectStore('quarantine').put({
    id: `active-${randomId()}`,
    reason,
    recordedAt: Date.now(),
    raw,
  });
  await tx.objectStore('active').delete('current');
  await tx.done;
}

function toExpected(ctrl: ControlRecord, active: Game | null): Expected {
  return {
    epoch: ctrl.epoch,
    gameId: active ? active.id : null,
    rev: active ? active.rev : null,
    ownerToken: ctrl.ownerToken,
    dataVersion: ctrl.dataVersion,
  };
}

function checkPreconditions(
  ctrl: ControlRecord,
  expected: Expected,
  commitId: string,
): 'ok' | 'duplicate' | 'conflict' | 'incompatible' {
  if (ctrl.minWriterVersion > WRITER_VERSION) {
    return 'incompatible';
  }
  if (ctrl.ownerToken !== expected.ownerToken) {
    return 'conflict';
  }
  if (ctrl.lastCommitId === commitId && ctrl.epoch === expected.epoch) {
    return 'duplicate';
  }
  if (ctrl.epoch !== expected.epoch || ctrl.dataVersion !== expected.dataVersion) {
    return 'conflict';
  }
  return 'ok';
}

async function updateScoreBucket(
  tx: SharedTx,
  scope: Scope,
  groupId: string,
  game: Finished,
): Promise<void> {
  const key = scoreKey(scope, groupId);
  const existing = await tx.objectStore('scores').get(key);
  const base = existing ?? createEmptyScoreRow(scope, groupId);
  const next = applyScoreDelta(base, game.setup, game.outcome);
  await tx.objectStore('scores').put({ ...next, id: key });
}

async function applyStart(tx: SharedTx, game: Game, expected: Expected): Promise<boolean> {
  const active = await tx.objectStore('active').get('current');
  const currentId = active?.game.id ?? null;
  const currentRev = active?.game.rev ?? null;
  if (currentId !== expected.gameId || currentRev !== expected.rev) {
    return false;
  }
  const scope = deriveScope(game.setup);
  await tx.objectStore('groups').put({ scope, groupId: game.groupId });
  const key = scoreKey(scope, game.groupId);
  const existingScore = await tx.objectStore('scores').get(key);
  if (!existingScore) {
    await tx.objectStore('scores').put({ ...createEmptyScoreRow(scope, game.groupId), id: key });
  }
  await tx.objectStore('active').put({ key: 'current', game });
  return true;
}

async function applyUpdate(tx: SharedTx, game: Game, expected: Expected): Promise<boolean> {
  const active = await tx.objectStore('active').get('current');
  if (!active || active.game.id !== expected.gameId || active.game.rev !== expected.rev) {
    return false;
  }
  if (game.id !== active.game.id || game.rev !== active.game.rev + 1) {
    return false;
  }
  await tx.objectStore('active').put({ key: 'current', game });
  return true;
}

async function applyFinish(
  tx: SharedTx,
  game: Finished,
  expected: Expected,
): Promise<'ok' | 'duplicate' | 'conflict'> {
  const existing = await tx.objectStore('games').get(game.id);
  if (existing) {
    const sameResult =
      existing.outcome.reason === game.outcome.reason &&
      existing.outcome.winner === game.outcome.winner &&
      existing.moves.length === game.moves.length;
    return sameResult ? 'duplicate' : 'conflict';
  }
  const active = await tx.objectStore('active').get('current');
  if (!active || active.game.id !== expected.gameId || active.game.rev !== expected.rev) {
    return 'conflict';
  }
  await tx.objectStore('games').add(game);
  await updateScoreBucket(tx, game.scope, game.groupId, game);
  await updateScoreBucket(tx, game.scope, LIFETIME_GROUP_ID, game);
  await tx.objectStore('active').delete('current');
  return 'ok';
}

async function applyReset(tx: SharedTx, scope: Scope, nextGroupId: string): Promise<boolean> {
  const active = await tx.objectStore('active').get('current');
  if (active && deriveScope(active.game.setup) === scope) {
    return false;
  }
  await tx.objectStore('groups').put({ scope, groupId: nextGroupId });
  const key = scoreKey(scope, nextGroupId);
  await tx.objectStore('scores').put({ ...createEmptyScoreRow(scope, nextGroupId), id: key });
  return true;
}

async function applyClear(tx: SharedTx): Promise<void> {
  await tx.objectStore('active').clear();
  await tx.objectStore('games').clear();
  await tx.objectStore('groups').clear();
  await tx.objectStore('scores').clear();
  await tx.objectStore('quarantine').clear();
}

async function executeMutation(
  tx: SharedTx,
  change: Change,
): Promise<'ok' | 'duplicate' | 'conflict'> {
  const { mutation, expected } = change;
  if (mutation.kind === 'start') {
    return (await applyStart(tx, mutation.game, expected)) ? 'ok' : 'conflict';
  }
  if (mutation.kind === 'update') {
    return (await applyUpdate(tx, mutation.game, expected)) ? 'ok' : 'conflict';
  }
  if (mutation.kind === 'finish') {
    return applyFinish(tx, mutation.game, expected);
  }
  if (mutation.kind === 'reset') {
    return (await applyReset(tx, mutation.scope, mutation.nextGroupId)) ? 'ok' : 'conflict';
  }
  await applyClear(tx);
  return 'ok';
}

function buildRange(
  filter: HistoryFilter,
  before?: readonly [number, string],
): IDBKeyRange | undefined {
  const maxTime = Number.MAX_SAFE_INTEGER;
  if (filter === 'all') {
    return before ? IDBKeyRange.upperBound([before[0], before[1]], true) : undefined;
  }
  if (filter === 'cpu') {
    const upper: [string, number, string] = before
      ? ['cpu', before[0], before[1]]
      : ['cpu', maxTime, '\uffff'];
    return IDBKeyRange.bound(['cpu', 0, ''], upper, false, Boolean(before));
  }
  const upper: [string, number, string] = before
    ? [filter, before[0], before[1]]
    : [filter, maxTime, '\uffff'];
  return IDBKeyRange.bound([filter, 0, ''], upper, false, Boolean(before));
}

async function readHistoryPage(
  db: IDBPDatabase<ChessNookDB>,
  filter: HistoryFilter,
  before?: readonly [number, string],
): Promise<HistoryPage> {
  const tx = db.transaction('games', 'readonly');
  const indexName =
    filter === 'all'
      ? 'by-finishedAt'
      : filter === 'cpu'
        ? 'by-kind-finishedAt'
        : 'by-scope-finishedAt';
  const items: Finished[] = [];
  let cursor = await tx.store.index(indexName).openCursor(buildRange(filter, before), 'prev');
  while (cursor && items.length < 21) {
    const decoded = decodeFinished(cursor.value);
    if (decoded) items.push(decoded);
    cursor = await cursor.continue();
  }
  await tx.done;
  const hasMore = items.length > 20;
  const pageItems = hasMore ? items.slice(0, 20) : items;
  const last = pageItems[pageItems.length - 1];
  return { items: pageItems, hasMore, nextCursor: hasMore && last ? [last.finishedAt, last.id] : null };
}

function indexLoadedMaps(
  groupRows: readonly { scope: Scope; groupId: string }[],
  scoreRows: readonly (ScoreRow & { id: string })[],
): { groups: Partial<Record<Scope, string>>; scores: Record<string, ScoreRow> } {
  const groups: Partial<Record<Scope, string>> = {};
  for (const row of groupRows) groups[row.scope] = row.groupId;
  const scores: Record<string, ScoreRow> = {};
  for (const row of scoreRows) scores[row.id] = row;
  return { groups, scores };
}

async function loadAllState(db: IDBPDatabase<ChessNookDB>): Promise<LoadedSnapshot> {
  const ctrl = await ensureControl(db);
  const tx = db.transaction(['active', 'groups', 'scores', 'preferences', 'games', 'quarantine']);
  const [activeRec, groupRows, scoreRows, prefRec, historyCount, quarantineCount] = await Promise.all([
    tx.objectStore('active').get('current'),
    tx.objectStore('groups').getAll(),
    tx.objectStore('scores').getAll(),
    tx.objectStore('preferences').get('ui'),
    tx.objectStore('games').count(),
    tx.objectStore('quarantine').count(),
  ]);
  await tx.done;
  const active = activeRec ? validatePlayableGame(activeRec.game) : null;
  const activeCorrupt = Boolean(activeRec && !active);
  if (activeCorrupt && activeRec) {
    await quarantineActive(db, activeRec.game, 'invalid-active-game');
  }
  const { groups, scores } = indexLoadedMaps(groupRows, scoreRows);
  return {
    expected: toExpected(ctrl, active),
    active,
    activeCorrupt,
    groups,
    scores,
    preferences: decodePreferences(prefRec?.prefs) ?? DEFAULT_PREFERENCES,
    historyCount,
    quarantineCount: activeCorrupt ? quarantineCount + 1 : quarantineCount,
  };
}

async function finalizeCommit(
  tx: SharedTx,
  ctrl: ControlRecord,
  change: Change,
): Promise<CommitResult> {
  const nextEpoch = change.mutation.kind === 'clear' ? change.mutation.nextEpoch : ctrl.epoch;
  const nextVersion = ctrl.dataVersion + 1;
  await tx.objectStore('control').put({
    ...ctrl,
    epoch: nextEpoch,
    dataVersion: nextVersion,
    lastCommitId: change.id,
  });
  await tx.done;
  return { status: 'ok', epoch: nextEpoch, dataVersion: nextVersion };
}

function abortTx(tx: { abort(): void; done: Promise<void> }): void {
  tx.done.catch(() => undefined);
  tx.abort();
}

async function runCommitInTx(tx: SharedTx, change: Change): Promise<CommitResult> {
  const ctrl = await tx.objectStore('control').get('state');
  if (!ctrl) {
    abortTx(tx);
    return { status: 'conflict' };
  }
  const check = checkPreconditions(ctrl, change.expected, change.id);
  if (check === 'incompatible' || check === 'conflict') {
    abortTx(tx);
    return { status: check };
  }
  if (check === 'duplicate') {
    await tx.done;
    return { status: 'duplicate', epoch: ctrl.epoch, dataVersion: ctrl.dataVersion };
  }
  const outcome = await executeMutation(tx, change);
  if (outcome === 'conflict') {
    abortTx(tx);
    return { status: 'conflict' };
  }
  if (outcome === 'duplicate') {
    await tx.done;
    return { status: 'duplicate', epoch: ctrl.epoch, dataVersion: ctrl.dataVersion };
  }
  return finalizeCommit(tx, ctrl, change);
}

async function runCommit(db: IDBPDatabase<ChessNookDB>, change: Change): Promise<CommitResult> {
  try {
    return await runCommitInTx(db.transaction([...SHARED_STORES], 'readwrite'), change);
  } catch (err) {
    return { status: 'unavailable', cause: classifyStorageError(err) };
  }
}

function isLeaseHeldByOther(ctrl: ControlRecord, ownerToken: string, now: number): boolean {
  return ctrl.ownerToken !== '' && ctrl.ownerToken !== ownerToken && ctrl.leaseUntil > now;
}

async function claimOwnershipTx(
  db: IDBPDatabase<ChessNookDB>,
  ownerToken: string,
  leaseMs: number,
  force = false,
): Promise<Expected | null> {
  const tx = db.transaction(['control', 'active'], 'readwrite');
  const ctrl = await tx.objectStore('control').get('state');
  const now = Date.now();
  if (!ctrl || ctrl.minWriterVersion > WRITER_VERSION || (!force && isLeaseHeldByOther(ctrl, ownerToken, now))) {
    abortTx(tx);
    return null;
  }
  const nextCtrl: ControlRecord = { ...ctrl, ownerToken, leaseUntil: now + leaseMs };
  await tx.objectStore('control').put(nextCtrl);
  const activeRec = await tx.objectStore('active').get('current');
  await tx.done;
  return toExpected(nextCtrl, activeRec?.game ?? null);
}

async function renewOwnershipTx(
  db: IDBPDatabase<ChessNookDB>,
  ownerToken: string,
  leaseMs: number,
): Promise<boolean> {
  const tx = db.transaction('control', 'readwrite');
  const ctrl = await tx.objectStore('control').get('state');
  if (!ctrl || ctrl.ownerToken !== ownerToken) {
    abortTx(tx);
    return false;
  }
  await tx.objectStore('control').put({ ...ctrl, leaseUntil: Date.now() + leaseMs });
  await tx.done;
  return true;
}

export async function createIndexedDbRepository(
  dbName?: string,
  onVersionChange?: () => void,
): Promise<GameRepository> {
  const db = await openChessDb(dbName, onVersionChange);
  await ensureControl(db);
  return {
    load: () => loadAllState(db),
    claimOwnership: (ownerToken, leaseMs, force) => claimOwnershipTx(db, ownerToken, leaseMs, force),
    renewOwnership: (ownerToken, leaseMs) => renewOwnershipTx(db, ownerToken, leaseMs),
    commit: (change) => runCommit(db, change),
    page: (filter, before) => readHistoryPage(db, filter, before),
    getFinished: async (id) => decodeFinished(await db.get('games', id)),
    savePreferences: async (prefs) => {
      const tx = db.transaction('preferences', 'readwrite');
      await tx.store.put({ key: 'ui', prefs });
      await tx.done;
    },
    close: () => db.close(),
  };
}
