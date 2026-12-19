import { describe, expect, it } from 'vitest';
import { createRulesAdapter } from '../../../src/domain/rules/chessJs';
import { classifyResignation } from '../../../src/domain/rules/outcome';
import { replayAtCursor, replayMoves } from '../../../src/domain/rules/replay';
import { STANDARD_INITIAL_FEN } from '../../../src/domain/types';
import {
  EN_PASSANT_MOVES,
  FOOLS_MATE_MOVES,
  PRD_FENS,
  THREEFOLD_MOVES,
} from '../../fixtures/prdPositions';

function perft(fen: string, depth: number): number {
  const adapter = createRulesAdapter(fen);
  const moves = adapter.legalMoves();
  if (depth === 1) {
    return moves.length;
  }
  let nodes = 0;
  for (const m of moves) {
    const next = createRulesAdapter(fen);
    next.applyMove({ from: m.from, to: m.to, ...(m.promotion ? { promotion: m.promotion } : {}) });
    nodes += perft(next.fen(), depth - 1);
  }
  return nodes;
}

describe('Chess domain rules (PRD T01-T11 & Perft)', () => {
  it('matches standard initial perft leaf counts at depths 1, 2, and 3', () => {
    expect(perft(STANDARD_INITIAL_FEN, 1)).toBe(20);
    expect(perft(STANDARD_INITIAL_FEN, 2)).toBe(400);
    expect(perft(STANDARD_INITIAL_FEN, 3)).toBe(8902);
  });

  it('T03: classifies Fool’s mate as checkmate with Black winning', () => {
    const state = replayMoves(STANDARD_INITIAL_FEN, FOOLS_MATE_MOVES);
    expect(state.outcome).toEqual({ reason: 'mate', winner: 'b' });
    expect(state.sanHistory).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
    expect(state.moveLog[0]).toEqual({
      san: 'f3', piece: 'p', colour: 'w', from: 'f2', to: 'f3',
      isCapture: false, castle: null, isCheck: false, isMate: false,
    });
    expect(state.moveLog[3]).toEqual({
      san: 'Qh4#', piece: 'q', colour: 'b', from: 'd8', to: 'h4',
      isCapture: false, castle: null, isCheck: true, isMate: true,
    });
    expect(state.inCheck).toBe(true);
  });

  it('T04: classifies safe immobile king as stalemate', () => {
    const state = replayMoves(PRD_FENS.T04_STALEMATE, []);
    expect(state.outcome).toEqual({ reason: 'stalemate', winner: null });
    expect(state.inCheck).toBe(false);
  });

  it('T05: handles castling, attacked transit, attacked rook, and lost rights', () => {
    const base = replayMoves(PRD_FENS.T05_CASTLING, []);
    const kingTargets = base.legalMoves.filter((m) => m.from === 'e1').map((m) => m.to);
    expect(kingTargets).toContain('g1');
    expect(kingTargets).toContain('c1');

    const kingside = replayMoves(PRD_FENS.T05_CASTLING, [{ from: 'e1', to: 'g1' }]);
    expect(kingside.board['g1']).toEqual({ type: 'k', colour: 'w' });
    expect(kingside.board['f1']).toEqual({ type: 'r', colour: 'w' });
    expect(kingside.sanHistory).toEqual(['O-O']);
    expect(kingside.moveLog[0]?.castle).toBe('kingside');

    const queenside = replayMoves(PRD_FENS.T05_CASTLING, [{ from: 'e1', to: 'c1' }]);
    expect(queenside.moveLog[0]?.castle).toBe('queenside');

    const attackedTransit = replayMoves(PRD_FENS.T05_CASTLING_F1_ATTACKED, []);
    expect(attackedTransit.legalMoves.some((m) => m.from === 'e1' && m.to === 'g1')).toBe(false);

    const attackedRook = replayMoves(PRD_FENS.T05_CASTLING_ROOK_ATTACKED, []);
    expect(attackedRook.legalMoves.some((m) => m.from === 'e1' && m.to === 'g1')).toBe(true);

    const movedAndReturned = replayMoves(PRD_FENS.T05_CASTLING, [
      { from: 'h1', to: 'h2' },
      { from: 'a8', to: 'a7' },
      { from: 'h2', to: 'h1' },
      { from: 'a7', to: 'a8' },
    ]);
    expect(movedAndReturned.legalMoves.some((m) => m.from === 'e1' && m.to === 'g1')).toBe(false);
    expect(movedAndReturned.legalMoves.some((m) => m.from === 'e1' && m.to === 'c1')).toBe(true);
  });

  it('T06: handles en passant capture and expiry after a different move', () => {
    const ep = replayMoves(STANDARD_INITIAL_FEN, EN_PASSANT_MOVES);
    expect(ep.board['d6']).toEqual({ type: 'p', colour: 'w' });
    expect(ep.board['d5']).toBeUndefined();

    const expired = replayMoves(STANDARD_INITIAL_FEN, [
      { from: 'e2', to: 'e4' },
      { from: 'a7', to: 'a6' },
      { from: 'e4', to: 'e5' },
      { from: 'd7', to: 'd5' },
      { from: 'a2', to: 'a3' },
      { from: 'a6', to: 'a5' },
    ]);
    expect(expired.legalMoves.some((m) => m.from === 'e5' && m.to === 'd6')).toBe(false);
  });

  it('T07: excludes pinned en passant from legal moves and repetition key', () => {
    const state = replayMoves(PRD_FENS.T07_PINNED_EP, []);
    expect(state.legalMoves.some((m) => m.from === 'e5' && m.to === 'd6')).toBe(false);
    expect(state.repetitionKey.endsWith(' -')).toBe(true);
  });

  it('T08: requires explicit promotion piece and allows all four promotions and capture promotion', () => {
    for (const promo of ['q', 'r', 'b', 'n'] as const) {
      const state = replayMoves(PRD_FENS.T08_PROMOTION, [{ from: 'a7', to: 'a8', promotion: promo }]);
      expect(state.board['a8']).toEqual({ type: promo, colour: 'w' });
    }
    expect(() => replayMoves(PRD_FENS.T08_PROMOTION, [{ from: 'a7', to: 'a8' }])).toThrow();

    const capturePromo = replayMoves(PRD_FENS.T08_PROMOTION_CAPTURE, [
      { from: 'a7', to: 'b8', promotion: 'q' },
    ]);
    expect(capturePromo.board['b8']).toEqual({ type: 'q', colour: 'w' });
  });

  it('T09: triggers automatic threefold repetition on ply 8 and resets on different branch', () => {
    const drawn = replayMoves(STANDARD_INITIAL_FEN, THREEFOLD_MOVES);
    expect(drawn.outcome).toEqual({ reason: 'threefold', winner: null });

    const undone = replayMoves(STANDARD_INITIAL_FEN, THREEFOLD_MOVES.slice(0, 7));
    expect(undone.outcome).toBeNull();
  });

  it('T10: triggers 50-move draw at 100 halfmoves and prioritises checkmate over 50-move draw', () => {
    const fifty = replayMoves(PRD_FENS.T10_FIFTY_MOVE, [{ from: 'a2', to: 'a3' }]);
    expect(fifty.outcome).toEqual({ reason: 'fifty', winner: null });

    const mateWins = replayMoves(PRD_FENS.T10_MATE_PRIORITY, [{ from: 'g6', to: 'g7' }]);
    expect(mateWins.outcome).toEqual({ reason: 'mate', winner: 'w' });
  });

  it('T11: classifies proven dead positions, spares two knights, and handles resignation against bare king', () => {
    expect(replayMoves(PRD_FENS.T11_BARE_KINGS, []).outcome).toEqual({ reason: 'dead', winner: null });
    expect(replayMoves(PRD_FENS.T11_KING_BISHOP, []).outcome).toEqual({ reason: 'dead', winner: null });
    expect(replayMoves(PRD_FENS.T11_KING_KNIGHT, []).outcome).toEqual({ reason: 'dead', winner: null });
    expect(replayMoves(PRD_FENS.T11_SAME_COLOUR_BISHOPS, []).outcome).toEqual({
      reason: 'dead',
      winner: null,
    });
    expect(replayMoves(PRD_FENS.T11_OPPOSITE_COLOUR_BISHOPS, []).outcome).toBeNull();
    expect(replayMoves(PRD_FENS.T11_TWO_KNIGHTS, []).outcome).toBeNull();

    const rookVsBareKing = replayMoves(PRD_FENS.T11_KING_ROOK_VS_KING, []);
    expect(classifyResignation(rookVsBareKing, 'w')).toEqual({
      reason: 'resignationNoMate',
      winner: null,
    });
    expect(classifyResignation(rookVsBareKing, 'b')).toEqual({
      reason: 'resignation',
      winner: 'w',
    });
  });

  it('supports replayAtCursor clamping and rejects moves after a terminal outcome', () => {
    const start = replayAtCursor(STANDARD_INITIAL_FEN, FOOLS_MATE_MOVES, -2);
    expect(start.sanHistory).toEqual([]);
    const mid = replayAtCursor(STANDARD_INITIAL_FEN, FOOLS_MATE_MOVES, 2);
    expect(mid.sanHistory).toEqual(['f3', 'e5']);
    const end = replayAtCursor(STANDARD_INITIAL_FEN, FOOLS_MATE_MOVES, 99);
    expect(end.outcome).toEqual({ reason: 'mate', winner: 'b' });

    expect(() =>
      replayMoves(STANDARD_INITIAL_FEN, [...FOOLS_MATE_MOVES, { from: 'a2', to: 'a3' }]),
    ).toThrow(/terminal outcome/);
  });

  it('exposes accurate adapter flags (kingSquare, isCapture, isCastle, isEnPassant, halfMoveClock)', () => {
    const start = createRulesAdapter(STANDARD_INITIAL_FEN);
    expect(start.kingSquare('w')).toBe('e1');
    expect(start.kingSquare('b')).toBe('e8');
    expect(start.halfMoveClock()).toBe(0);
    expect(start.inCheck()).toBe(false);
    expect(start.legalMoves().every((m) => !m.isCapture && !m.isCastle && !m.isEnPassant)).toBe(true);
    expect(() => start.applyMove({ from: 'e2', to: 'e5' })).toThrow('Illegal move: e2e5');

    const epPos = replayMoves(STANDARD_INITIAL_FEN, EN_PASSANT_MOVES.slice(0, 4));
    const epMove = epPos.legalMoves.find((m) => m.from === 'e5' && m.to === 'd6');
    expect(epMove?.isEnPassant).toBe(true);
    expect(epMove?.isCapture).toBe(true);

    const castlePos = replayMoves(PRD_FENS.T05_CASTLING, []);
    const ks = castlePos.legalMoves.find((m) => m.from === 'e1' && m.to === 'g1');
    const qs = castlePos.legalMoves.find((m) => m.from === 'e1' && m.to === 'c1');
    expect(ks?.isCastle).toBe(true);
    expect(qs?.isCastle).toBe(true);

    const ninetyNine = replayMoves(PRD_FENS.T10_FIFTY_MOVE, []);
    expect(ninetyNine.halfMoveClock).toBe(99);
    expect(ninetyNine.outcome).toBeNull();
  });
});
