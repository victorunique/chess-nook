import { describe, expect, it } from 'vitest';
import {
  applyScoreDelta,
  computeCpuUndoSlice,
  computeLocalUndoSlice,
  createEmptyScoreRow,
  deriveScope,
  formatBoardResult,
  formatHalfPoints,
  seatForColour,
} from '../../../src/domain/scoring';
import type { Setup } from '../../../src/domain/types';

describe('Scoring, seat identity, and undo helpers (PRD §4.3, A03, A04, T14)', () => {
  it('derives scope and seat mapping across colour swaps', () => {
    const localP1Black: Setup = { kind: 'local', white: 'p2' };
    expect(deriveScope(localP1Black)).toBe('local');
    expect(seatForColour(localP1Black, 'w')).toBe('p2');
    expect(seatForColour(localP1Black, 'b')).toBe('p1');

    const cpuHard: Setup = { kind: 'cpu', white: 'computer', level: 'hard' };
    expect(deriveScope(cpuHard)).toBe('cpu:hard');
    expect(seatForColour(cpuHard, 'w')).toBe('computer');
    expect(seatForColour(cpuHard, 'b')).toBe('human');
  });

  it('T14: tracks cumulative identity scores across colour swap and draw', () => {
    const game1Setup: Setup = { kind: 'local', white: 'p2' };
    const row0 = createEmptyScoreRow('local', 'g1');
    const row1 = applyScoreDelta(row0, game1Setup, { reason: 'mate', winner: 'b' });
    expect(row1.seats['p1']?.halfPoints).toBe(2);
    expect(row1.seats['p2']?.halfPoints).toBe(0);
    expect(formatBoardResult({ reason: 'mate', winner: 'b' })).toBe('0-1');

    const game2Setup: Setup = { kind: 'local', white: 'p1' };
    const row2 = applyScoreDelta(row1, game2Setup, { reason: 'agreement', winner: null });
    expect(formatHalfPoints(row2.seats['p1']?.halfPoints ?? 0)).toBe('1.5');
    expect(formatHalfPoints(row2.seats['p2']?.halfPoints ?? 0)).toBe('0.5');
    expect(formatBoardResult({ reason: 'agreement', winner: null })).toBe('½-½');
    expect(formatBoardResult({ reason: 'mate', winner: 'w' })).toBe('1-0');
  });

  it('A03: computes CPU undo slice for human White and human Black', () => {
    const humanWhite: Setup = { kind: 'cpu', white: 'human', level: 'easy' };
    expect(computeCpuUndoSlice(humanWhite, 0)).toBeNull();
    expect(computeCpuUndoSlice(humanWhite, 1)).toBe(0);
    expect(computeCpuUndoSlice(humanWhite, 2)).toBe(0);
    expect(computeCpuUndoSlice(humanWhite, 3)).toBe(2);

    const humanBlack: Setup = { kind: 'cpu', white: 'computer', level: 'easy' };
    expect(computeCpuUndoSlice(humanBlack, 0)).toBeNull();
    expect(computeCpuUndoSlice(humanBlack, 1)).toBeNull();
    expect(computeCpuUndoSlice(humanBlack, 2)).toBe(1);
    expect(computeCpuUndoSlice(humanBlack, 3)).toBe(1);
  });

  it('A04: computes local 1-ply undo slice and requester/approver labels', () => {
    const localSetup: Setup = { kind: 'local', white: 'p1' };
    expect(computeLocalUndoSlice(localSetup, 0)).toBeNull();
    expect(computeLocalUndoSlice(localSetup, 1)).toEqual({
      nextLength: 0,
      requester: 'p1',
      approver: 'p2',
    });
    expect(computeLocalUndoSlice(localSetup, 2)).toEqual({
      nextLength: 1,
      requester: 'p2',
      approver: 'p1',
    });
  });

  it('A03 & A04: returns null when setup kind does not match undo helper', () => {
    expect(computeCpuUndoSlice({ kind: 'local', white: 'p1' }, 2)).toBeNull();
    expect(computeLocalUndoSlice({ kind: 'cpu', white: 'human', level: 'easy' }, 2)).toBeNull();
    const row = createEmptyScoreRow('cpu:medium', 'g2');
    const updated = applyScoreDelta(row, { kind: 'cpu', white: 'human', level: 'medium' }, {
      reason: 'mate',
      winner: 'w',
    });
    expect(updated.seats['human']?.wins).toBe(1);
    expect(updated.seats['computer']?.losses).toBe(1);
  });
});
