import { openDB, type DBSchema, type IDBPDatabase, type StoreNames } from 'idb';
import type { Finished, Game, Preferences, Scope, ScoreRow } from '../../domain/types';

export const DB_NAME = 'chess-nook';
export const DB_VERSION = 1;
export const WRITER_VERSION = 1;
export const LIFETIME_GROUP_ID = 'all';

export type ControlRecord = Readonly<{
  key: 'state';
  epoch: string;
  dataVersion: number;
  ownerToken: string;
  leaseUntil: number;
  minWriterVersion: number;
  lastCommitId: string;
}>;

export type ActiveRecord = Readonly<{
  key: 'current';
  game: Game;
}>;

export type GroupRecord = Readonly<{
  scope: Scope;
  groupId: string;
}>;

export type PreferencesRecord = Readonly<{
  key: 'ui';
  prefs: Preferences;
}>;

export type QuarantineRecord = Readonly<{
  id: string;
  reason: string;
  recordedAt: number;
  raw: unknown;
}>;

export type StoredScoreRow = ScoreRow & Readonly<{ id: string }>;

export interface ChessNookDB extends DBSchema {
  control: {
    key: 'state';
    value: ControlRecord;
  };
  active: {
    key: 'current';
    value: ActiveRecord;
  };
  games: {
    key: string;
    value: Finished;
    indexes: {
      'by-finishedAt': [number, string];
      'by-scope-finishedAt': [Scope, number, string];
      'by-kind-finishedAt': ['local' | 'cpu', number, string];
      'by-groupId': [string, string];
    };
  };
  groups: {
    key: Scope;
    value: GroupRecord;
  };
  scores: {
    key: string;
    value: StoredScoreRow;
  };
  preferences: {
    key: 'ui';
    value: PreferencesRecord;
  };
  quarantine: {
    key: string;
    value: QuarantineRecord;
  };
}

export const DEFAULT_PREFERENCES: Preferences = Object.freeze({
  schema: 1,
  soundEnabled: false,
  localAutoFlip: false,
  localOrientation: 'w',
});

export function scoreKey(scope: Scope, groupId: string): string {
  return `${scope}::${groupId}`;
}

function createStores(db: IDBPDatabase<ChessNookDB>): void {
  const simpleStores: readonly (readonly [StoreNames<ChessNookDB>, string])[] = [
    ['control', 'key'],
    ['active', 'key'],
    ['groups', 'scope'],
    ['scores', 'id'],
    ['preferences', 'key'],
    ['quarantine', 'id'],
  ];
  for (const [name, keyPath] of simpleStores) {
    if (!db.objectStoreNames.contains(name)) {
      db.createObjectStore(name, { keyPath });
    }
  }
  if (!db.objectStoreNames.contains('games')) {
    const games = db.createObjectStore('games', { keyPath: 'id' });
    games.createIndex('by-finishedAt', ['finishedAt', 'id']);
    games.createIndex('by-scope-finishedAt', ['scope', 'finishedAt', 'id']);
    games.createIndex('by-kind-finishedAt', ['setup.kind', 'finishedAt', 'id']);
    games.createIndex('by-groupId', ['groupId', 'id']);
  }
}

export function openChessDb(
  dbName = DB_NAME,
  onVersionChange?: () => void,
): Promise<IDBPDatabase<ChessNookDB>> {
  return openDB<ChessNookDB>(dbName, DB_VERSION, {
    upgrade: createStores,
    blocking() {
      onVersionChange?.();
    },
  });
}
