import { describe, expect, it } from 'vitest';
import {
  decodeFinished,
  decodeGame,
  decodePreferences,
  parseUciMove,
} from '../../../src/domain/validation';
import { STANDARD_INITIAL_FEN } from '../../../src/domain/types';

describe('Domain runtime decoders', () => {
  it('parses valid UCI moves and rejects malformed strings', () => {
    expect(parseUciMove('e2e4')).toEqual({ from: 'e2', to: 'e4' });
    expect(parseUciMove(' a7a8q ')).toEqual({ from: 'a7', to: 'a8', promotion: 'q' });
    expect(parseUciMove('0000')).toBeNull();
    expect(parseUciMove('(none)')).toBeNull();
    expect(parseUciMove('e2e9')).toBeNull();
    expect(parseUciMove('a7a8k')).toBeNull();
    expect(parseUciMove('xe2e4')).toBeNull();
    expect(parseUciMove('e2e4x')).toBeNull();
    expect(parseUciMove('a7a8qq')).toBeNull();
  });

  it('validates Game and Finished records strictly', () => {
    const validGame = {
      schema: 1,
      rulesVersion: 1,
      id: 'game-1',
      rev: 2,
      setup: { kind: 'cpu', white: 'human', level: 'easy' },
      groupId: 'grp-1',
      initialFen: STANDARD_INITIAL_FEN,
      moves: [{ from: 'e2', to: 'e4' }],
      usedHint: false,
      usedUndo: false,
      startedAt: 1000,
      updatedAt: 2000,
    };
    expect(decodeGame(validGame)).toEqual(validGame);
    expect(decodeGame(null)).toBeNull();
    expect(decodeGame([])).toBeNull();
    expect(decodeGame({ ...validGame, schema: 2 })).toBeNull();
    expect(decodeGame({ ...validGame, rulesVersion: 2 })).toBeNull();
    expect(decodeGame({ ...validGame, id: '' })).toBeNull();
    expect(decodeGame({ ...validGame, groupId: '' })).toBeNull();
    expect(decodeGame({ ...validGame, initialFen: '' })).toBeNull();
    expect(decodeGame({ ...validGame, rev: 0 })).toBeNull();
    expect(decodeGame({ ...validGame, usedHint: 'no' })).toBeNull();
    expect(decodeGame({ ...validGame, usedUndo: 0 })).toBeNull();
    expect(decodeGame({ ...validGame, startedAt: -1 })).toBeNull();
    expect(decodeGame({ ...validGame, updatedAt: -1 })).toBeNull();
    expect(decodeGame({ ...validGame, setup: null })).toBeNull();
    expect(decodeGame({ ...validGame, setup: { kind: 'local', white: 'p3' } })).toBeNull();
    expect(decodeGame({ ...validGame, setup: { kind: 'cpu', white: 'p1', level: 'easy' } })).toBeNull();
    expect(decodeGame({ ...validGame, setup: { kind: 'cpu', white: 'human', level: 'ultra' } })).toBeNull();
    expect(decodeGame({ ...validGame, setup: { kind: 'cpu', white: 'computer', level: 'medium' } })).not.toBeNull();
    expect(decodeGame({ ...validGame, setup: { kind: 'cpu', white: 'human', level: 'hard' } })).not.toBeNull();
    expect(decodeGame({ ...validGame, setup: { kind: 'local', white: 'p1' } })).not.toBeNull();
    expect(decodeGame({ ...validGame, setup: { kind: 'local', white: 'p2' } })).not.toBeNull();
    expect(decodeGame({ ...validGame, moves: 'not-array' })).toBeNull();
    expect(decodeGame({ ...validGame, moves: [null] })).toBeNull();
    expect(decodeGame({ ...validGame, moves: [{ from: 'xe2', to: 'e4' }] })).toBeNull();
    expect(decodeGame({ ...validGame, moves: [{ from: 'e2x', to: 'e4' }] })).toBeNull();
    expect(decodeGame({ ...validGame, moves: [{ from: 'e2', to: 'z9' }] })).toBeNull();
    expect(decodeGame({ ...validGame, moves: [{ from: 'e2', to: 'e4x' }] })).toBeNull();
    expect(decodeGame({ ...validGame, moves: [{ from: 'a7', to: 'a8', promotion: 'k' }] })).toBeNull();
    expect(decodeGame({ ...validGame, moves: [{ from: 'a7', to: 'a8', promotion: 'qq' }] })).toBeNull();
    expect(decodeGame({ ...validGame, moves: [{ from: 'a7', to: 'a8', promotion: 'q' }] })).not.toBeNull();

    const validFinished = {
      ...validGame,
      outcome: { reason: 'mate', winner: 'w' },
      scope: 'cpu:easy',
      finishedAt: 3000,
    };
    expect(decodeFinished(validFinished)).toEqual(validFinished);
    expect(decodeFinished(null)).toBeNull();
    expect(decodeFinished({ ...validFinished, outcome: null })).toBeNull();
    expect(decodeFinished({ ...validFinished, outcome: { reason: 'mate', winner: null } })).toBeNull();
    expect(decodeFinished({ ...validFinished, outcome: { reason: 'resignation', winner: 'b' } })).not.toBeNull();
    expect(decodeFinished({ ...validFinished, outcome: { reason: 'stalemate', winner: 'w' } })).toBeNull();
    for (const r of ['stalemate', 'dead', 'threefold', 'fifty', 'agreement', 'resignationNoMate']) {
      expect(decodeFinished({ ...validFinished, outcome: { reason: r, winner: null } })).not.toBeNull();
    }
    for (const sc of ['local', 'cpu:easy', 'cpu:medium', 'cpu:hard']) {
      expect(decodeFinished({ ...validFinished, scope: sc })).not.toBeNull();
    }
    expect(decodeFinished({ ...validFinished, scope: 'bad' })).toBeNull();
    expect(decodeFinished({ ...validFinished, finishedAt: -1 })).toBeNull();
  });

  it('validates Preferences with safe defaults rejection on corrupt input', () => {
    expect(
      decodePreferences({
        schema: 1,
        soundEnabled: true,
        localAutoFlip: false,
        localOrientation: 'w',
      }),
    ).toEqual({
      schema: 1,
      soundEnabled: true,
      localAutoFlip: false,
      localOrientation: 'w',
    });
    expect(
      decodePreferences({ schema: 1, soundEnabled: false, localAutoFlip: true, localOrientation: 'b' }),
    ).not.toBeNull();
    expect(decodePreferences(null)).toBeNull();
    expect(decodePreferences({ schema: 2 })).toBeNull();
    expect(decodePreferences({ schema: 1, soundEnabled: 'yes', localAutoFlip: false, localOrientation: 'w' })).toBeNull();
    expect(decodePreferences({ schema: 1, soundEnabled: true, localAutoFlip: 'no', localOrientation: 'w' })).toBeNull();
    expect(decodePreferences({ schema: 1, soundEnabled: true, localAutoFlip: false, localOrientation: 'x' })).toBeNull();
  });
});
