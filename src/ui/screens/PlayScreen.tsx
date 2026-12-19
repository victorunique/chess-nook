import type { ReactElement } from 'react';
import type { GameController } from '../../application/controller';
import { currentGroupScore, isComputerTurn } from '../../application/helpers';
import type { ViewSnapshot } from '../../application/types';
import { colourName, LEVEL_TITLES, seatLabel } from '../../content/en-GB/strings';
import { replayMoves } from '../../domain/rules/replay';
import { computeCpuUndoSlice, formatHalfPoints, seatForColour } from '../../domain/scoring';
import type { Colour, Game, PositionState } from '../../domain/types';
import { Board } from '../components/Board';
import { Icon, pieceAssetPath } from '../components/Icon';
import { MoveList } from '../components/MoveList';

function SeatStrip({ label, colour, points, active, className }: {
  label: string; colour: Colour; points: string; active: boolean; className: string;
}): ReactElement {
  return (
    <div className={`seat ${active ? 'active' : ''} ${className}`}>
      <div className="avatar"><img src={pieceAssetPath({ type: 'k', colour })} alt="" aria-hidden="true" /></div>
      <div className="who"><strong>{label}</strong><small>{colourName(colour)}</small></div>
      <span className="points" aria-label={`${label} score ${points}`}>{points}</span>
    </div>
  );
}

function turnHeading(game: Game, pos: PositionState): string {
  if (pos.outcome) return pos.outcome.reason === 'mate' ? 'Checkmate' : 'Game over';
  const mover = seatForColour(game.setup, pos.turn);
  if (mover === 'human') return 'Your turn';
  if (mover === 'computer') return 'Computer’s turn';
  return `${seatLabel(mover)}’s turn`;
}

function PlayTools({ snapshot, controller, game, pos, isResultInspect }: {
  snapshot: ViewSnapshot; controller: GameController; game: Game; pos: PositionState; isResultInspect: boolean;
}): ReactElement {
  if (isResultInspect) {
    return (
      <div className="tools">
        <button type="button" className="primary" onClick={() => controller.reopenResultModal()}>Result</button>
        <button type="button" onClick={() => void controller.rematch(false)}>Play Again</button>
      </div>
    );
  }
  const isCpu = game.setup.kind === 'cpu';
  const canUndo = isCpu ? computeCpuUndoSlice(game.setup, game.moves.length) !== null : game.moves.length > 0;
  return (
    <div className="tools">
      {isCpu ? (
        <button type="button" disabled={isComputerTurn(game, pos) || snapshot.search === 'hint'} onClick={() => void controller.requestHint()}><Icon name="hint" /><span>Hint</span></button>
      ) : (
        <button type="button" disabled={snapshot.preferences.localAutoFlip} onClick={() => void controller.flipBoard()}><Icon name="flip" /><span>Flip</span></button>
      )}
      <button type="button" disabled={!canUndo} aria-label={isCpu ? 'Undo' : 'Request undo'} onClick={() => void controller.requestUndo()}><Icon name="undo" /><span>Undo</span></button>
      <button type="button" className="compact-only" onClick={() => controller.openModal({ kind: 'moves' })}><Icon name="list" /><span>Moves</span></button>
      <button type="button" onClick={() => controller.openModal({ kind: 'more' })}><Icon name="more" /><span>More</span></button>
    </div>
  );
}

function seatPoints(snapshot: ViewSnapshot, game: Game, colour: Colour): string {
  const seat = seatForColour(game.setup, colour);
  const row = currentGroupScore(snapshot, game.setup, game.groupId);
  return formatHalfPoints(row?.seats[seat]?.halfPoints ?? 0);
}

function ScoreCard({ snapshot, game, pos }: { snapshot: ViewSnapshot; game: Game; pos: PositionState }): ReactElement {
  const topColour: Colour = snapshot.boardOrientation === 'w' ? 'b' : 'w';
  const bottomColour: Colour = snapshot.boardOrientation;
  const isLocal = game.setup.kind === 'local';
  const modeTag = isLocal ? 'Two Players' : LEVEL_TITLES[game.setup.level];
  const live = pos.outcome === null;
  return (
    <div className="box scores">
      <div className="spread">
        <span className="tag"><Icon name={isLocal ? 'people' : 'cpu'} />{modeTag}</span>
        <small>Current score</small>
      </div>
      <SeatStrip label={seatLabel(seatForColour(game.setup, topColour))} colour={topColour} points={seatPoints(snapshot, game, topColour)} active={live && pos.turn === topColour} className="seat-top" />
      <div className="rule" />
      <SeatStrip label={seatLabel(seatForColour(game.setup, bottomColour))} colour={bottomColour} points={seatPoints(snapshot, game, bottomColour)} active={live && pos.turn === bottomColour} className="seat-bottom" />
    </div>
  );
}

function PlayRail({ snapshot, controller, game, pos, isResultInspect }: {
  snapshot: ViewSnapshot; controller: GameController; game: Game; pos: PositionState; isResultInspect: boolean;
}): ReactElement {
  const moveNum = Math.floor(game.moves.length / 2) + 1;
  const checkNote = pos.inCheck && !pos.outcome ? ' · Check!' : '';
  return (
    <aside className="rail">
      <ScoreCard snapshot={snapshot} game={game} pos={pos} />
      <div className={`turn ${pos.inCheck && !pos.outcome ? 'warn' : ''}`} role="status">
        <h2>{turnHeading(game, pos)}</h2>
        <small>{colourName(pos.turn)} · Move {moveNum}{checkNote}</small>
      </div>
      <MoveList sanHistory={pos.sanHistory} />
      <PlayTools snapshot={snapshot} controller={controller} game={game} pos={pos} isResultInspect={isResultInspect} />
      {snapshot.hint && <div className="tip" role="status">{snapshot.hint.sentence}</div>}
      {snapshot.statusMessage && (
        <div className={snapshot.search === 'failed' ? 'alert' : 'tip'} role="status">
          <span>{snapshot.statusMessage}</span>
          {snapshot.search === 'failed' && <button type="button" onClick={() => void controller.retryRecovery()}>Retry</button>}
        </div>
      )}
    </aside>
  );
}

function resolvePlayTarget(snapshot: ViewSnapshot): { game: Game; pos: PositionState; isResultInspect: boolean } | null {
  const isResultInspect = snapshot.route.name === 'result';
  const game = isResultInspect ? snapshot.resultGame : snapshot.activeGame;
  if (!game) return null;
  const pos = isResultInspect ? replayMoves(game.initialFen, game.moves) : snapshot.activePosition;
  return pos ? { game, pos, isResultInspect } : null;
}

export function PlayScreen({ snapshot, controller }: { snapshot: ViewSnapshot; controller: GameController }): ReactElement {
  const resolved = resolvePlayTarget(snapshot);
  if (!resolved) return <main className="page"><p>Loading game…</p></main>;
  const { game, pos, isResultInspect } = resolved;
  const lastMove = game.moves[game.moves.length - 1] ?? null;
  return (
    <main className="game">
      <h1 className="sr-only">Chess Nook - Live Game</h1>
      <Board
        position={pos} orientation={snapshot.boardOrientation} selectedSquare={snapshot.selectedSquare}
        lastMove={lastMove} hintMove={snapshot.hint?.move ?? null}
        readOnly={isResultInspect || snapshot.ownership === 'reader'}
        onSquareActivate={(sq) => void controller.selectOrMoveSquare(sq)}
        onDragMove={(from, to) => { void controller.selectOrMoveSquare(from).then(() => controller.selectOrMoveSquare(to)); }}
      />
      <PlayRail snapshot={snapshot} controller={controller} game={game} pos={pos} isResultInspect={isResultInspect} />
    </main>
  );
}
