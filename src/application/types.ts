import type { HistoryFilter } from '../adapters/storage/repository';
import type {
  Colour,
  Finished,
  Game,
  Level,
  Move,
  PositionState,
  Preferences,
  Scope,
  ScoreRow,
  Seat,
  Setup,
  Square,
} from '../domain/types';

export type Route =
  | Readonly<{ name: 'home' }>
  | Readonly<{ name: 'setupCpu' }>
  | Readonly<{ name: 'setupLocal' }>
  | Readonly<{ name: 'play' }>
  | Readonly<{ name: 'result'; id: string }>
  | Readonly<{ name: 'history' }>
  | Readonly<{ name: 'replay'; id: string }>
  | Readonly<{ name: 'settings' }>;

export type ActiveModal =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'help' }>
  | Readonly<{ kind: 'more' }>
  | Readonly<{ kind: 'moves' }>
  | Readonly<{ kind: 'promotion'; from: Square; to: Square; colour: Colour }>
  | Readonly<{ kind: 'replace'; pendingSetup: Setup }>
  | Readonly<{ kind: 'localUndo'; requester: Seat; approver: Seat; rev: number }>
  | Readonly<{ kind: 'offerDraw'; requester: Seat; approver: Seat; rev: number }>
  | Readonly<{ kind: 'resign'; seat: Seat; colour: Colour }>
  | Readonly<{ kind: 'resetScore'; scope: Scope }>
  | Readonly<{ kind: 'clearData' }>;

export type PersistenceStatus =
  | 'opening'
  | 'clean'
  | 'writing'
  | 'volatile'
  | 'conflict'
  | 'incompatible';

export type SearchStatus = 'absent' | 'loading' | 'ready' | 'move' | 'hint' | 'failed';

export type HintAnnotation = Readonly<{
  move: Move;
  sentence: string;
}>;

export type HistoryViewState = Readonly<{
  filter: HistoryFilter;
  items: readonly Finished[];
  hasMore: boolean;
  nextCursor: readonly [number, string] | null;
  loading: boolean;
}>;

export type ReplayViewState = Readonly<{
  game: Finished | null;
  cursor: number;
  position: PositionState | null;
  orientation: Colour;
}>;

export type ViewSnapshot = Readonly<{
  route: Route;
  persistence: PersistenceStatus;
  search: SearchStatus;
  ownership: 'reader' | 'owner' | 'isolated';
  activeGame: Game | null;
  activePosition: PositionState | null;
  resultGame: Finished | null;
  resultModalOpen: boolean;
  resultUnsaved: boolean;
  selectedSquare: Square | null;
  hint: HintAnnotation | null;
  statusMessage: string | null;
  announcement: string;
  boardOrientation: Colour;
  modal: ActiveModal;
  groups: Readonly<Partial<Record<Scope, string>>>;
  scores: Readonly<Record<string, ScoreRow>>;
  preferences: Preferences;
  historyCount: number;
  quarantineCount: number;
  history: HistoryViewState;
  replay: ReplayViewState;
  cpuDraft: Readonly<{ level: Level; colour: 'w' | 'b' | 'random' }>;
  localDraft: Readonly<{ p1Colour: 'w' | 'b'; autoFlip: boolean }>;
  bannerError: string | null;
}>;
