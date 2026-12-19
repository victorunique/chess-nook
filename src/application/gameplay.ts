import type { SearchTicket } from '../adapters/engine/stockfishWorker';
import type { HistoryFilter } from '../adapters/storage/repository';
import { COPY, formatHintSentence } from '../content/en-GB/strings';
import { replayAtCursor, replayMoves } from '../domain/rules/replay';
import { deriveScope } from '../domain/scoring';
import type { Colour, Finished, Game, Move, Outcome, Setup, Square } from '../domain/types';
import {
  cancelSearch,
  enqueue,
  ensureOwnership,
  handleWriteFailure,
  patch,
  persistUpdate,
  reloadFromRepo,
  setBrowserHash,
  updateVolatileScores,
  type InternalCtx,
} from './context';
import {
  computeBoardOrientation,
  createNewGame,
  formatMoveAnnouncement,
  generateId,
  isComputerTurn,
} from './helpers';
import type { Route } from './types';

function ticketMatchesContext(ctx: InternalCtx, ticket: SearchTicket): boolean {
  const s = ctx.snapshot;
  if (ctx.searchTicket?.id !== ticket.id || ticket.generation !== ctx.generation) return false;
  return s.route.name === 'play' && s.modal.kind === 'none';
}

function isTicketValid(ctx: InternalCtx, ticket: SearchTicket): boolean {
  const s = ctx.snapshot;
  if (!ticketMatchesContext(ctx, ticket) || !s.activeGame || !s.activePosition) return false;
  if (s.activeGame.id !== ticket.gameId || s.activeGame.rev !== ticket.rev) return false;
  if (s.activePosition.turn !== ticket.turn || s.activePosition.outcome !== null) return false;
  const cpuTurn = isComputerTurn(s.activeGame, s.activePosition);
  return ticket.kind === 'move' ? cpuTurn : !cpuTurn;
}

export function scheduleComputerMoveIfDue(ctx: InternalCtx): void {
  const s = ctx.snapshot;
  if (s.route.name !== 'play' || s.modal.kind !== 'none' || s.ownership === 'reader') return;
  if (!s.activeGame || !s.activePosition || !isComputerTurn(s.activeGame, s.activePosition)) return;
  if (ctx.searchTicket?.kind === 'move') return;
  void dispatchEngineSearch(ctx, 'move');
}

async function recordHintAnnotation(ctx: InternalCtx, move: Move): Promise<void> {
  const game = ctx.snapshot.activeGame;
  const pos = ctx.snapshot.activePosition;
  if (!game || !pos) return;
  const piece = pos.board[move.from];
  const sentence = piece ? formatHintSentence(piece.type, move) : `Try ${move.from} to ${move.to}.`;
  let nextGame = game;
  if (!game.usedHint) {
    nextGame = { ...game, rev: game.rev + 1, usedHint: true, updatedAt: (ctx.deps.now ?? Date.now)() };
    await persistUpdate(ctx, nextGame);
  }
  patch(ctx, { activeGame: nextGame, hint: { move, sentence }, selectedSquare: move.from });
}

function handleSearchError(ctx: InternalCtx, ticketId: number, kind: 'move' | 'hint', err: unknown): void {
  if (err instanceof DOMException && err.name === 'AbortError') return;
  void enqueue(ctx, async () => {
    if (ctx.searchTicket?.id !== ticketId) return;
    ctx.searchTicket = null;
    ctx.searchAbort = null;
    patch(ctx, { search: 'failed', statusMessage: kind === 'hint' ? COPY.hintFailed : COPY.engineFailed });
  });
}

export async function dispatchEngineSearch(ctx: InternalCtx, kind: 'move' | 'hint'): Promise<void> {
  const s = ctx.snapshot;
  if (!s.activeGame || !s.activePosition) return;
  cancelSearch(ctx);
  const abort = new AbortController();
  ctx.searchAbort = abort;
  const ticket: SearchTicket = {
    id: (ctx.searchCounter += 1), generation: ctx.generation, epoch: ctx.expected?.epoch ?? 'volatile',
    ownerToken: ctx.ownerToken, gameId: s.activeGame.id, rev: s.activeGame.rev, turn: s.activePosition.turn, kind,
  };
  ctx.searchTicket = ticket;
  patch(ctx, { search: kind, statusMessage: kind === 'move' ? COPY.engineThinking : null });
  try {
    const reply = await ctx.deps.engine.search(s.activeGame, ticket, abort.signal);
    await enqueue(ctx, async () => {
      if (!isTicketValid(ctx, reply.ticket)) return;
      ctx.searchTicket = null;
      ctx.searchAbort = null;
      patch(ctx, { search: 'ready', statusMessage: null });
      if (kind === 'move') await applyValidatedMove(ctx, reply.move);
      else await recordHintAnnotation(ctx, reply.move);
    });
  } catch (err) {
    handleSearchError(ctx, ticket.id, kind, err);
  }
}

async function persistFinish(ctx: InternalCtx, finished: Finished): Promise<boolean> {
  if (ctx.snapshot.ownership === 'isolated' || !ctx.deps.repository || !ctx.expected) return true;
  const res = await ctx.deps.repository.commit({
    id: generateId(),
    expected: ctx.expected,
    mutation: { kind: 'finish', game: finished },
  });
  if (res.status === 'ok' || res.status === 'duplicate') {
    ctx.expected = { ...ctx.expected, epoch: res.epoch, dataVersion: res.dataVersion, gameId: null, rev: null };
    ctx.deps.tabs.broadcast({ epoch: res.epoch, dataVersion: res.dataVersion, kind: 'finish' });
    await reloadFromRepo(ctx);
    return false;
  }
  handleWriteFailure(ctx, res.status);
  return true;
}

export async function settleGame(ctx: InternalCtx, game: Game, outcome: Outcome): Promise<void> {
  const finished: Finished = {
    ...game, outcome, scope: deriveScope(game.setup), finishedAt: (ctx.deps.now ?? Date.now)(),
  };
  const unsaved = await persistFinish(ctx, finished);
  if (unsaved) {
    ctx.volatileFinished.set(finished.id, finished);
    patch(ctx, {
      activeGame: null, activePosition: null,
      scores: updateVolatileScores(ctx.snapshot.scores, finished),
      historyCount: ctx.snapshot.historyCount + 1,
    });
  }
  ctx.deps.sound.playEnd();
  const route: Route = { name: 'result', id: finished.id };
  setBrowserHash(route);
  patch(ctx, {
    route, resultGame: finished, resultModalOpen: true, resultUnsaved: unsaved,
    selectedSquare: null, hint: null, modal: { kind: 'none' },
  });
}

export async function applyValidatedMove(ctx: InternalCtx, move: Move): Promise<void> {
  const game = ctx.snapshot.activeGame;
  const prevPos = ctx.snapshot.activePosition;
  if (!game || !prevPos || prevPos.outcome !== null) return;
  const legal = prevPos.legalMoves.find((m) => m.from === move.from && m.to === move.to && m.promotion === move.promotion);
  if (!legal) return;
  const nextMoves = [...game.moves, move];
  const nextPos = replayMoves(game.initialFen, nextMoves);
  const nextGame: Game = { ...game, rev: game.rev + 1, moves: nextMoves, updatedAt: (ctx.deps.now ?? Date.now)() };
  const announcement = formatMoveAnnouncement(prevPos, nextPos, move.from, move.to);
  if (nextPos.outcome) {
    patch(ctx, { activeGame: nextGame, activePosition: nextPos, announcement });
    await settleGame(ctx, nextGame, nextPos.outcome);
    return;
  }
  await persistUpdate(ctx, nextGame);
  if (legal.isCapture) ctx.deps.sound.playCapture();
  else ctx.deps.sound.playMove();
  patch(ctx, {
    activeGame: nextGame, activePosition: nextPos, selectedSquare: null, hint: null, announcement,
    statusMessage: nextPos.inCheck ? COPY.checkTip : null,
    boardOrientation: computeBoardOrientation(nextGame, nextPos, ctx.snapshot.preferences),
  });
  scheduleComputerMoveIfDue(ctx);
}

async function prepareCpuIfNeeded(ctx: InternalCtx, setup: Setup): Promise<boolean> {
  if (setup.kind !== 'cpu') return true;
  patch(ctx, { search: 'loading', statusMessage: COPY.enginePreparing });
  const abort = new AbortController();
  ctx.searchAbort = abort;
  try {
    await ctx.deps.engine.prepare(abort.signal);
    ctx.searchAbort = null;
    return true;
  } catch (err) {
    if (!(err instanceof DOMException && err.name === 'AbortError')) {
      patch(ctx, { search: 'failed', statusMessage: COPY.engineFailed });
    }
    return false;
  }
}

async function persistStart(ctx: InternalCtx, game: Game): Promise<boolean> {
  if (!ctx.deps.repository || !ctx.expected || ctx.snapshot.ownership !== 'owner') return true;
  const res = await ctx.deps.repository.commit({
    id: generateId(),
    expected: ctx.expected,
    mutation: { kind: 'start', game },
  });
  if (res.status !== 'ok' && res.status !== 'duplicate') {
    handleWriteFailure(ctx, res.status);
    return false;
  }
  ctx.expected = { ...ctx.expected, epoch: res.epoch, dataVersion: res.dataVersion, gameId: game.id, rev: game.rev };
  ctx.deps.tabs.broadcast({ epoch: res.epoch, dataVersion: res.dataVersion, kind: 'start' });
  await reloadFromRepo(ctx);
  return true;
}

export async function startWithSetup(ctx: InternalCtx, setup: Setup): Promise<void> {
  if (!(await ensureOwnership(ctx))) return;
  cancelSearch(ctx);
  if (!(await prepareCpuIfNeeded(ctx, setup))) return;
  const scope = deriveScope(setup);
  const groupId = ctx.snapshot.groups[scope] ?? generateId();
  const game = createNewGame(setup, groupId, (ctx.deps.now ?? Date.now)());
  if (!(await persistStart(ctx, game))) return;
  const pos = replayMoves(game.initialFen, []);
  const route: Route = { name: 'play' };
  setBrowserHash(route);
  patch(ctx, {
    route, activeGame: game, activePosition: pos, resultGame: null, resultModalOpen: false,
    selectedSquare: null, hint: null, modal: { kind: 'none' }, statusMessage: null,
    search: setup.kind === 'cpu' ? 'ready' : 'absent',
    boardOrientation: computeBoardOrientation(game, pos, ctx.snapshot.preferences),
  });
  scheduleComputerMoveIfDue(ctx);
}

export async function loadHistoryPage(ctx: InternalCtx, filter: HistoryFilter, append: boolean): Promise<void> {
  const before = append ? (ctx.snapshot.history.nextCursor ?? undefined) : undefined;
  patch(ctx, { history: { ...ctx.snapshot.history, filter, loading: true } });
  if (!ctx.deps.repository) {
    const all = [...ctx.volatileFinished.values()].sort((a, b) => b.finishedAt - a.finishedAt);
    const items = filter === 'all' ? all : filter === 'cpu' ? all.filter((g) => g.setup.kind === 'cpu') : all.filter((g) => g.scope === filter);
    patch(ctx, { history: { filter, items, hasMore: false, nextCursor: null, loading: false } });
    return;
  }
  const page = await ctx.deps.repository.page(filter, before);
  const items = append ? [...ctx.snapshot.history.items, ...page.items] : page.items;
  patch(ctx, { history: { filter, items, hasMore: page.hasMore, nextCursor: page.nextCursor, loading: false } });
}

async function resolveFinished(ctx: InternalCtx, id: string): Promise<Finished | null> {
  const cached = ctx.volatileFinished.get(id) ?? (ctx.snapshot.resultGame?.id === id ? ctx.snapshot.resultGame : null);
  if (cached) return cached;
  return ctx.deps.repository ? ctx.deps.repository.getFinished(id) : null;
}

export async function openFinishedById(ctx: InternalCtx, id: string, mode: 'result' | 'replay'): Promise<void> {
  const found = await resolveFinished(ctx, id);
  if (!found) {
    setBrowserHash({ name: 'home' });
    patch(ctx, { route: { name: 'home' } });
    return;
  }
  if (mode === 'result') {
    patch(ctx, { route: { name: 'result', id }, resultGame: found, resultModalOpen: true });
    return;
  }
  const cursor = found.moves.length;
  const orientation: Colour = found.setup.kind === 'cpu' && found.setup.white === 'computer' ? 'b' : 'w';
  patch(ctx, { route: { name: 'replay', id }, replay: { game: found, cursor, position: replayAtCursor(found.initialFen, found.moves, cursor), orientation } });
}

function canHumanInteract(ctx: InternalCtx): boolean {
  const s = ctx.snapshot;
  if (s.route.name !== 'play' || s.modal.kind !== 'none' || !s.activeGame || !s.activePosition) return false;
  return s.activePosition.outcome === null && !isComputerTurn(s.activeGame, s.activePosition);
}

function tryMoveFromSelected(ctx: InternalCtx, from: Square, to: Square): Promise<void> | null {
  const pos = ctx.snapshot.activePosition;
  if (!pos) return null;
  const matches = pos.legalMoves.filter((m) => m.from === from && m.to === to);
  if (matches.length > 1) {
    patch(ctx, { modal: { kind: 'promotion', from, to, colour: pos.turn } });
    return Promise.resolve();
  }
  const first = matches[0];
  if (!first) return null;
  return applyValidatedMove(
    ctx,
    first.promotion ? { from: first.from, to: first.to, promotion: first.promotion } : { from: first.from, to: first.to },
  );
}

function selectFriendlyOrReportIllegal(ctx: InternalCtx, square: Square, hadSelection: boolean): void {
  const pos = ctx.snapshot.activePosition;
  if (!pos) return;
  const clicked = pos.board[square];
  if (clicked?.colour === pos.turn) {
    const hasEp = pos.legalMoves.some((m) => m.from === square && m.isEnPassant);
    patch(ctx, { selectedSquare: square, statusMessage: hasEp ? COPY.enPassantTip : pos.inCheck ? COPY.checkTip : null });
  } else if (hadSelection) {
    patch(ctx, { statusMessage: pos.inCheck ? COPY.illegalCheckTip : COPY.illegalGenericTip });
  }
}

export function handleSquareSelection(ctx: InternalCtx, square: Square): Promise<void> {
  if (!canHumanInteract(ctx) || !ctx.snapshot.activePosition) return Promise.resolve();
  const pos = ctx.snapshot.activePosition;
  const selected = ctx.snapshot.selectedSquare;
  if (selected === square) {
    patch(ctx, { selectedSquare: null, statusMessage: pos.inCheck ? COPY.checkTip : null });
    return Promise.resolve();
  }
  if (selected) {
    const moveAttempt = tryMoveFromSelected(ctx, selected, square);
    if (moveAttempt) return moveAttempt;
  }
  selectFriendlyOrReportIllegal(ctx, square, Boolean(selected));
  return Promise.resolve();
}

export async function applyUndoTruncate(ctx: InternalCtx, nextLength: number): Promise<void> {
  const game = ctx.snapshot.activeGame;
  if (!game) return;
  cancelSearch(ctx);
  const nextMoves = game.moves.slice(0, nextLength);
  const nextPos = replayMoves(game.initialFen, nextMoves);
  const nextGame: Game = { ...game, rev: game.rev + 1, moves: nextMoves, usedUndo: true, updatedAt: (ctx.deps.now ?? Date.now)() };
  await persistUpdate(ctx, nextGame);
  patch(ctx, {
    activeGame: nextGame, activePosition: nextPos, selectedSquare: null, hint: null, modal: { kind: 'none' },
    statusMessage: nextPos.inCheck ? COPY.checkTip : null,
    boardOrientation: computeBoardOrientation(nextGame, nextPos, ctx.snapshot.preferences),
  });
}

export async function handleRouteSync(ctx: InternalCtx, route: Route): Promise<void> {
  cancelSearch(ctx);
  patch(ctx, { route, modal: { kind: 'none' }, resultModalOpen: false, selectedSquare: null, hint: null });
  if (route.name === 'play') {
    if (!ctx.snapshot.activeGame) {
      setBrowserHash({ name: 'home' });
      patch(ctx, { route: { name: 'home' } });
      return;
    }
    await ensureOwnership(ctx);
    scheduleComputerMoveIfDue(ctx);
  } else if (route.name === 'history') {
    await loadHistoryPage(ctx, ctx.snapshot.history.filter, false);
  } else if (route.name === 'result') {
    await openFinishedById(ctx, route.id, 'result');
  } else if (route.name === 'replay') {
    await openFinishedById(ctx, route.id, 'replay');
  }
}
