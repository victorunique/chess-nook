import { describe, expect, it } from 'vitest';
import {
  ENGINE_PROFILES,
  pickWeightedCandidate,
  selectEngineMove,
} from '../../../src/adapters/engine/profiles';
import {
  formatPositionCommand,
  parseUciLine,
} from '../../../src/adapters/engine/uciParser';
import { replayMoves } from '../../../src/domain/rules/replay';
import { STANDARD_INITIAL_FEN } from '../../../src/domain/types';

describe('UCI parser and engine profiles', () => {
  it('parses uciok, readyok, MultiPV option, info lines, and bestmove', () => {
    expect(parseUciLine('uciok')).toEqual({ kind: 'uciok' });
    expect(parseUciLine('readyok')).toEqual({ kind: 'readyok' });
    expect(parseUciLine('option name MultiPV type spin default 1 min 1 max 500')).toEqual({
      kind: 'multipvOption',
      max: 500,
    });
    expect(
      parseUciLine('info depth 12 seldepth 16 multipv 2 score cp 15 pv d2d4 d7d5'),
    ).toEqual({
      kind: 'info',
      info: { depth: 12, multipv: 2, firstMove: { from: 'd2', to: 'd4' } },
    });
    expect(parseUciLine('info depth 8 score cp 10 pv e2e4')).toEqual({
      kind: 'info',
      info: { depth: 8, multipv: 1, firstMove: { from: 'e2', to: 'e4' } },
    });
    expect(parseUciLine('bestmove e2e4 ponder e7e5')).toEqual({
      kind: 'bestmove',
      move: { from: 'e2', to: 'e4' },
      raw: 'e2e4',
    });
    expect(parseUciLine('bestmove (none)')).toEqual({
      kind: 'bestmove',
      move: null,
      raw: '(none)',
    });
    expect(parseUciLine('info string NNUE evaluation')).toBeNull();
    expect(parseUciLine('info depth 5 pv invalid')).toBeNull();
  });

  it('formats standard and custom FEN position commands', () => {
    expect(formatPositionCommand(STANDARD_INITIAL_FEN, [], true)).toBe('position startpos');
    expect(
      formatPositionCommand(
        STANDARD_INITIAL_FEN,
        [
          { from: 'e2', to: 'e4' },
          { from: 'a7', to: 'a8', promotion: 'q' },
        ],
        true,
      ),
    ).toBe('position startpos moves e2e4 a7a8q');
    expect(formatPositionCommand('7k/8/8/8/8/8/8/7K w - - 0 1', [], false)).toBe(
      'position fen 7k/8/8/8/8/8/8/7K w - - 0 1',
    );
  });

  it('selects weighted candidates on Easy/Medium and best move on Hard/Hint', () => {
    const start = replayMoves(STANDARD_INITIAL_FEN, []);
    const infoLines = [
      { depth: 10, multipv: 1, firstMove: { from: 'e2' as const, to: 'e4' as const } },
      { depth: 10, multipv: 2, firstMove: { from: 'd2' as const, to: 'd4' as const } },
      { depth: 10, multipv: 3, firstMove: { from: 'g1' as const, to: 'f3' as const } },
    ];

    const easyFirst = selectEngineMove({
      profile: ENGINE_PROFILES.easy,
      legalMoves: start.legalMoves,
      infoLines,
      bestMove: { from: 'e2', to: 'e4' },
      randomUnit: () => 0.1,
    });
    expect(easyFirst).toEqual({ from: 'e2', to: 'e4' });

    const easyThird = selectEngineMove({
      profile: ENGINE_PROFILES.easy,
      legalMoves: start.legalMoves,
      infoLines,
      bestMove: { from: 'e2', to: 'e4' },
      randomUnit: () => 0.9,
    });
    expect(easyThird).toEqual({ from: 'g1', to: 'f3' });

    const hardMove = selectEngineMove({
      profile: ENGINE_PROFILES.hard,
      legalMoves: start.legalMoves,
      infoLines,
      bestMove: { from: 'e2', to: 'e4' },
      randomUnit: () => 0.99,
    });
    expect(hardMove).toEqual({ from: 'e2', to: 'e4' });

    // Illegal best move returns null
    expect(
      selectEngineMove({
        profile: ENGINE_PROFILES.hard,
        legalMoves: start.legalMoves,
        infoLines: [],
        bestMove: { from: 'e2', to: 'e5' },
        randomUnit: () => 0,
      }),
    ).toBeNull();

    // Single legal move returns directly without needing bestMove
    const singleLegal = start.legalMoves.slice(0, 1);
    expect(
      selectEngineMove({
        profile: ENGINE_PROFILES.easy,
        legalMoves: singleLegal,
        infoLines: [],
        bestMove: null,
        randomUnit: () => 0.5,
      }),
    ).toEqual({ from: singleLegal[0]?.from, to: singleLegal[0]?.to });

    expect(selectEngineMove({
      profile: ENGINE_PROFILES.easy,
      legalMoves: [],
      infoLines: [],
      bestMove: null,
      randomUnit: () => 0,
    })).toBeNull();

    expect(() => pickWeightedCandidate([], [100], () => 0)).toThrow();
    expect(
      pickWeightedCandidate(
        [{ from: 'e2', to: 'e4' }, { from: 'd2', to: 'd4' }],
        [30, 70],
        () => 0.29,
      ),
    ).toEqual({ from: 'e2', to: 'e4' });
    expect(
      pickWeightedCandidate(
        [{ from: 'e2', to: 'e4' }, { from: 'd2', to: 'd4' }],
        [30, 70],
        () => 0.31,
      ),
    ).toEqual({ from: 'd2', to: 'd4' });

    // Prefers deeper depth, deduplicates bestMove, ignores illegal PV lines
    const mixedDepth = selectEngineMove({
      profile: ENGINE_PROFILES.medium,
      legalMoves: start.legalMoves,
      infoLines: [
        { depth: 5, multipv: 2, firstMove: { from: 'a2', to: 'a3' } },
        { depth: 8, multipv: 1, firstMove: { from: 'e2', to: 'e4' } },
        { depth: 8, multipv: 2, firstMove: { from: 'e2', to: 'e5' } },
        { depth: 8, multipv: 3, firstMove: { from: 'd2', to: 'd4' } },
      ],
      bestMove: { from: 'e2', to: 'e4' },
      randomUnit: () => 0.9,
    });
    expect(mixedDepth).toEqual({ from: 'd2', to: 'd4' });
  });
});
