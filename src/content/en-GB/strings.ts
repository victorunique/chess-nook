import type {
  Colour,
  Level,
  Move,
  Outcome,
  PieceType,
  Promotion,
  Scope,
  Seat,
  Setup,
} from '../../domain/types';
import { seatForColour } from '../../domain/scoring';

export const PIECE_NAMES: Readonly<Record<PieceType, string>> = Object.freeze({
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
});

export const PIECE_TITLES: Readonly<Record<PieceType, string>> = Object.freeze({
  k: 'King',
  q: 'Queen',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
  p: 'Pawn',
});

export const PROMOTION_LABELS: Readonly<Record<Promotion, string>> = Object.freeze({
  q: 'Queen',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
});

export const LEVEL_DESCRIPTIONS: Readonly<Record<Level, string>> = Object.freeze({
  easy: 'Learn the moves at your own pace.',
  medium: 'Watch out for simple tactics.',
  hard: 'Plan a few moves ahead.',
});

export const LEVEL_TITLES: Readonly<Record<Level, string>> = Object.freeze({
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
});

export function colourName(colour: Colour): string {
  return colour === 'w' ? 'White' : 'Black';
}

export function seatLabel(seat: Seat): string {
  if (seat === 'human') return 'You';
  if (seat === 'computer') return 'Computer';
  return seat === 'p1' ? 'Player 1' : 'Player 2';
}

export function scopeLabel(scope: Scope): string {
  if (scope === 'local') return 'Two Players';
  if (scope === 'cpu:easy') return 'Easy';
  if (scope === 'cpu:medium') return 'Medium';
  return 'Hard';
}

export function formatHintSentence(piece: PieceType, move: Move): string {
  const promoPart = move.promotion ? ` and promote to a ${PIECE_NAMES[move.promotion]}` : '';
  return `Try moving your ${PIECE_NAMES[piece]} from ${move.from} to ${move.to}${promoPart}.`;
}

export function formatOutcomeHeadline(outcome: Outcome, setup: Setup): string {
  if (outcome.winner === null) {
    return outcome.reason === 'stalemate' ? 'Stalemate' : 'Draw';
  }
  const winnerSeat = seatForColour(setup, outcome.winner);
  return winnerSeat === 'human' ? 'You win!' : `${seatLabel(winnerSeat)} wins!`;
}

function drawReasonText(reason: Extract<Outcome, { winner: null }>['reason'], turn: Colour): string {
  if (reason === 'stalemate') {
    return `It’s a draw. ${colourName(turn)} has no legal move and isn’t in check.`;
  }
  if (reason === 'dead') return 'Draw. Neither side can give checkmate.';
  if (reason === 'threefold') return 'Draw. The same position appeared three times.';
  if (reason === 'fifty') return 'Draw. Each side made 50 moves without a pawn move or capture.';
  if (reason === 'agreement') return 'You both agreed to a draw.';
  return 'Draw. The other player can’t give checkmate.';
}

export function formatOutcomeDetail(outcome: Outcome, setup: Setup, turn: Colour): string {
  if (outcome.winner === null) {
    return drawReasonText(outcome.reason, turn);
  }
  const loserColour: Colour = outcome.winner === 'w' ? 'b' : 'w';
  if (outcome.reason === 'mate') {
    return `${colourName(loserColour)} is in check and can’t escape.`;
  }
  const loserSeat = seatForColour(setup, loserColour);
  const winnerSeat = seatForColour(setup, outcome.winner);
  return `${seatLabel(loserSeat)} resigned. ${seatLabel(winnerSeat)} wins.`;
}

export const COPY = Object.freeze({
  appName: 'Chess Nook',
  tagline: 'Play on your own or with a friend.',
  privacyNotice:
    'Games are saved only in this browser on this device. Clearing site data removes them.',
  storageUnavailable: 'Playing without saving. Keep this tab open.',
  anotherTabOwns: 'This game is open in another tab.',
  corruptActive: 'This game couldn’t be restored.',
  incompatibleVersion: 'Please refresh to open your games.',
  enginePreparing: 'Preparing the computer…',
  engineThinking: 'Computer is thinking…',
  engineFailed: 'The computer couldn’t move.',
  hintFailed: 'We couldn’t find a hint. You can still play.',
  clearFailed: 'Your games weren’t deleted.',
  enPassantTip: 'You can capture the pawn beside yours on this move.',
  checkTip: 'Check! Move your king, block the check or capture the attacking piece.',
  illegalCheckTip: 'Your king would still be in check.',
  illegalGenericTip: 'That piece can’t move there. Try a marked square.',
  emptyHistory: 'No games yet. Finished games will appear here.',
  deadPositionNote:
    'Automatic draws cover bare kings, a lone bishop or knight, and bishops on the same square colour. Rare fully blocked positions may not be detected automatically; use Offer Draw in Two Players.',
});
