import { Chess, type Move as ChessJsMove } from 'chess.js';
import type {
  Colour,
  LegalMove,
  Move,
  Piece,
  PieceType,
  Promotion,
  Square,
} from '../types';

export interface RulesAdapter {
  fen(): string;
  turn(): Colour;
  inCheck(): boolean;
  isInsufficientMaterial(): boolean;
  kingSquare(colour: Colour): Square | null;
  board(): Readonly<Partial<Record<Square, Piece>>>;
  legalMoves(): readonly LegalMove[];
  halfMoveClock(): number;
  repetitionKey(): string;
  applyMove(move: Move): string;
}

function toLegalMove(raw: ChessJsMove): LegalMove {
  const base = {
    from: raw.from as Square,
    to: raw.to as Square,
    san: raw.san,
    isCapture: raw.isCapture() || raw.isEnPassant(),
    isEnPassant: raw.isEnPassant(),
    isCastle: raw.isKingsideCastle() || raw.isQueensideCastle(),
  };
  return raw.promotion ? { ...base, promotion: raw.promotion as Promotion } : base;
}

function buildBoardMap(chess: Chess): Readonly<Partial<Record<Square, Piece>>> {
  const result: Partial<Record<Square, Piece>> = {};
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell) {
        result[cell.square as Square] = {
          type: cell.type as PieceType,
          colour: cell.color as Colour,
        };
      }
    }
  }
  return result;
}

function computeRepetitionKey(chess: Chess, moves: readonly LegalMove[]): string {
  const parts = chess.fen().split(' ');
  const placement = parts[0] ?? '';
  const side = parts[1] ?? 'w';
  const castling = parts[2] ?? '-';
  const hasLegalEp = moves.some((m) => m.isEnPassant);
  const ep = hasLegalEp ? (parts[3] ?? '-') : '-';
  return `${placement} ${side} ${castling} ${ep}`;
}

function findMatchingLegalMove(moves: readonly LegalMove[], move: Move): LegalMove | null {
  for (const candidate of moves) {
    if (
      candidate.from === move.from &&
      candidate.to === move.to &&
      candidate.promotion === move.promotion
    ) {
      return candidate;
    }
  }
  return null;
}

function findKingSquare(
  boardMap: Readonly<Partial<Record<Square, Piece>>>,
  colour: Colour,
): Square | null {
  for (const [sq, piece] of Object.entries(boardMap)) {
    if (piece && piece.type === 'k' && piece.colour === colour) {
      return sq as Square;
    }
  }
  return null;
}

export function createRulesAdapter(initialFen: string): RulesAdapter {
  const chess = new Chess(initialFen);

  const getLegalMoves = (): readonly LegalMove[] =>
    chess.moves({ verbose: true }).map(toLegalMove);

  return {
    fen: (): string => chess.fen(),
    turn: (): Colour => chess.turn() as Colour,
    inCheck: (): boolean => chess.inCheck(),
    isInsufficientMaterial: (): boolean => chess.isInsufficientMaterial(),
    kingSquare: (colour: Colour): Square | null => findKingSquare(buildBoardMap(chess), colour),
    board: (): Readonly<Partial<Record<Square, Piece>>> => buildBoardMap(chess),
    legalMoves: getLegalMoves,
    halfMoveClock: (): number => Number(chess.fen().split(' ')[4] ?? '0'),
    repetitionKey: (): string => computeRepetitionKey(chess, getLegalMoves()),
    applyMove(move: Move): string {
      const matched = findMatchingLegalMove(getLegalMoves(), move);
      if (!matched) {
        throw new Error(`Illegal move: ${move.from}${move.to}${move.promotion ?? ''}`);
      }
      const applied = chess.move({
        from: move.from,
        to: move.to,
        ...(move.promotion ? { promotion: move.promotion } : {}),
      });
      return applied.san;
    },
  };
}
