import type { LegalMove, Level, Move } from '../../domain/types';
import type { UciInfoLine } from './uciParser';

export type EngineProfile = Readonly<{
  multiPv: number;
  moveTimeMs: number;
  weights: readonly number[];
}>;

export const ENGINE_PROFILES: Readonly<Record<Level | 'hint', EngineProfile>> = Object.freeze({
  easy: Object.freeze({ multiPv: 5, moveTimeMs: 180, weights: [30, 25, 20, 15, 10] }),
  medium: Object.freeze({ multiPv: 3, moveTimeMs: 650, weights: [80, 15, 5] }),
  hard: Object.freeze({ multiPv: 1, moveTimeMs: 1600, weights: [100] }),
  hint: Object.freeze({ multiPv: 1, moveTimeMs: 900, weights: [100] }),
});

function moveKey(move: Move): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

function isLegalCandidate(move: Move, legalMoves: readonly LegalMove[]): boolean {
  return legalMoves.some(
    (m) => m.from === move.from && m.to === move.to && m.promotion === move.promotion,
  );
}

function buildDeepestRankMap(
  lines: readonly UciInfoLine[],
  legalMoves: readonly LegalMove[],
): Map<number, Move> | undefined {
  const byDepth = new Map<number, Map<number, Move>>();
  let maxDepth = 0;
  for (const line of lines) {
    if (!isLegalCandidate(line.firstMove, legalMoves)) continue;
    let rankMap = byDepth.get(line.depth);
    if (!rankMap) {
      rankMap = new Map<number, Move>();
      byDepth.set(line.depth, rankMap);
    }
    rankMap.set(line.multipv, line.firstMove);
    if (line.depth > maxDepth) maxDepth = line.depth;
  }
  return byDepth.get(maxDepth);
}

function extractDeepestCandidates(
  lines: readonly UciInfoLine[],
  legalMoves: readonly LegalMove[],
  bestMove: Move,
): readonly Move[] {
  const ranked: Move[] = [bestMove];
  const seen = new Set<string>([moveKey(bestMove)]);
  const deepest = buildDeepestRankMap(lines, legalMoves);
  if (!deepest) return ranked;
  const entries = [...deepest.entries()].sort((a, b) => a[0] - b[0]);
  for (const [, move] of entries) {
    const k = moveKey(move);
    if (!seen.has(k)) {
      seen.add(k);
      ranked.push(move);
    }
  }
  return ranked;
}

export function pickWeightedCandidate(
  candidates: readonly Move[],
  weights: readonly number[],
  randomUnit: () => number,
): Move {
  const count = Math.min(candidates.length, weights.length);
  if (count <= 1) {
    const first = candidates[0];
    if (!first) throw new Error('No candidates available');
    return first;
  }
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    total += weights[i] ?? 0;
  }
  const target = Math.max(0, Math.min(0.9999999, randomUnit())) * total;
  let acc = 0;
  for (let i = 0; i < count; i += 1) {
    acc += weights[i] ?? 0;
    if (target < acc) {
      return candidates[i] as Move;
    }
  }
  return candidates[0] as Move;
}

export function selectEngineMove(params: {
  profile: EngineProfile;
  legalMoves: readonly LegalMove[];
  infoLines: readonly UciInfoLine[];
  bestMove: Move | null;
  randomUnit: () => number;
}): Move | null {
  const { profile, legalMoves, infoLines, bestMove, randomUnit } = params;
  if (legalMoves.length === 0) return null;
  if (legalMoves.length === 1) {
    const only = legalMoves[0];
    if (!only) return null;
    return only.promotion
      ? { from: only.from, to: only.to, promotion: only.promotion }
      : { from: only.from, to: only.to };
  }
  if (!bestMove || !isLegalCandidate(bestMove, legalMoves)) {
    return null;
  }
  if (profile.multiPv <= 1) {
    return bestMove;
  }
  const candidates = extractDeepestCandidates(infoLines, legalMoves, bestMove);
  return pickWeightedCandidate(candidates, profile.weights, randomUnit);
}
