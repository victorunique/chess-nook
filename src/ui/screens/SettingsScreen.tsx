import type { ReactElement } from 'react';
import type { GameController } from '../../application/controller';
import type { ViewSnapshot } from '../../application/types';
import { COPY, scopeLabel } from '../../content/en-GB/strings';
import { deriveScope } from '../../domain/scoring';
import type { Scope } from '../../domain/types';
import { Icon } from '../components/Icon';

const SCOPES: readonly Scope[] = ['local', 'cpu:easy', 'cpu:medium', 'cpu:hard'];

function ToggleRow({ title, subtitle, checked, onToggle }: {
  title: string; subtitle: string; checked: boolean; onToggle: () => void;
}): ReactElement {
  return (
    <div className="spread">
      <div><strong>{title}</strong><p><small>{subtitle}</small></p></div>
      <button type="button" role="switch" aria-checked={checked} className={checked ? 'switch on' : 'switch'} onClick={onToggle}>
        {checked ? 'On' : 'Off'}
      </button>
    </div>
  );
}

function ScoresDataPanel({ activeScope, controller }: { activeScope: Scope | null; controller: GameController }): ReactElement {
  return (
    <section className="panel stack">
      <h2>Scores &amp; Local Data</h2>
      <div className="filters">
        {SCOPES.map((sc) => (
          <button key={sc} type="button" className="secondary" disabled={activeScope === sc} onClick={() => controller.openModal({ kind: 'resetScore', scope: sc })}>
            Reset {scopeLabel(sc)}
          </button>
        ))}
      </div>
      <div className="rule" />
      <p>{COPY.privacyNotice}</p>
      <div><button type="button" className="delete" onClick={() => controller.openModal({ kind: 'clearData' })}>Clear Game Data</button></div>
    </section>
  );
}

function SettingsHeader({ hasActiveGame, controller }: { hasActiveGame: boolean; controller: GameController }): ReactElement {
  return (
    <div className="spread">
      <h1>Settings</h1>
      {hasActiveGame ? (
        <button type="button" className="primary" onClick={() => controller.navigate({ name: 'play' })}><Icon name="left" />Back to Game</button>
      ) : (
        <button type="button" className="secondary" onClick={() => controller.navigate({ name: 'home' })}><Icon name="left" />Home</button>
      )}
    </div>
  );
}

function PrivacyLicencePanel(): ReactElement {
  return (
    <section className="panel stack">
      <h2>Privacy &amp; Open-Source Licences</h2>
      <p>No accounts, ads, analytics, or external requests. Your games never leave this browser.</p>
      <p>
        <small>
          Build {__BUILD_ID__} ({__BUILD_DATE__}) ·{' '}
          <a href="/licences/THIRD-PARTY-NOTICES.txt" target="_blank" rel="noreferrer">Third-Party Notices</a> ·{' '}
          <a href="/licences/STOCKFISH-GPL-3.0.txt" target="_blank" rel="noreferrer">Stockfish GPL-3.0</a>
        </small>
      </p>
    </section>
  );
}

export function SettingsScreen({ snapshot, controller }: { snapshot: ViewSnapshot; controller: GameController }): ReactElement {
  const { preferences, activeGame, activePosition } = snapshot;
  const activeScope = activeGame ? deriveScope(activeGame.setup) : null;
  const hasActiveGame = Boolean(activeGame && activePosition);
  return (
    <main className="page stack">
      <SettingsHeader hasActiveGame={hasActiveGame} controller={controller} />
      <section className="panel stack">
        <h2>Sound &amp; Board</h2>
        <ToggleRow title="Board sounds" subtitle="Play a soft tap when pieces move." checked={preferences.soundEnabled} onToggle={() => void controller.updatePreferences({ soundEnabled: !preferences.soundEnabled })} />
        <div className="rule" />
        <ToggleRow title="Auto-flip board (Two Players)" subtitle="Turn the board after each move when passing the device." checked={preferences.localAutoFlip} onToggle={() => void controller.updatePreferences({ localAutoFlip: !preferences.localAutoFlip })} />
      </section>
      <ScoresDataPanel activeScope={activeScope} controller={controller} />
      <PrivacyLicencePanel />
      {hasActiveGame && (
        <div><button type="button" className="primary" onClick={() => controller.navigate({ name: 'play' })}><Icon name="left" />Back to Game</button></div>
      )}
    </main>
  );
}
