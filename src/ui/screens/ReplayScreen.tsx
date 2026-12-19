import type { ReactElement } from 'react';
import type { GameController } from '../../application/controller';
import type { ViewSnapshot } from '../../application/types';
import { formatOutcomeHeadline, scopeLabel } from '../../content/en-GB/strings';
import { formatBoardResult } from '../../domain/scoring';
import { Board } from '../components/Board';
import { Icon } from '../components/Icon';
import { MoveList } from '../components/MoveList';

function ReplayControls({ cursor, max, controller }: { cursor: number; max: number; controller: GameController }): ReactElement {
  return (
    <>
      <div className="tools">
        <button type="button" disabled={cursor === 0} onClick={() => controller.stepReplay('start')}>Start</button>
        <button type="button" disabled={cursor === 0} onClick={() => controller.stepReplay('prev')}>Back</button>
        <button type="button" disabled={cursor === max} onClick={() => controller.stepReplay('next')}>Next</button>
        <button type="button" disabled={cursor === max} onClick={() => controller.stepReplay('end')}>End</button>
      </div>
      <div className="actions">
        <button type="button" className="secondary" onClick={() => controller.flipReplayBoard()}><Icon name="flip" />Flip Board</button>
        <button type="button" className="secondary" onClick={() => controller.navigate({ name: 'history' })}><Icon name="left" />History</button>
      </div>
    </>
  );
}

export function ReplayScreen({ snapshot, controller }: { snapshot: ViewSnapshot; controller: GameController }): ReactElement {
  const { game, cursor, position, orientation } = snapshot.replay;
  if (!game || !position) return <main className="page"><p>Loading replay…</p></main>;
  const lastMove = cursor > 0 ? (game.moves[cursor - 1] ?? null) : null;
  return (
    <main className="game">
      <h1 className="sr-only">Chess Nook - Game Replay</h1>
      <Board position={position} orientation={orientation} selectedSquare={null} lastMove={lastMove} hintMove={null} readOnly />
      <aside className="rail">
        <div className="box stack">
          <div className="spread">
            <span className="tag">Replay · {scopeLabel(game.scope)}</span>
            <strong>{formatBoardResult(game.outcome)}</strong>
          </div>
          <h3>{formatOutcomeHeadline(game.outcome, game.setup)}</h3>
          <small>Move {cursor} of {game.moves.length}</small>
        </div>
        <MoveList sanHistory={position.sanHistory} activePly={cursor} />
        <ReplayControls cursor={cursor} max={game.moves.length} controller={controller} />
      </aside>
    </main>
  );
}
