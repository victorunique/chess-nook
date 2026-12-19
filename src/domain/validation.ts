import type {
  Colour,
  Finished,
  Game,
  Level,
  Move,
  Outcome,
  Preferences,
  Promotion,
  Scope,
  Setup,
  Square,
} from './types';

const SQUARE_RE = /^[a-h][1-8]$/;
const PROMO_RE = /^[qrbn]$/;
const UCI_RE = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function parseUciMove(uci: string): Move | null {
  const match = UCI_RE.exec(uci.trim());
  if (!match) {
    return null;
  }
  const from = match[1] as Square;
  const to = match[2] as Square;
  const promo = match[3] as Promotion | undefined;
  return promo ? { from, to, promotion: promo } : { from, to };
}

function decodeMove(value: unknown): Move | null {
  if (!isRecord(value)) {
    return null;
  }
  const { from, to, promotion } = value;
  if (typeof from !== 'string' || !SQUARE_RE.test(from)) {
    return null;
  }
  if (typeof to !== 'string' || !SQUARE_RE.test(to)) {
    return null;
  }
  if (promotion === undefined) {
    return { from: from as Square, to: to as Square };
  }
  if (typeof promotion === 'string' && PROMO_RE.test(promotion)) {
    return { from: from as Square, to: to as Square, promotion: promotion as Promotion };
  }
  return null;
}

function decodeLevel(value: unknown): Level | null {
  if (value === 'easy' || value === 'medium' || value === 'hard') {
    return value;
  }
  return null;
}

function decodeSetup(value: unknown): Setup | null {
  if (!isRecord(value)) {
    return null;
  }
  if (value['kind'] === 'local' && (value['white'] === 'p1' || value['white'] === 'p2')) {
    return { kind: 'local', white: value['white'] };
  }
  if (
    value['kind'] === 'cpu' &&
    (value['white'] === 'human' || value['white'] === 'computer')
  ) {
    const level = decodeLevel(value['level']);
    if (level) {
      return { kind: 'cpu', white: value['white'], level };
    }
  }
  return null;
}

function decodeOutcome(value: unknown): Outcome | null {
  if (!isRecord(value)) {
    return null;
  }
  const reason = value['reason'];
  const winner = value['winner'];
  if ((reason === 'mate' || reason === 'resignation') && (winner === 'w' || winner === 'b')) {
    return { reason, winner };
  }
  const drawReasons = ['stalemate', 'dead', 'threefold', 'fifty', 'agreement', 'resignationNoMate'];
  if (typeof reason === 'string' && drawReasons.includes(reason) && winner === null) {
    return { reason: reason as Extract<Outcome, { winner: null }>['reason'], winner: null };
  }
  return null;
}

function decodeMovesArray(value: unknown): readonly Move[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const moves: Move[] = [];
  for (const item of value) {
    const decoded = decodeMove(item);
    if (!decoded) {
      return null;
    }
    moves.push(decoded);
  }
  return moves;
}

function hasValidGameScalars(value: Record<string, unknown>): boolean {
  const stringsOk =
    isNonEmptyString(value['id']) &&
    isNonEmptyString(value['groupId']) &&
    isNonEmptyString(value['initialFen']);
  const flagsOk =
    typeof value['usedHint'] === 'boolean' && typeof value['usedUndo'] === 'boolean';
  const numsOk =
    isPositiveInt(value['rev']) &&
    isNonNegativeInt(value['startedAt']) &&
    isNonNegativeInt(value['updatedAt']);
  return stringsOk && flagsOk && numsOk;
}

export function decodeGame(value: unknown): Game | null {
  if (!isRecord(value) || value['schema'] !== 1 || value['rulesVersion'] !== 1) {
    return null;
  }
  const setup = decodeSetup(value['setup']);
  const moves = decodeMovesArray(value['moves']);
  if (!setup || !moves || !hasValidGameScalars(value)) {
    return null;
  }
  return {
    schema: 1,
    rulesVersion: 1,
    id: value['id'] as string,
    rev: value['rev'] as number,
    setup,
    groupId: value['groupId'] as string,
    initialFen: value['initialFen'] as string,
    moves,
    usedHint: value['usedHint'] as boolean,
    usedUndo: value['usedUndo'] as boolean,
    startedAt: value['startedAt'] as number,
    updatedAt: value['updatedAt'] as number,
  };
}

function decodeScope(value: unknown): Scope | null {
  if (
    value === 'local' ||
    value === 'cpu:easy' ||
    value === 'cpu:medium' ||
    value === 'cpu:hard'
  ) {
    return value;
  }
  return null;
}

export function decodeFinished(value: unknown): Finished | null {
  const game = decodeGame(value);
  if (!game || !isRecord(value)) {
    return null;
  }
  const outcome = decodeOutcome(value['outcome']);
  const scope = decodeScope(value['scope']);
  if (!outcome || !scope || !isNonNegativeInt(value['finishedAt'])) {
    return null;
  }
  return {
    ...game,
    outcome,
    scope,
    finishedAt: value['finishedAt'],
  };
}

export function decodePreferences(value: unknown): Preferences | null {
  if (!isRecord(value) || value['schema'] !== 1) {
    return null;
  }
  const { soundEnabled, localAutoFlip, localOrientation } = value;
  if (
    typeof soundEnabled !== 'boolean' ||
    typeof localAutoFlip !== 'boolean' ||
    (localOrientation !== 'w' && localOrientation !== 'b')
  ) {
    return null;
  }
  return {
    schema: 1,
    soundEnabled,
    localAutoFlip,
    localOrientation: localOrientation as Colour,
  };
}
