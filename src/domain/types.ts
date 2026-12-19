export type Colour = 'w' | 'b';
export type Level = 'easy' | 'medium' | 'hard';
export type Seat = 'human' | 'computer' | 'p1' | 'p2';
export type Scope = 'local' | `cpu:${Level}`;

export type FileChar = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h';
export type RankChar = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8';
export type Square = `${FileChar}${RankChar}`;
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Promotion = 'q' | 'r' | 'b' | 'n';

export type Piece = Readonly<{
  type: PieceType;
  colour: Colour;
}>;

export type Move = Readonly<{
  from: Square;
  to: Square;
  promotion?: Promotion;
}>;

export type LegalMove = Readonly<{
  from: Square;
  to: Square;
  promotion?: Promotion;
  san: string;
  isCapture: boolean;
  isEnPassant: boolean;
  isCastle: boolean;
}>;

export type Setup =
  | Readonly<{ kind: 'local'; white: 'p1' | 'p2' }>
  | Readonly<{ kind: 'cpu'; white: 'human' | 'computer'; level: Level }>;

export type OutcomeReason =
  | 'mate'
  | 'resignation'
  | 'stalemate'
  | 'dead'
  | 'threefold'
  | 'fifty'
  | 'agreement'
  | 'resignationNoMate';

export type Outcome =
  | Readonly<{ reason: 'mate' | 'resignation'; winner: Colour }>
  | Readonly<{
      reason: 'stalemate' | 'dead' | 'threefold' | 'fifty' | 'agreement' | 'resignationNoMate';
      winner: null;
    }>;

export type Game = Readonly<{
  schema: 1;
  rulesVersion: 1;
  id: string;
  rev: number;
  setup: Setup;
  groupId: string;
  initialFen: string;
  moves: readonly Move[];
  usedHint: boolean;
  usedUndo: boolean;
  startedAt: number;
  updatedAt: number;
}>;

export type Finished = Game &
  Readonly<{
    outcome: Outcome;
    scope: Scope;
    finishedAt: number;
  }>;

export type SeatScore = Readonly<{
  halfPoints: number;
  wins: number;
  draws: number;
  losses: number;
}>;

export type ScoreRow = Readonly<{
  scope: Scope;
  groupId: string;
  seats: Readonly<Record<string, SeatScore>>;
}>;

export type Preferences = Readonly<{
  schema: 1;
  soundEnabled: boolean;
  localAutoFlip: boolean;
  localOrientation: Colour;
}>;

export type Expected = Readonly<{
  epoch: string;
  gameId: string | null;
  rev: number | null;
  ownerToken: string;
  dataVersion: number;
}>;

export type MoveLogEntry = Readonly<{
  san: string;
  piece: PieceType;
  colour: Colour;
  from: Square;
  to: Square;
  isCapture: boolean;
  castle: 'kingside' | 'queenside' | null;
  promotion?: Promotion;
  isCheck: boolean;
  isMate: boolean;
}>;

export type PositionState = Readonly<{
  fen: string;
  turn: Colour;
  inCheck: boolean;
  kingSquare: Square | null;
  board: Readonly<Partial<Record<Square, Piece>>>;
  legalMoves: readonly LegalMove[];
  sanHistory: readonly string[];
  moveLog: readonly MoveLogEntry[];
  halfMoveClock: number;
  repetitionKey: string;
  repetitionCounts: Readonly<Record<string, number>>;
  outcome: Outcome | null;
}>;

export const STANDARD_INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
