import type { Move, MoveLogEntry, PositionState } from '../types';
import { createRulesAdapter, type RulesAdapter } from './chessJs';
import { classifyOutcome } from './outcome';

function buildSnapshot(
  adapter: RulesAdapter,
  moveLog: readonly MoveLogEntry[],
  repetitionCounts: Readonly<Record<string, number>>,
): PositionState {
  const turn = adapter.turn();
  const board = adapter.board();
  const legalMoves = adapter.legalMoves();
  const inCheck = adapter.inCheck();
  const halfMoveClock = adapter.halfMoveClock();
  const repetitionKey = adapter.repetitionKey();
  const outcome = classifyOutcome({
    turn, legalMoveCount: legalMoves.length, inCheck, board,
    adapterInsufficient: adapter.isInsufficientMaterial(),
    repetitionCount: repetitionCounts[repetitionKey] ?? 0, halfMoveClock,
  });
  return {
    fen: adapter.fen(), turn, inCheck, kingSquare: adapter.kingSquare(turn),
    board, legalMoves, sanHistory: moveLog.map((e) => e.san), moveLog,
    halfMoveClock, repetitionKey, repetitionCounts, outcome,
  };
}

export function replayMoves(initialFen: string, moves: readonly Move[]): PositionState {
  const adapter = createRulesAdapter(initialFen);
  const counts: Record<string, number> = {};
  counts[adapter.repetitionKey()] = 1;
  const moveLog: MoveLogEntry[] = [];

  for (const move of moves) {
    const current = buildSnapshot(adapter, moveLog, counts);
    if (current.outcome !== null) {
      throw new Error(`Cannot apply move after terminal outcome: ${current.outcome.reason}`);
    }
    moveLog.push(adapter.applyMove(move));
    const nextKey = adapter.repetitionKey();
    counts[nextKey] = (counts[nextKey] ?? 0) + 1;
  }

  return buildSnapshot(adapter, moveLog, counts);
}

export function replayAtCursor(
  initialFen: string,
  moves: readonly Move[],
  cursor: number,
): PositionState {
  const clamped = Math.max(0, Math.min(cursor, moves.length));
  return replayMoves(initialFen, moves.slice(0, clamped));
}
