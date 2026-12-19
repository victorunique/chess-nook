import type { Move } from '../../domain/types';
import { parseUciMove } from '../../domain/validation';

export type UciInfoLine = Readonly<{
  depth: number;
  multipv: number;
  firstMove: Move;
}>;

export type UciEvent =
  | Readonly<{ kind: 'uciok' }>
  | Readonly<{ kind: 'readyok' }>
  | Readonly<{ kind: 'multipvOption'; max: number }>
  | Readonly<{ kind: 'info'; info: UciInfoLine }>
  | Readonly<{ kind: 'bestmove'; move: Move | null; raw: string }>;

const MULTIPV_OPT_RE = /^option name MultiPV type spin .* max (\d+)/;
const DEPTH_RE = /\bdepth (\d+)\b/;
const MULTIPV_RE = /\bmultipv (\d+)\b/;
const PV_RE = /\bpv ([a-h][1-8][a-h][1-8][qrbn]?)\b/;
const BESTMOVE_RE = /^bestmove (\S+)/;

function parseInfoLine(trimmed: string): UciEvent | null {
  if (!trimmed.startsWith('info ')) {
    return null;
  }
  const depthMatch = DEPTH_RE.exec(trimmed);
  const pvMatch = PV_RE.exec(trimmed);
  if (!depthMatch || !pvMatch || !depthMatch[1] || !pvMatch[1]) {
    return null;
  }
  const firstMove = parseUciMove(pvMatch[1]);
  if (!firstMove) {
    return null;
  }
  const mpvMatch = MULTIPV_RE.exec(trimmed);
  const multipv = mpvMatch && mpvMatch[1] ? Number(mpvMatch[1]) : 1;
  return {
    kind: 'info',
    info: { depth: Number(depthMatch[1]), multipv, firstMove },
  };
}

export function parseUciLine(line: string): UciEvent | null {
  const trimmed = line.trim();
  if (trimmed === 'uciok') {
    return { kind: 'uciok' };
  }
  if (trimmed === 'readyok') {
    return { kind: 'readyok' };
  }
  const optMatch = MULTIPV_OPT_RE.exec(trimmed);
  if (optMatch && optMatch[1]) {
    return { kind: 'multipvOption', max: Number(optMatch[1]) };
  }
  const bmMatch = BESTMOVE_RE.exec(trimmed);
  if (bmMatch && bmMatch[1]) {
    return { kind: 'bestmove', move: parseUciMove(bmMatch[1]), raw: bmMatch[1] };
  }
  return parseInfoLine(trimmed);
}

export function formatPositionCommand(initialFen: string, moves: readonly Move[], isStandard: boolean): string {
  const base = isStandard ? 'position startpos' : `position fen ${initialFen}`;
  if (moves.length === 0) {
    return base;
  }
  const uciMoves = moves.map((m) => `${m.from}${m.to}${m.promotion ?? ''}`).join(' ');
  return `${base} moves ${uciMoves}`;
}
