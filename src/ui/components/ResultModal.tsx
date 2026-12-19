import type { ReactElement } from 'react';
import type { GameController } from '../../application/controller';
import { currentGroupScore } from '../../application/helpers';
import type { ViewSnapshot } from '../../application/types';
import { formatOutcomeDetail, formatOutcomeHeadline, seatLabel } from '../../content/en-GB/strings';
import { replayMoves } from '../../domain/rules/replay';
import { formatBoardResult, formatHalfPoints, seatsForScope } from '../../domain/scoring';
import type { Finished } from '../../domain/types';
import { DialogFrame } from './DialogFrame';
import { Icon } from './Icon';

function buildResultSummary(snapshot: ViewSnapshot, game: Finished): {
  headline: string; detail: string; boardScore: string; scoreText: string;
} {
  const pos = replayMoves(game.initialFen, game.moves);
  const scoreRow = currentGroupScore(snapshot, game.setup, game.groupId);
  const [seatA, seatB] = seatsForScope(game.scope);
  const ptsA = formatHalfPoints(scoreRow?.seats[seatA]?.halfPoints ?? 0);
  const ptsB = formatHalfPoints(scoreRow?.seats[seatB]?.halfPoints ?? 0);
  return {
    headline: formatOutcomeHeadline(game.outcome, game.setup),
    detail: formatOutcomeDetail(game.outcome, game.setup, pos.turn),
    boardScore: formatBoardResult(game.outcome),
    scoreText: `Current score · ${seatLabel(seatA)} ${ptsA} / ${ptsB} ${seatLabel(seatB)}`,
  };
}

export function ResultModal({
  snapshot, controller,
}: { snapshot: ViewSnapshot; controller: GameController }): ReactElement | null {
  const game = snapshot.resultGame;
  if (!game || !snapshot.resultModalOpen) return null;
  const { headline, detail, boardScore, scoreText } = buildResultSummary(snapshot, game);
  return (
    <DialogFrame open title={game.outcome.reason === 'mate' ? 'Checkmate' : 'Game Over'} onClose={() => controller.closeResultModal()}>
      <div className="stack centre">
        <div className="cup"><Icon name="cup" /></div>
        <h3>{headline}</h3>
        <p>{detail}</p>
        <div className="result-score">{boardScore}</div>
        <small>{scoreText}</small>
        {snapshot.resultUnsaved && (
          <div className="alert">
            <span>Result not saved yet.</span>
            <button type="button" onClick={() => void controller.retryRecovery()}>Retry</button>
          </div>
        )}
        <div className="stack">
          <button type="button" className="primary" onClick={() => void controller.rematch(false)}>Play Again</button>
          <button type="button" className="secondary" onClick={() => void controller.rematch(true)}>Swap Colours &amp; Play</button>
          <button type="button" onClick={() => controller.navigate({ name: 'home' })}>Home</button>
        </div>
      </div>
    </DialogFrame>
  );
}
