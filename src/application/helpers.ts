import { DEFAULT_PREFERENCES, scoreKey } from '../adapters/storage/schema';
import { replayMoves } from '../domain/rules/replay';
import { deriveScope, seatForColour } from '../domain/scoring';
import {
  STANDARD_INITIAL_FEN,
  type Colour,
  type Game,
  type Level,
  type PositionState,
  type Preferences,
  type ScoreRow,
  type Setup,
} from '../domain/types';
import { colourName, PIECE_NAMES } from '../content/en-GB/strings';
import type { ViewSnapshot } from './types';

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function resolveCpuSetup(
  level: Level,
  colour: 'w' | 'b' | 'random',
  randomBit: () => number,
): Setup {
  const chosen: 'w' | 'b' = colour === 'random' ? (randomBit() < 0.5 ? 'w' : 'b') : colour;
  return { kind: 'cpu', white: chosen === 'w' ? 'human' : 'computer', level };
}

export function invertSetupColours(setup: Setup): Setup {
  if (setup.kind === 'local') {
    return { kind: 'local', white: setup.white === 'p1' ? 'p2' : 'p1' };
  }
  return {
    kind: 'cpu',
    white: setup.white === 'human' ? 'computer' : 'human',
    level: setup.level,
  };
}

export function computeBoardOrientation(
  game: Game | null,
  pos: PositionState | null,
  prefs: Preferences,
): Colour {
  if (!game) return 'w';
  if (game.setup.kind === 'cpu') {
    return game.setup.white === 'human' ? 'w' : 'b';
  }
  if (prefs.localAutoFlip && pos) {
    return pos.turn;
  }
  return prefs.localOrientation;
}

export function isComputerTurn(game: Game | null, pos: PositionState | null): boolean {
  if (!game || !pos || pos.outcome !== null || game.setup.kind !== 'cpu') {
    return false;
  }
  return seatForColour(game.setup, pos.turn) === 'computer';
}

export function createNewGame(setup: Setup, groupId: string, now: number): Game {
  return {
    schema: 1,
    rulesVersion: 1,
    id: generateId(),
    rev: 1,
    setup,
    groupId,
    initialFen: STANDARD_INITIAL_FEN,
    moves: [],
    usedHint: false,
    usedUndo: false,
    startedAt: now,
    updatedAt: now,
  };
}

export function createInitialSnapshot(): ViewSnapshot {
  return {
    route: { name: 'home' },
    persistence: 'opening',
    search: 'absent',
    ownership: 'reader',
    activeGame: null,
    activePosition: null,
    resultGame: null,
    resultModalOpen: false,
    resultUnsaved: false,
    selectedSquare: null,
    hint: null,
    statusMessage: null,
    announcement: '',
    boardOrientation: 'w',
    modal: { kind: 'none' },
    groups: {},
    scores: {},
    preferences: DEFAULT_PREFERENCES,
    historyCount: 0,
    quarantineCount: 0,
    history: { filter: 'all', items: [], hasMore: false, nextCursor: null, loading: false },
    replay: { game: null, cursor: 0, position: null, orientation: 'w' },
    cpuDraft: { level: 'easy', colour: 'w' },
    localDraft: { p1Colour: 'w', autoFlip: false },
    bannerError: null,
  };
}

export function computeSafePosition(game: Game | null): PositionState | null {
  if (!game) return null;
  try {
    return replayMoves(game.initialFen, game.moves);
  } catch {
    return null;
  }
}

export function currentGroupScore(
  snapshot: ViewSnapshot,
  setup: Setup,
  groupId: string,
): ScoreRow | undefined {
  const scope = deriveScope(setup);
  return snapshot.scores[scoreKey(scope, groupId)];
}

export function formatMoveAnnouncement(
  prevPos: PositionState,
  nextPos: PositionState,
  from: keyof PositionState['board'],
  to: keyof PositionState['board'],
): string {
  const movedPiece = prevPos.board[from];
  const pieceText = movedPiece ? `${colourName(movedPiece.colour)} ${PIECE_NAMES[movedPiece.type]}` : 'Piece';
  const nextTurnText = nextPos.outcome ? 'Game over.' : `${colourName(nextPos.turn)} to move.`;
  return `${pieceText} from ${String(from)} to ${String(to)}. ${nextTurnText}`;
}
