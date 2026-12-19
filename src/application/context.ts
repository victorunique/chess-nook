import type { SoundPlayer } from '../adapters/browser/audio';
import type { TabCoordinator } from '../adapters/browser/ownership';
import type { EnginePort, SearchTicket } from '../adapters/engine/stockfishWorker';
import type { GameRepository } from '../adapters/storage/repository';
import { LIFETIME_GROUP_ID, scoreKey } from '../adapters/storage/schema';
import { COPY } from '../content/en-GB/strings';
import { applyScoreDelta, createEmptyScoreRow } from '../domain/scoring';
import type { Expected, Finished, Game } from '../domain/types';
import { computeBoardOrientation, computeSafePosition, generateId } from './helpers';
import { routeToHash } from './router';
import type { Route, ViewSnapshot } from './types';

export interface ControllerDeps {
  repository: GameRepository | null;
  engine: EnginePort;
  tabs: TabCoordinator;
  sound: SoundPlayer;
  randomColour?: () => number;
  now?: () => number;
}

export interface InternalCtx {
  deps: ControllerDeps;
  ownerToken: string;
  expected: Expected | null;
  snapshot: ViewSnapshot;
  listeners: Set<() => void>;
  searchAbort: AbortController | null;
  searchTicket: SearchTicket | null;
  searchCounter: number;
  generation: number;
  queue: Promise<void>;
  volatileFinished: Map<string, Finished>;
  disposed: boolean;
}

const LEASE_MS = 15_000;

export function emit(ctx: InternalCtx, next: ViewSnapshot): void {
  ctx.snapshot = next;
  for (const fn of ctx.listeners) fn();
}

export function patch(ctx: InternalCtx, partial: Partial<ViewSnapshot>): void {
  emit(ctx, { ...ctx.snapshot, ...partial });
}

export function cancelSearch(ctx: InternalCtx): void {
  ctx.generation += 1;
  ctx.searchTicket = null;
  if (ctx.searchAbort) {
    ctx.searchAbort.abort();
    ctx.searchAbort = null;
  }
  const s = ctx.snapshot.search;
  if (s === 'move' || s === 'hint' || s === 'loading') {
    patch(ctx, { search: 'ready' });
  }
}

export function enqueue(ctx: InternalCtx, task: () => Promise<void>): Promise<void> {
  ctx.queue = ctx.queue.then(task, task);
  return ctx.queue;
}

export function setBrowserHash(route: Route): void {
  if (typeof window === 'undefined') return;
  const target = routeToHash(route);
  if (window.location.hash !== target) window.location.hash = target;
}

export function handleWriteFailure(
  ctx: InternalCtx,
  status: 'conflict' | 'incompatible' | 'unavailable',
): void {
  if (status === 'incompatible') {
    patch(ctx, { persistence: 'incompatible', bannerError: COPY.incompatibleVersion });
  } else if (status === 'conflict') {
    patch(ctx, { persistence: 'conflict', ownership: 'reader', bannerError: COPY.anotherTabOwns });
  } else {
    patch(ctx, { persistence: 'volatile', bannerError: COPY.storageUnavailable });
  }
}

export async function ensureOwnership(ctx: InternalCtx): Promise<boolean> {
  if (!ctx.deps.repository) {
    patch(ctx, { ownership: 'isolated', persistence: 'volatile', bannerError: COPY.storageUnavailable });
    return true;
  }
  if (ctx.snapshot.ownership === 'owner') return true;
  const hasWebLocks = typeof navigator !== 'undefined' && Boolean(navigator.locks);
  const ok = await ctx.deps.tabs.acquire(async () => {
    const exp = await ctx.deps.repository?.claimOwnership(ctx.ownerToken, LEASE_MS, hasWebLocks);
    if (!exp) throw new Error('lease-busy');
    ctx.expected = exp;
  }, () => {
    if (!ctx.disposed) {
      cancelSearch(ctx);
      patch(ctx, { ownership: 'reader', persistence: 'conflict', bannerError: COPY.anotherTabOwns });
    }
  });
  if (!ok) {
    patch(ctx, { ownership: 'reader', persistence: 'conflict', bannerError: COPY.anotherTabOwns });
    return false;
  }
  patch(ctx, { ownership: 'owner', persistence: 'clean', bannerError: null });
  return true;
}

export async function reloadFromRepo(ctx: InternalCtx): Promise<void> {
  const repo = ctx.deps.repository;
  if (!repo) {
    patch(ctx, { persistence: 'volatile', ownership: 'isolated', bannerError: COPY.storageUnavailable });
    return;
  }
  try {
    const loaded = await repo.load();
    ctx.expected = loaded.expected;
    ctx.deps.sound.setEnabled(loaded.preferences.soundEnabled);
    const activePosition = computeSafePosition(loaded.active);
    const boardOrientation = computeBoardOrientation(loaded.active, activePosition, loaded.preferences);
    patch(ctx, {
      persistence: 'clean',
      activeGame: loaded.active,
      activePosition,
      boardOrientation,
      groups: loaded.groups,
      scores: loaded.scores,
      preferences: loaded.preferences,
      historyCount: loaded.historyCount,
      quarantineCount: loaded.quarantineCount,
      localDraft: { ...ctx.snapshot.localDraft, autoFlip: loaded.preferences.localAutoFlip },
      bannerError: loaded.activeCorrupt ? COPY.corruptActive : ctx.snapshot.bannerError,
    });
  } catch {
    patch(ctx, { persistence: 'volatile', ownership: 'isolated', bannerError: COPY.storageUnavailable });
  }
}

export async function persistUpdate(ctx: InternalCtx, game: Game): Promise<void> {
  if (!ctx.deps.repository || !ctx.expected || ctx.snapshot.ownership === 'isolated') return;
  const res = await ctx.deps.repository.commit({
    id: generateId(),
    expected: ctx.expected,
    mutation: { kind: 'update', game },
  });
  if (res.status === 'ok' || res.status === 'duplicate') {
    ctx.expected = { ...ctx.expected, epoch: res.epoch, dataVersion: res.dataVersion, gameId: game.id, rev: game.rev };
    ctx.deps.tabs.broadcast({ epoch: res.epoch, dataVersion: res.dataVersion, kind: 'update' });
    return;
  }
  handleWriteFailure(ctx, res.status);
}

export function updateVolatileScores(
  scores: ViewSnapshot['scores'],
  finished: Finished,
): ViewSnapshot['scores'] {
  const gKey = scoreKey(finished.scope, finished.groupId);
  const lKey = scoreKey(finished.scope, LIFETIME_GROUP_ID);
  const gBase = scores[gKey] ?? createEmptyScoreRow(finished.scope, finished.groupId);
  const lBase = scores[lKey] ?? createEmptyScoreRow(finished.scope, LIFETIME_GROUP_ID);
  return {
    ...scores,
    [gKey]: applyScoreDelta(gBase, finished.setup, finished.outcome),
    [lKey]: applyScoreDelta(lBase, finished.setup, finished.outcome),
  };
}
