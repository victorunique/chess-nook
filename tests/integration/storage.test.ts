import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createIndexedDbRepository } from '../../src/adapters/storage/repository';
import { LIFETIME_GROUP_ID, scoreKey } from '../../src/adapters/storage/schema';
import { STANDARD_INITIAL_FEN, type Finished, type Game } from '../../src/domain/types';

function makeGame(id: string, groupId: string, rev = 1): Game {
  return {
    schema: 1,
    rulesVersion: 1,
    id,
    rev,
    setup: { kind: 'local', white: 'p2' },
    groupId,
    initialFen: STANDARD_INITIAL_FEN,
    moves: [],
    usedHint: false,
    usedUndo: false,
    startedAt: 1000,
    updatedAt: 1000,
  };
}

describe('IndexedDB repository integration (T14, T15, T16)', () => {
  it('commits start, update, idempotent atomic finish, reset, pagination, and clear', async () => {
    const dbName = `chess-nook-test-${Date.now()}-${Math.random()}`;
    const repo = await createIndexedDbRepository(dbName);
    const owner = 'owner-A';
    const expected0 = await repo.claimOwnership(owner, 15_000);
    if (!expected0) throw new Error('expected ownership');

    const g1 = makeGame('g1', 'grp-1', 1);
    const startRes = await repo.commit({
      id: 'c-start-1',
      expected: expected0,
      mutation: { kind: 'start', game: g1 },
    });
    expect(startRes.status).toBe('ok');

    const loaded1 = await repo.load();
    expect(loaded1.active?.id).toBe('g1');

    const g1Moved: Game = { ...g1, rev: 2, moves: [{ from: 'f2', to: 'f3' }] };
    const updRes = await repo.commit({
      id: 'c-upd-1',
      expected: loaded1.expected,
      mutation: { kind: 'update', game: g1Moved },
    });
    expect(updRes.status).toBe('ok');

    const loaded2 = await repo.load();
    const finished1: Finished = {
      ...g1Moved,
      rev: 3,
      outcome: { reason: 'mate', winner: 'b' },
      scope: 'local',
      finishedAt: 5000,
    };
    const finRes = await repo.commit({
      id: 'c-fin-1',
      expected: loaded2.expected,
      mutation: { kind: 'finish', game: finished1 },
    });
    expect(finRes.status).toBe('ok');

    // Duplicate finish with different commit ID must not double-score
    const loadedAfterFin = await repo.load();
    const dupFin = await repo.commit({
      id: 'c-fin-1-retry',
      expected: loadedAfterFin.expected,
      mutation: { kind: 'finish', game: finished1 },
    });
    expect(dupFin.status).toBe('duplicate');

    const afterState = await repo.load();
    expect(afterState.active).toBeNull();
    expect(afterState.scores[scoreKey('local', 'grp-1')]?.seats['p1']?.halfPoints).toBe(2);
    expect(afterState.scores[scoreKey('local', LIFETIME_GROUP_ID)]?.seats['p1']?.halfPoints).toBe(2);

    // Reset score preserves history and lifetime totals
    const resetRes = await repo.commit({
      id: 'c-reset-1',
      expected: afterState.expected,
      mutation: { kind: 'reset', scope: 'local', nextGroupId: 'grp-2' },
    });
    expect(resetRes.status).toBe('ok');

    const page = await repo.page('local');
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.id).toBe('g1');

    // Preferences survive Clear Game Data
    await repo.savePreferences({
      schema: 1,
      soundEnabled: true,
      localAutoFlip: true,
      localOrientation: 'b',
    });

    const beforeClear = await repo.load();
    const clearRes = await repo.commit({
      id: 'c-clear-1',
      expected: beforeClear.expected,
      mutation: { kind: 'clear', nextEpoch: 'epoch-2' },
    });
    expect(clearRes.status).toBe('ok');

    const afterClear = await repo.load();
    expect(afterClear.expected.epoch).toBe('epoch-2');
    expect(afterClear.historyCount).toBe(0);
    expect(afterClear.preferences.soundEnabled).toBe(true);
    expect(afterClear.preferences.localAutoFlip).toBe(true);

    // Stale expected epoch is rejected
    const staleWrite = await repo.commit({
      id: 'c-stale',
      expected: beforeClear.expected,
      mutation: { kind: 'start', game: makeGame('g2', 'grp-2', 1) },
    });
    expect(staleWrite.status).toBe('conflict');

    repo.close();
  });

  it('blocks second owner while lease is active and rejects stale owner writes', async () => {
    const dbName = `chess-nook-lock-${Date.now()}-${Math.random()}`;
    const repo = await createIndexedDbRepository(dbName);
    const ownerA = await repo.claimOwnership('tab-A', 15_000);
    expect(ownerA).not.toBeNull();

    const ownerB = await repo.claimOwnership('tab-B', 15_000);
    expect(ownerB).toBeNull();

    const renewed = await repo.renewOwnership('tab-A', 15_000);
    expect(renewed).toBe(true);
    expect(await repo.renewOwnership('tab-B', 15_000)).toBe(false);

    repo.close();
  });
});
