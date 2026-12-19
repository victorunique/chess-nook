import type { ReactElement } from 'react';
import type { GameController } from '../../application/controller';
import type { ViewSnapshot } from '../../application/types';
import { colourName, COPY, LEVEL_TITLES, seatLabel } from '../../content/en-GB/strings';
import { seatForColour } from '../../domain/scoring';
import { Icon } from '../components/Icon';

function resumeSubtitle(snapshot: ViewSnapshot): string {
  const game = snapshot.activeGame;
  const pos = snapshot.activePosition;
  if (!game || !pos) return '';
  const mode = game.setup.kind === 'local' ? 'Two Players' : `Computer · ${LEVEL_TITLES[game.setup.level]}`;
  const moveNum = Math.floor(game.moves.length / 2) + 1;
  const mover = seatLabel(seatForColour(game.setup, pos.turn));
  return `${mode} · Move ${moveNum} · ${mover} (${colourName(pos.turn)})`;
}

function ModeButtons({ snapshot, controller }: { snapshot: ViewSnapshot; controller: GameController }): ReactElement {
  const hasResume = Boolean(snapshot.activeGame && snapshot.activePosition);
  return (
    <div className="playlist">
      {hasResume && (
        <button type="button" className="choice primary" onClick={() => controller.navigate({ name: 'play' })}>
          <Icon name="next" />
          <span className="choice-meta"><strong>Resume Game</strong><small>{resumeSubtitle(snapshot)}</small></span>
          <Icon name="right" className="icon trail" />
        </button>
      )}
      <button type="button" className={hasResume ? 'choice' : 'choice primary'} onClick={() => controller.navigate({ name: 'setupCpu' })}>
        <Icon name="cpu" /><span>Play Computer</span><Icon name="right" className="icon trail" />
      </button>
      <button type="button" className="choice" onClick={() => controller.navigate({ name: 'setupLocal' })}>
        <Icon name="people" /><span>Two Players</span><Icon name="right" className="icon trail" />
      </button>
    </div>
  );
}

export function HomeScreen({ snapshot, controller }: { snapshot: ViewSnapshot; controller: GameController }): ReactElement {
  return (
    <main className="shell">
      <div className="welcome">
        <h1>A little time<br />for <span>chess.</span></h1>
        <p>{COPY.tagline}</p>
        <ModeButtons snapshot={snapshot} controller={controller} />
      </div>
      <img className="art" src="/assets/art/window-seat.webp" alt="" />
    </main>
  );
}
