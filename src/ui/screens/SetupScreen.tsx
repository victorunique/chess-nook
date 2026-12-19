import type { ReactElement } from 'react';
import type { GameController } from '../../application/controller';
import type { ViewSnapshot } from '../../application/types';
import { LEVEL_DESCRIPTIONS, LEVEL_TITLES } from '../../content/en-GB/strings';
import type { Level } from '../../domain/types';

const LEVELS: readonly Level[] = ['easy', 'medium', 'hard'];

function CpuColourNote({ colour }: { colour: 'w' | 'b' | 'random' }): ReactElement {
  if (colour === 'b') return <p className="note" aria-live="polite">White moves first. The computer moves first.</p>;
  if (colour === 'random') return <p className="note" aria-live="polite">White moves first. We’ll choose a side for you.</p>;
  return <p className="note" aria-live="polite">White moves first.</p>;
}

function CpuDifficultyField({ level, onChange }: { level: Level; onChange: (lv: Level) => void }): ReactElement {
  return (
    <fieldset>
      <legend>Difficulty</legend>
      <div className="opts" role="radiogroup" aria-label="Difficulty">
        {LEVELS.map((lv) => (
          <button key={lv} type="button" role="radio" aria-checked={level === lv} className={level === lv ? 'on' : ''} onClick={() => onChange(lv)}>
            {LEVEL_TITLES[lv]}
          </button>
        ))}
      </div>
      <p className="note" aria-live="polite">{LEVEL_DESCRIPTIONS[level]}</p>
    </fieldset>
  );
}

function CpuColourField({ colour, onChange }: { colour: 'w' | 'b' | 'random'; onChange: (c: 'w' | 'b' | 'random') => void }): ReactElement {
  return (
    <fieldset>
      <legend>Your colour</legend>
      <div className="opts" role="radiogroup" aria-label="Your colour">
        <button type="button" role="radio" aria-checked={colour === 'w'} className={colour === 'w' ? 'on' : ''} onClick={() => onChange('w')}><span className="sw" aria-hidden="true" /> White</button>
        <button type="button" role="radio" aria-checked={colour === 'b'} className={colour === 'b' ? 'on' : ''} onClick={() => onChange('b')}><span className="sw b" aria-hidden="true" /> Black</button>
        <button type="button" role="radio" aria-checked={colour === 'random'} className={colour === 'random' ? 'on' : ''} onClick={() => onChange('random')}><span className="sw r" aria-hidden="true" /> Random</button>
      </div>
      <CpuColourNote colour={colour} />
    </fieldset>
  );
}

export function CpuSetupScreen({ snapshot, controller }: { snapshot: ViewSnapshot; controller: GameController }): ReactElement {
  const { level, colour } = snapshot.cpuDraft;
  const loading = snapshot.search === 'loading';
  return (
    <main className="shell setup">
      <div className="panel stack">
        <h1>Play Computer</h1>
        <CpuDifficultyField level={level} onChange={(lv) => controller.setCpuDraft({ level: lv })} />
        <CpuColourField colour={colour} onChange={(c) => controller.setCpuDraft({ colour: c })} />
        {snapshot.statusMessage && <div className="tip" role="status">{snapshot.statusMessage}</div>}
        <div className="actions">
          <button type="button" className="secondary" onClick={() => controller.navigate({ name: 'home' })}>Cancel</button>
          <button type="button" className="primary" disabled={loading} onClick={() => void controller.requestStartCpu()}>
            {loading ? 'Preparing…' : 'Start Game'}
          </button>
        </div>
      </div>
      <img className="art" src="/assets/art/window-seat.webp" alt="" />
    </main>
  );
}

function LocalColourField({ p1Colour, onChange }: { p1Colour: 'w' | 'b'; onChange: (c: 'w' | 'b') => void }): ReactElement {
  return (
    <fieldset>
      <legend>Player 1’s colour</legend>
      <div className="opts opts-2" role="radiogroup" aria-label="Player 1’s colour">
        <button type="button" role="radio" aria-checked={p1Colour === 'w'} className={p1Colour === 'w' ? 'on' : ''} onClick={() => onChange('w')}><span className="sw" aria-hidden="true" /> White</button>
        <button type="button" role="radio" aria-checked={p1Colour === 'b'} className={p1Colour === 'b' ? 'on' : ''} onClick={() => onChange('b')}><span className="sw b" aria-hidden="true" /> Black</button>
      </div>
      <p className="note" aria-live="polite">
        {p1Colour === 'w' ? 'White moves first. Player 2 plays Black.' : 'White moves first. Player 2 starts.'}
      </p>
    </fieldset>
  );
}

export function LocalSetupScreen({ snapshot, controller }: { snapshot: ViewSnapshot; controller: GameController }): ReactElement {
  const { p1Colour, autoFlip } = snapshot.localDraft;
  return (
    <main className="shell setup">
      <div className="panel stack">
        <h1>Two Players</h1>
        <p>Take turns on this device.</p>
        <LocalColourField p1Colour={p1Colour} onChange={(c) => controller.setLocalDraft({ p1Colour: c })} />
        <div className="spread">
          <div><strong>Auto-flip board</strong><p><small>Turn the board after each move.</small></p></div>
          <button type="button" role="switch" aria-checked={autoFlip} className={autoFlip ? 'switch on' : 'switch'} onClick={() => controller.setLocalDraft({ autoFlip: !autoFlip })}>
            {autoFlip ? 'On' : 'Off'}
          </button>
        </div>
        <div className="actions">
          <button type="button" className="secondary" onClick={() => controller.navigate({ name: 'home' })}>Cancel</button>
          <button type="button" className="primary" onClick={() => void controller.requestStartLocal()}>Start Game</button>
        </div>
      </div>
      <img className="art" src="/assets/art/window-seat.webp" alt="" />
    </main>
  );
}
