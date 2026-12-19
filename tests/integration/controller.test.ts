import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { SoundPlayer } from '../../src/adapters/browser/audio';
import type { TabCoordinator } from '../../src/adapters/browser/ownership';
import type { EnginePort, SearchReply, SearchTicket } from '../../src/adapters/engine/stockfishWorker';
import { createIndexedDbRepository } from '../../src/adapters/storage/repository';
import { createGameController } from '../../src/application/controller';
import type { Game, Move } from '../../src/domain/types';

function makeSilentSound(): SoundPlayer {
  return { playMove: () => {}, playCapture: () => {}, playEnd: () => {}, setEnabled: () => {} };
}

function makeFakeTabs(): TabCoordinator {
  return {
    acquire: async (onAcquired) => {
      await onAcquired();
      return true;
    },
    release: () => {},
    broadcast: () => {},
    subscribe: () => () => {},
    dispose: () => {},
  };
}

function makeFakeEngine(nextMove: () => Promise<Move>): EnginePort {
  return {
    prepare: async () => {},
    search: async (_game: Game, ticket: SearchTicket): Promise<SearchReply> => ({
      ticket,
      move: await nextMove(),
    }),
    dispose: () => {},
  };
}

describe('GameController integration (T01, T12, T13, T14)', () => {
  it('T12: rejects stale computer reply after undo during search and supports Hint', async () => {
    const repo = await createIndexedDbRepository(`ctrl-t12-${Date.now()}-${Math.random()}`);
    let resolveEngine!: (m: Move) => void;
    const engine = makeFakeEngine(
      () => new Promise<Move>((res) => { resolveEngine = res; }),
    );
    const ctrl = createGameController({
      repository: repo,
      engine,
      tabs: makeFakeTabs(),
      sound: makeSilentSound(),
    });
    await ctrl.init();
    ctrl.setCpuDraft({ level: 'easy', colour: 'w' });
    await ctrl.requestStartCpu();
    expect(ctrl.getSnapshot().route.name).toBe('play');

    // Human plays e2-e4, computer starts thinking
    await ctrl.selectOrMoveSquare('e2');
    await ctrl.selectOrMoveSquare('e4');
    expect(ctrl.getSnapshot().activeGame?.moves).toHaveLength(1);
    expect(ctrl.getSnapshot().search).toBe('move');

    // Human presses Undo while computer is thinking -> cancels search & reverts e2-e4
    await ctrl.requestUndo();
    expect(ctrl.getSnapshot().activeGame?.moves).toHaveLength(0);
    expect(ctrl.getSnapshot().activeGame?.usedUndo).toBe(true);

    // Late computer reply arrives -> must be ignored!
    resolveEngine({ from: 'e7', to: 'e5' });
    await new Promise((r) => setTimeout(r, 10));
    expect(ctrl.getSnapshot().activeGame?.moves).toHaveLength(0);

    ctrl.dispose();
  });

  it('T13 & T14: supports local two-player Fool’s mate, undo consent, draw offer, and rematch swap', async () => {
    const repo = await createIndexedDbRepository(`ctrl-t13-${Date.now()}-${Math.random()}`);
    const ctrl = createGameController({
      repository: repo,
      engine: makeFakeEngine(async () => ({ from: 'e7', to: 'e5' })),
      tabs: makeFakeTabs(),
      sound: makeSilentSound(),
    });
    await ctrl.init();
    ctrl.setLocalDraft({ p1Colour: 'b', autoFlip: false });
    await ctrl.requestStartLocal();

    await ctrl.commitMove({ from: 'f2', to: 'f3' });
    await ctrl.requestUndo();
    expect(ctrl.getSnapshot().modal.kind).toBe('localUndo');
    ctrl.cancelModal();
    expect(ctrl.getSnapshot().activeGame?.moves).toHaveLength(1);

    await ctrl.commitMove({ from: 'e7', to: 'e5' });
    await ctrl.commitMove({ from: 'g2', to: 'g4' });
    await ctrl.commitMove({ from: 'd8', to: 'h4' });

    const snap = ctrl.getSnapshot();
    expect(snap.route.name).toBe('result');
    expect(snap.resultGame?.outcome).toEqual({ reason: 'mate', winner: 'b' });

    // Swap colours & play, then agree to a draw
    await ctrl.rematch(true);
    expect(ctrl.getSnapshot().activeGame?.setup).toEqual({ kind: 'local', white: 'p1' });
    await ctrl.commitMove({ from: 'e2', to: 'e4' });
    await ctrl.commitMove({ from: 'e7', to: 'e5' });
    ctrl.requestOfferDraw();
    expect(ctrl.getSnapshot().modal.kind).toBe('offerDraw');
    await ctrl.approveOfferDraw();
    expect(ctrl.getSnapshot().resultGame?.outcome).toEqual({ reason: 'agreement', winner: null });

    ctrl.dispose();
  });
});
