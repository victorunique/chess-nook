import type { HistoryFilter } from '../adapters/storage/repository';
import { COPY } from '../content/en-GB/strings';
import { classifyResignation } from '../domain/rules/outcome';
import { replayAtCursor } from '../domain/rules/replay';
import { computeCpuUndoSlice, computeLocalUndoSlice, seatForColour } from '../domain/scoring';
import type { Colour, Move, Preferences, Promotion, Scope, Setup, Square } from '../domain/types';
import {
  cancelSearch,
  enqueue,
  ensureOwnership,
  handleWriteFailure,
  patch,
  reloadFromRepo,
  setBrowserHash,
  type ControllerDeps,
  type InternalCtx,
} from './context';
import {
  applyUndoTruncate,
  applyValidatedMove,
  dispatchEngineSearch,
  handleRouteSync,
  handleSquareSelection,
  loadHistoryPage,
  scheduleComputerMoveIfDue,
  settleGame,
  startWithSetup,
} from './gameplay';
import {
  computeBoardOrientation,
  createInitialSnapshot,
  generateId,
  invertSetupColours,
  isComputerTurn,
  resolveCpuSetup,
} from './helpers';
import { parseHashRoute } from './router';
import type { ActiveModal, Route, ViewSnapshot } from './types';

export type { ControllerDeps } from './context';

export interface GameController {
  subscribe(listener: () => void): () => void;
  getSnapshot(): ViewSnapshot;
  init(): Promise<void>;
  dispose(): void;
  navigate(route: Route): void;
  setCpuDraft(patch: Partial<ViewSnapshot['cpuDraft']>): void;
  setLocalDraft(patch: Partial<ViewSnapshot['localDraft']>): void;
  requestStartCpu(): Promise<void>;
  requestStartLocal(): Promise<void>;
  confirmReplaceGame(): Promise<void>;
  cancelModal(): void;
  openModal(modal: ActiveModal): void;
  selectOrMoveSquare(square: Square): Promise<void>;
  commitMove(move: Move): Promise<void>;
  choosePromotion(piece: Promotion): Promise<void>;
  requestHint(): Promise<void>;
  requestUndo(): Promise<void>;
  approveLocalUndo(): Promise<void>;
  requestOfferDraw(): void;
  approveOfferDraw(): Promise<void>;
  requestResign(): void;
  confirmResign(): Promise<void>;
  rematch(swapColours: boolean): Promise<void>;
  closeResultModal(): void;
  reopenResultModal(): void;
  flipBoard(): Promise<void>;
  setHistoryFilter(filter: HistoryFilter): Promise<void>;
  loadMoreHistory(): Promise<void>;
  stepReplay(target: 'start' | 'prev' | 'next' | 'end'): void;
  flipReplayBoard(): void;
  updatePreferences(patch: Partial<Preferences>): Promise<void>;
  confirmResetScore(scope: Scope): Promise<void>;
  confirmClearData(): Promise<void>;
  retryRecovery(): Promise<void>;
}

function attachBrowserListeners(ctx: InternalCtx): () => void {
  const unsubTabs = ctx.deps.tabs.subscribe((note) => {
    if (ctx.expected && note.epoch !== ctx.expected.epoch) {
      cancelSearch(ctx);
      ctx.volatileFinished.clear();
      setBrowserHash({ name: 'home' });
      patch(ctx, { route: { name: 'home' }, activeGame: null, activePosition: null, resultGame: null, modal: { kind: 'none' } });
    }
    void enqueue(ctx, () => reloadFromRepo(ctx));
  });
  const onHash = (): void => { void enqueue(ctx, () => handleRouteSync(ctx, parseHashRoute(window.location.hash))); };
  const onVis = (): void => {
    if (document.hidden) cancelSearch(ctx);
    else if (ctx.snapshot.route.name === 'play') scheduleComputerMoveIfDue(ctx);
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('hashchange', onHash);
    document.addEventListener('visibilitychange', onVis);
  }
  return () => {
    unsubTabs();
    if (typeof window !== 'undefined') {
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('visibilitychange', onVis);
    }
  };
}

async function beginStart(ctx: InternalCtx, setup: Setup): Promise<void> {
  if (ctx.snapshot.activeGame) {
    patch(ctx, { modal: { kind: 'replace', pendingSetup: setup } });
    return;
  }
  await startWithSetup(ctx, setup);
}

async function runRequestUndo(ctx: InternalCtx): Promise<void> {
  const g = ctx.snapshot.activeGame;
  if (!g) return;
  if (g.setup.kind === 'cpu') {
    const nextLen = computeCpuUndoSlice(g.setup, g.moves.length);
    if (nextLen !== null) await applyUndoTruncate(ctx, nextLen);
    return;
  }
  const local = computeLocalUndoSlice(g.setup, g.moves.length);
  if (local) patch(ctx, { modal: { kind: 'localUndo', requester: local.requester, approver: local.approver, rev: g.rev } });
}

async function runClearData(ctx: InternalCtx): Promise<void> {
  cancelSearch(ctx);
  ctx.deps.engine.dispose();
  if (!(await ensureOwnership(ctx)) || !ctx.deps.repository || !ctx.expected) {
    patch(ctx, { bannerError: COPY.clearFailed, modal: { kind: 'none' } });
    return;
  }
  const res = await ctx.deps.repository.commit({
    id: generateId(),
    expected: ctx.expected,
    mutation: { kind: 'clear', nextEpoch: generateId() },
  });
  if (res.status !== 'ok' && res.status !== 'duplicate') {
    patch(ctx, { bannerError: COPY.clearFailed, modal: { kind: 'none' } });
    return;
  }
  ctx.volatileFinished.clear();
  ctx.deps.tabs.broadcast({ epoch: res.epoch, dataVersion: res.dataVersion, kind: 'clear' });
  await reloadFromRepo(ctx);
  setBrowserHash({ name: 'home' });
  patch(ctx, { route: { name: 'home' }, resultGame: null, resultModalOpen: false, modal: { kind: 'none' }, bannerError: null });
}

async function runResetScore(ctx: InternalCtx, scope: Scope): Promise<void> {
  if (!(await ensureOwnership(ctx)) || !ctx.deps.repository || !ctx.expected) return;
  const res = await ctx.deps.repository.commit({
    id: generateId(),
    expected: ctx.expected,
    mutation: { kind: 'reset', scope, nextGroupId: generateId() },
  });
  if (res.status === 'ok' || res.status === 'duplicate') {
    ctx.deps.tabs.broadcast({ epoch: res.epoch, dataVersion: res.dataVersion, kind: 'reset' });
    await reloadFromRepo(ctx);
    patch(ctx, { modal: { kind: 'none' } });
  } else {
    handleWriteFailure(ctx, res.status);
  }
}

function stepReplayCursor(ctx: InternalCtx, target: 'start' | 'prev' | 'next' | 'end'): void {
  const r = ctx.snapshot.replay;
  if (!r.game) return;
  const max = r.game.moves.length;
  const next = target === 'start' ? 0 : target === 'end' ? max : target === 'prev' ? Math.max(0, r.cursor - 1) : Math.min(max, r.cursor + 1);
  patch(ctx, { replay: { ...r, cursor: next, position: replayAtCursor(r.game.initialFen, r.game.moves, next) } });
}

function openLocalDrawOffer(ctx: InternalCtx): void {
  const g = ctx.snapshot.activeGame;
  const p = ctx.snapshot.activePosition;
  if (!g || !p || g.setup.kind !== 'local' || g.moves.length < 2) return;
  patch(ctx, {
    modal: {
      kind: 'offerDraw',
      requester: seatForColour(g.setup, p.turn),
      approver: seatForColour(g.setup, p.turn === 'w' ? 'b' : 'w'),
      rev: g.rev,
    },
  });
}

function openResignPrompt(ctx: InternalCtx): void {
  const g = ctx.snapshot.activeGame;
  const p = ctx.snapshot.activePosition;
  if (!g || !p || isComputerTurn(g, p)) return;
  patch(ctx, { modal: { kind: 'resign', seat: seatForColour(g.setup, p.turn), colour: p.turn } });
}

function createCoreMethods(ctx: InternalCtx): Pick<
  GameController,
  'navigate' | 'setCpuDraft' | 'setLocalDraft' | 'requestStartCpu' | 'requestStartLocal' | 'confirmReplaceGame' | 'cancelModal' | 'openModal' | 'selectOrMoveSquare' | 'commitMove' | 'choosePromotion'
> {
  return {
    navigate: (route) => { setBrowserHash(route); void enqueue(ctx, () => handleRouteSync(ctx, route)); },
    setCpuDraft: (p) => patch(ctx, { cpuDraft: { ...ctx.snapshot.cpuDraft, ...p } }),
    setLocalDraft: (p) => patch(ctx, { localDraft: { ...ctx.snapshot.localDraft, ...p } }),
    requestStartCpu: () => enqueue(ctx, () => beginStart(ctx, resolveCpuSetup(ctx.snapshot.cpuDraft.level, ctx.snapshot.cpuDraft.colour, ctx.deps.randomColour ?? Math.random))),
    requestStartLocal: () => enqueue(ctx, async () => {
      const nextPrefs: Preferences = { ...ctx.snapshot.preferences, localAutoFlip: ctx.snapshot.localDraft.autoFlip };
      if (ctx.deps.repository) await ctx.deps.repository.savePreferences(nextPrefs);
      patch(ctx, { preferences: nextPrefs });
      await beginStart(ctx, { kind: 'local', white: ctx.snapshot.localDraft.p1Colour === 'w' ? 'p1' : 'p2' });
    }),
    confirmReplaceGame: () => enqueue(ctx, async () => { if (ctx.snapshot.modal.kind === 'replace') await startWithSetup(ctx, ctx.snapshot.modal.pendingSetup); }),
    cancelModal: () => { const wasHelp = ctx.snapshot.modal.kind === 'help'; patch(ctx, { modal: { kind: 'none' } }); if (wasHelp) scheduleComputerMoveIfDue(ctx); },
    openModal: (modal) => { if (modal.kind === 'help') cancelSearch(ctx); patch(ctx, { modal }); },
    selectOrMoveSquare: (sq) => enqueue(ctx, () => handleSquareSelection(ctx, sq)),
    commitMove: (move) => enqueue(ctx, () => applyValidatedMove(ctx, move)),
    choosePromotion: (piece) => enqueue(ctx, async () => {
      if (ctx.snapshot.modal.kind !== 'promotion') return;
      const { from, to } = ctx.snapshot.modal;
      patch(ctx, { modal: { kind: 'none' } });
      await applyValidatedMove(ctx, { from, to, promotion: piece });
    }),
  };
}

async function runApproveLocalUndo(ctx: InternalCtx): Promise<void> {
  const m = ctx.snapshot.modal;
  const g = ctx.snapshot.activeGame;
  if (m.kind === 'localUndo' && g && g.rev === m.rev && g.moves.length > 0) {
    await applyUndoTruncate(ctx, g.moves.length - 1);
  }
}

async function runApproveOfferDraw(ctx: InternalCtx): Promise<void> {
  const m = ctx.snapshot.modal;
  const g = ctx.snapshot.activeGame;
  if (m.kind === 'offerDraw' && g && g.rev === m.rev) {
    await settleGame(ctx, { ...g, rev: g.rev + 1 }, { reason: 'agreement', winner: null });
  }
}

async function runConfirmResign(ctx: InternalCtx): Promise<void> {
  const m = ctx.snapshot.modal;
  const g = ctx.snapshot.activeGame;
  const p = ctx.snapshot.activePosition;
  if (m.kind === 'resign' && g && p) {
    await settleGame(ctx, { ...g, rev: g.rev + 1 }, classifyResignation(p, m.colour));
  }
}

async function runFlipBoard(ctx: InternalCtx): Promise<void> {
  const next: Colour = ctx.snapshot.boardOrientation === 'w' ? 'b' : 'w';
  const prefs: Preferences = { ...ctx.snapshot.preferences, localOrientation: next };
  if (ctx.deps.repository) await ctx.deps.repository.savePreferences(prefs);
  patch(ctx, { preferences: prefs, boardOrientation: next });
}

function createPlayMethods(ctx: InternalCtx): Pick<
  GameController,
  'requestHint' | 'requestUndo' | 'approveLocalUndo' | 'requestOfferDraw' | 'approveOfferDraw' | 'requestResign' | 'confirmResign' | 'rematch' | 'closeResultModal' | 'reopenResultModal' | 'flipBoard'
> {
  return {
    requestHint: () => enqueue(ctx, async () => {
      const s = ctx.snapshot;
      if (!s.activeGame || !s.activePosition || s.activeGame.setup.kind !== 'cpu' || isComputerTurn(s.activeGame, s.activePosition) || s.search === 'hint') return;
      void dispatchEngineSearch(ctx, 'hint');
    }),
    requestUndo: () => enqueue(ctx, () => runRequestUndo(ctx)),
    approveLocalUndo: () => enqueue(ctx, () => runApproveLocalUndo(ctx)),
    requestOfferDraw: () => openLocalDrawOffer(ctx),
    approveOfferDraw: () => enqueue(ctx, () => runApproveOfferDraw(ctx)),
    requestResign: () => openResignPrompt(ctx),
    confirmResign: () => enqueue(ctx, () => runConfirmResign(ctx)),
    rematch: (swap) => enqueue(ctx, async () => { if (ctx.snapshot.resultGame) await startWithSetup(ctx, swap ? invertSetupColours(ctx.snapshot.resultGame.setup) : ctx.snapshot.resultGame.setup); }),
    closeResultModal: () => patch(ctx, { resultModalOpen: false }),
    reopenResultModal: () => patch(ctx, { resultModalOpen: true }),
    flipBoard: () => enqueue(ctx, () => runFlipBoard(ctx)),
  };
}

function createMetaMethods(ctx: InternalCtx): Pick<
  GameController,
  'setHistoryFilter' | 'loadMoreHistory' | 'stepReplay' | 'flipReplayBoard' | 'updatePreferences' | 'confirmResetScore' | 'confirmClearData' | 'retryRecovery'
> {
  return {
    setHistoryFilter: (filter) => enqueue(ctx, () => loadHistoryPage(ctx, filter, false)),
    loadMoreHistory: () => enqueue(ctx, () => loadHistoryPage(ctx, ctx.snapshot.history.filter, true)),
    stepReplay: (target) => stepReplayCursor(ctx, target),
    flipReplayBoard: () => patch(ctx, { replay: { ...ctx.snapshot.replay, orientation: ctx.snapshot.replay.orientation === 'w' ? 'b' : 'w' } }),
    updatePreferences: (p) => enqueue(ctx, async () => {
      const next: Preferences = { ...ctx.snapshot.preferences, ...p };
      ctx.deps.sound.setEnabled(next.soundEnabled);
      if (ctx.deps.repository) await ctx.deps.repository.savePreferences(next);
      patch(ctx, { preferences: next, boardOrientation: computeBoardOrientation(ctx.snapshot.activeGame, ctx.snapshot.activePosition, next) });
    }),
    confirmResetScore: (scope) => enqueue(ctx, () => runResetScore(ctx, scope)),
    confirmClearData: () => enqueue(ctx, () => runClearData(ctx)),
    retryRecovery: () => enqueue(ctx, async () => {
      await reloadFromRepo(ctx);
      await ensureOwnership(ctx);
      if (ctx.snapshot.route.name === 'play') scheduleComputerMoveIfDue(ctx);
    }),
  };
}

export function createGameController(deps: ControllerDeps): GameController {
  const ctx: InternalCtx = {
    deps, ownerToken: generateId(), expected: null, snapshot: createInitialSnapshot(),
    listeners: new Set(), searchAbort: null, searchTicket: null, searchCounter: 0,
    generation: 0, queue: Promise.resolve(), volatileFinished: new Map(), disposed: false,
  };
  const detach = attachBrowserListeners(ctx);
  return {
    subscribe: (listener) => { ctx.listeners.add(listener); return () => ctx.listeners.delete(listener); },
    getSnapshot: () => ctx.snapshot,
    init: () => enqueue(ctx, async () => {
      await reloadFromRepo(ctx);
      await handleRouteSync(ctx, typeof window !== 'undefined' ? parseHashRoute(window.location.hash) : { name: 'home' });
    }),
    dispose: () => {
      ctx.disposed = true; cancelSearch(ctx); ctx.deps.engine.dispose(); ctx.deps.tabs.dispose();
      ctx.deps.repository?.close(); detach(); ctx.listeners.clear();
    },
    ...createCoreMethods(ctx),
    ...createPlayMethods(ctx),
    ...createMetaMethods(ctx),
  };
}
