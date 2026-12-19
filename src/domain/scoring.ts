import type { Colour, Outcome, Scope, ScoreRow, Seat, SeatScore, Setup } from './types';

export const EMPTY_SEAT_SCORE: SeatScore = Object.freeze({
  halfPoints: 0,
  wins: 0,
  draws: 0,
  losses: 0,
});

export function deriveScope(setup: Setup): Scope {
  return setup.kind === 'local' ? 'local' : `cpu:${setup.level}`;
}

export function seatsForScope(scope: Scope): readonly [Seat, Seat] {
  return scope === 'local' ? ['p1', 'p2'] : ['human', 'computer'];
}

export function seatForColour(setup: Setup, colour: Colour): Seat {
  if (setup.kind === 'local') {
    if (colour === 'w') {
      return setup.white;
    }
    return setup.white === 'p1' ? 'p2' : 'p1';
  }
  if (colour === 'w') {
    return setup.white;
  }
  return setup.white === 'human' ? 'computer' : 'human';
}

export function createEmptyScoreRow(scope: Scope, groupId: string): ScoreRow {
  const [first, second] = seatsForScope(scope);
  return {
    scope,
    groupId,
    seats: {
      [first]: EMPTY_SEAT_SCORE,
      [second]: EMPTY_SEAT_SCORE,
    },
  };
}

function updateSeat(current: SeatScore, outcomeType: 'win' | 'draw' | 'loss'): SeatScore {
  if (outcomeType === 'win') {
    return {
      halfPoints: current.halfPoints + 2,
      wins: current.wins + 1,
      draws: current.draws,
      losses: current.losses,
    };
  }
  if (outcomeType === 'draw') {
    return {
      halfPoints: current.halfPoints + 1,
      wins: current.wins,
      draws: current.draws + 1,
      losses: current.losses,
    };
  }
  return {
    halfPoints: current.halfPoints,
    wins: current.wins,
    draws: current.draws,
    losses: current.losses + 1,
  };
}

export function applyScoreDelta(row: ScoreRow, setup: Setup, outcome: Outcome): ScoreRow {
  const whiteSeat = seatForColour(setup, 'w');
  const blackSeat = seatForColour(setup, 'b');
  const whiteScore = row.seats[whiteSeat] ?? EMPTY_SEAT_SCORE;
  const blackScore = row.seats[blackSeat] ?? EMPTY_SEAT_SCORE;

  if (outcome.winner === null) {
    return {
      ...row,
      seats: {
        ...row.seats,
        [whiteSeat]: updateSeat(whiteScore, 'draw'),
        [blackSeat]: updateSeat(blackScore, 'draw'),
      },
    };
  }
  const whiteResult = outcome.winner === 'w' ? 'win' : 'loss';
  const blackResult = outcome.winner === 'b' ? 'win' : 'loss';
  return {
    ...row,
    seats: {
      ...row.seats,
      [whiteSeat]: updateSeat(whiteScore, whiteResult),
      [blackSeat]: updateSeat(blackScore, blackResult),
    },
  };
}

export function formatBoardResult(outcome: Outcome): '1-0' | '0-1' | '½-½' {
  if (outcome.winner === 'w') {
    return '1-0';
  }
  if (outcome.winner === 'b') {
    return '0-1';
  }
  return '½-½';
}

export function formatHalfPoints(halfPoints: number): string {
  const value = halfPoints / 2;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function computeCpuUndoSlice(setup: Setup, moveCount: number): number | null {
  if (setup.kind !== 'cpu') {
    return null;
  }
  const humanPlaysWhite = setup.white === 'human';
  for (let i = moveCount - 1; i >= 0; i -= 1) {
    const isWhiteMove = i % 2 === 0;
    if (isWhiteMove === humanPlaysWhite) {
      return i;
    }
  }
  return null;
}

export function computeLocalUndoSlice(
  setup: Setup,
  moveCount: number,
): Readonly<{ nextLength: number; requester: Seat; approver: Seat }> | null {
  if (setup.kind !== 'local' || moveCount < 1) {
    return null;
  }
  const lastMoveWasWhite = (moveCount - 1) % 2 === 0;
  const requester = seatForColour(setup, lastMoveWasWhite ? 'w' : 'b');
  const approver = seatForColour(setup, lastMoveWasWhite ? 'b' : 'w');
  return {
    nextLength: moveCount - 1,
    requester,
    approver,
  };
}
