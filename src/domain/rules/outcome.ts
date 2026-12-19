import type { Colour, Outcome, Piece, PositionState, Square } from '../types';

export function oppositeColour(colour: Colour): Colour {
  return colour === 'w' ? 'b' : 'w';
}

function isLightSquare(square: Square): boolean {
  const fileIdx = square.charCodeAt(0) - 97;
  const rankIdx = Number(square[1]) - 1;
  return (fileIdx + rankIdx) % 2 === 1;
}

function collectNonKingPieces(
  board: Readonly<Partial<Record<Square, Piece>>>,
): readonly { square: Square; piece: Piece }[] {
  const items: { square: Square; piece: Piece }[] = [];
  for (const [sq, piece] of Object.entries(board)) {
    if (piece && piece.type !== 'k') {
      items.push({ square: sq as Square, piece });
    }
  }
  return items;
}

export function isProvenDeadPosition(
  board: Readonly<Partial<Record<Square, Piece>>>,
  adapterInsufficient: boolean,
): boolean {
  const minors = collectNonKingPieces(board);
  if (minors.length === 0) {
    return true;
  }
  if (minors.length === 1) {
    const first = minors[0];
    return first !== undefined && (first.piece.type === 'b' || first.piece.type === 'n');
  }
  const allBishops = minors.every((item) => item.piece.type === 'b');
  if (allBishops) {
    const first = minors[0];
    if (!first) {
      return false;
    }
    const firstLight = isLightSquare(first.square);
    return minors.every((item) => isLightSquare(item.square) === firstLight);
  }
  return adapterInsufficient && !minors.every((item) => item.piece.type === 'n');
}

export function classifyOutcome(params: {
  turn: Colour;
  legalMoveCount: number;
  inCheck: boolean;
  board: Readonly<Partial<Record<Square, Piece>>>;
  adapterInsufficient: boolean;
  repetitionCount: number;
  halfMoveClock: number;
}): Outcome | null {
  if (params.legalMoveCount === 0) {
    return params.inCheck
      ? { reason: 'mate', winner: oppositeColour(params.turn) }
      : { reason: 'stalemate', winner: null };
  }
  if (isProvenDeadPosition(params.board, params.adapterInsufficient)) {
    return { reason: 'dead', winner: null };
  }
  if (params.repetitionCount >= 3) {
    return { reason: 'threefold', winner: null };
  }
  if (params.halfMoveClock >= 100) {
    return { reason: 'fifty', winner: null };
  }
  return null;
}

function hasOnlyKingForSide(
  board: Readonly<Partial<Record<Square, Piece>>>,
  colour: Colour,
): boolean {
  for (const piece of Object.values(board)) {
    if (piece && piece.colour === colour && piece.type !== 'k') {
      return false;
    }
  }
  return true;
}

export function classifyResignation(position: PositionState, resigningColour: Colour): Outcome {
  const opponent = oppositeColour(resigningColour);
  if (
    hasOnlyKingForSide(position.board, opponent) ||
    isProvenDeadPosition(position.board, false)
  ) {
    return { reason: 'resignationNoMate', winner: null };
  }
  return { reason: 'resignation', winner: opponent };
}
