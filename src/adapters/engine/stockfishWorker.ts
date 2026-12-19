import { replayMoves } from '../../domain/rules/replay';
import {
  STANDARD_INITIAL_FEN,
  type Colour,
  type Game,
  type Level,
  type Move,
} from '../../domain/types';
import { ENGINE_MANIFEST } from './engineManifest.generated';
import { ENGINE_PROFILES, selectEngineMove, type EngineProfile } from './profiles';
import { formatPositionCommand, parseUciLine, type UciInfoLine } from './uciParser';

export type SearchTicket = Readonly<{
  id: number;
  generation: number;
  epoch: string;
  ownerToken: string;
  gameId: string;
  rev: number;
  turn: Colour;
  kind: 'move' | 'hint';
}>;

export type SearchReply = Readonly<{ ticket: SearchTicket; move: Move }>;

export interface EnginePort {
  prepare(signal: AbortSignal): Promise<void>;
  search(game: Game, ticket: SearchTicket, signal: AbortSignal): Promise<SearchReply>;
  dispose(): void;
}

const INIT_TIMEOUT_MS = 8_000;
const SEARCH_TIMEOUT_MS = 5_000;

interface WorkerSession {
  worker: Worker;
  maxMultiPv: number;
  busy: boolean;
}

function createAbortError(): Error {
  return new DOMException('Engine request aborted', 'AbortError');
}

function awaitWorkerMessage(
  worker: Worker,
  timeoutMs: number,
  signal: AbortSignal,
  onLine: (line: string) => boolean,
): Promise<void> {
  if (signal.aborted) return Promise.reject(createAbortError());
  return new Promise<void>((resolve, reject) => {
    const finish = (err?: Error): void => {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      if (err) reject(err);
      else resolve();
    };
    const timer = window.setTimeout(() => finish(new Error('Engine timed out')), timeoutMs);
    const onAbort = (): void => finish(createAbortError());
    const onError = (): void => finish(new Error('Engine worker error'));
    const onMessage = (ev: MessageEvent): void => {
      if (onLine(typeof ev.data === 'string' ? ev.data : '')) finish();
    };
    signal.addEventListener('abort', onAbort, { once: true });
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError, { once: true });
  });
}

async function initSession(workerUrl: string, signal: AbortSignal): Promise<WorkerSession> {
  const worker = new Worker(workerUrl);
  let maxMultiPv = 1;
  try {
    const uciReady = awaitWorkerMessage(worker, INIT_TIMEOUT_MS, signal, (line) => {
      const ev = parseUciLine(line);
      if (ev?.kind === 'multipvOption') maxMultiPv = ev.max;
      return ev?.kind === 'uciok';
    });
    worker.postMessage('uci');
    await uciReady;
    const ready = awaitWorkerMessage(worker, INIT_TIMEOUT_MS, signal, (l) => parseUciLine(l)?.kind === 'readyok');
    worker.postMessage('ucinewgame');
    worker.postMessage('isready');
    await ready;
    return { worker, maxMultiPv, busy: false };
  } catch (err) {
    worker.terminate();
    throw err;
  }
}

async function setMultiPvAndSync(worker: Worker, targetMpv: number, signal: AbortSignal): Promise<void> {
  const ready = awaitWorkerMessage(worker, SEARCH_TIMEOUT_MS, signal, (l) => parseUciLine(l)?.kind === 'readyok');
  worker.postMessage(`setoption name MultiPV value ${targetMpv}`);
  worker.postMessage('isready');
  await ready;
}

async function collectEngineSearch(
  worker: Worker,
  game: Game,
  targetMpv: number,
  moveTimeMs: number,
  signal: AbortSignal,
): Promise<{ infoLines: readonly UciInfoLine[]; bestMove: Move | null }> {
  await setMultiPvAndSync(worker, targetMpv, signal);
  const infoLines: UciInfoLine[] = [];
  let bestMove: Move | null = null;
  const done = awaitWorkerMessage(worker, SEARCH_TIMEOUT_MS, signal, (line) => {
    const ev = parseUciLine(line);
    if (ev?.kind === 'info') infoLines.push(ev.info);
    if (ev?.kind === 'bestmove') {
      bestMove = ev.move;
      return true;
    }
    return false;
  });
  worker.postMessage(formatPositionCommand(game.initialFen, game.moves, game.initialFen === STANDARD_INITIAL_FEN));
  worker.postMessage(`go movetime ${moveTimeMs}`);
  await done;
  return { infoLines, bestMove };
}

function resolveProfile(game: Game, kind: 'move' | 'hint'): EngineProfile {
  const level: Level | 'hint' =
    kind === 'hint' ? 'hint' : game.setup.kind === 'cpu' ? game.setup.level : 'hard';
  return ENGINE_PROFILES[level];
}

async function runSearchOnSession(
  session: WorkerSession,
  game: Game,
  ticket: SearchTicket,
  signal: AbortSignal,
  randomUnit: () => number,
): Promise<SearchReply> {
  const pos = replayMoves(game.initialFen, game.moves);
  if (pos.legalMoves.length === 1) {
    const only = selectEngineMove({
      profile: ENGINE_PROFILES.hard, legalMoves: pos.legalMoves, infoLines: [], bestMove: null, randomUnit,
    });
    if (only) return { ticket, move: only };
  }
  const profile = resolveProfile(game, ticket.kind);
  const targetMpv = Math.max(1, Math.min(profile.multiPv, pos.legalMoves.length, session.maxMultiPv));
  const { infoLines, bestMove } = await collectEngineSearch(session.worker, game, targetMpv, profile.moveTimeMs, signal);
  const chosen = selectEngineMove({ profile, legalMoves: pos.legalMoves, infoLines, bestMove, randomUnit });
  if (!chosen) throw new Error('Engine returned an illegal or empty move');
  return { ticket, move: chosen };
}

async function executeSearch(
  holder: { session: WorkerSession | null },
  ensure: (signal: AbortSignal) => Promise<WorkerSession>,
  reset: () => void,
  game: Game,
  ticket: SearchTicket,
  signal: AbortSignal,
  randomUnit: () => number,
): Promise<SearchReply> {
  const session = await ensure(signal);
  session.busy = true;
  try {
    const reply = await runSearchOnSession(session, game, ticket, signal, randomUnit);
    if (holder.session === session) session.busy = false;
    return reply;
  } catch (err) {
    reset();
    throw err;
  }
}

export function createStockfishEngine(
  workerUrl = ENGINE_MANIFEST.workerUrl,
  randomUnit: () => number = () => Math.random(),
): EnginePort {
  const holder: { session: WorkerSession | null } = { session: null };
  const reset = (): void => {
    holder.session?.worker.terminate();
    holder.session = null;
  };
  const ensure = async (signal: AbortSignal): Promise<WorkerSession> => {
    if (holder.session && !holder.session.busy) return holder.session;
    reset();
    holder.session = await initSession(workerUrl, signal);
    return holder.session;
  };
  return {
    prepare: async (signal) => { await ensure(signal); },
    search: (game, ticket, signal) => executeSearch(holder, ensure, reset, game, ticket, signal, randomUnit),
    dispose: reset,
  };
}
