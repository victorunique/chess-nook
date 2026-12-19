import type { Move } from '../../src/domain/types';

export const PRD_FENS = Object.freeze({
  T04_STALEMATE: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1',
  T05_CASTLING: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
  T05_CASTLING_F1_ATTACKED: 'r3k2r/8/8/8/8/5r2/8/R3K2R w KQkq - 0 1',
  T05_CASTLING_ROOK_ATTACKED: 'r3k2r/8/8/8/8/7r/8/R3K2R w KQkq - 0 1',
  T07_PINNED_EP: 'k3r3/8/8/3pP3/8/8/8/4K3 w - d6 0 3',
  T08_PROMOTION: '7k/P7/8/8/8/8/8/7K w - - 0 1',
  T08_PROMOTION_CAPTURE: '1n5k/P7/8/8/8/8/8/7K w - - 0 1',
  T10_FIFTY_MOVE: '7k/8/8/8/8/8/R7/K7 w - - 99 51',
  T10_MATE_PRIORITY: '7k/8/5KQ1/8/8/8/8/8 w - - 99 51',
  T11_BARE_KINGS: '7k/8/8/8/8/8/8/7K w - - 0 1',
  T11_KING_BISHOP: '7k/8/8/8/8/8/2B5/7K w - - 0 1',
  T11_KING_KNIGHT: '7k/8/8/8/8/8/2N5/7K w - - 0 1',
  T11_SAME_COLOUR_BISHOPS: '7k/5b2/8/8/8/8/2B5/7K w - - 0 1',
  T11_OPPOSITE_COLOUR_BISHOPS: '7k/6b1/8/8/8/8/2B5/7K w - - 0 1',
  T11_TWO_KNIGHTS: '7k/8/8/8/8/8/1NN5/7K w - - 0 1',
  T11_KING_ROOK_VS_KING: '7k/8/8/8/8/8/R7/7K w - - 0 1',
});

export const FOOLS_MATE_MOVES: readonly Move[] = [
  { from: 'f2', to: 'f3' },
  { from: 'e7', to: 'e5' },
  { from: 'g2', to: 'g4' },
  { from: 'd8', to: 'h4' },
];

export const EN_PASSANT_MOVES: readonly Move[] = [
  { from: 'e2', to: 'e4' },
  { from: 'a7', to: 'a6' },
  { from: 'e4', to: 'e5' },
  { from: 'd7', to: 'd5' },
  { from: 'e5', to: 'd6' },
];

export const THREEFOLD_MOVES: readonly Move[] = [
  { from: 'g1', to: 'f3' },
  { from: 'g8', to: 'f6' },
  { from: 'f3', to: 'g1' },
  { from: 'f6', to: 'g8' },
  { from: 'g1', to: 'f3' },
  { from: 'g8', to: 'f6' },
  { from: 'f3', to: 'g1' },
  { from: 'f6', to: 'g8' },
];
