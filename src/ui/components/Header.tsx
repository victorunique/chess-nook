import type { ReactElement } from 'react';
import type { GameController } from '../../application/controller';
import { Icon } from './Icon';

function NavLinks({ controller }: { controller: GameController }): ReactElement {
  return (
    <nav className="nav" aria-label="Main navigation">
      <button type="button" onClick={() => controller.openModal({ kind: 'help' })} aria-label="How to Play">
        <Icon name="book" /><span>How to Play</span>
      </button>
      <button type="button" onClick={() => controller.navigate({ name: 'history' })} aria-label="History">
        <Icon name="history" /><span>History</span>
      </button>
      <button type="button" className="settings-btn" onClick={() => controller.navigate({ name: 'settings' })} aria-label="Settings">
        <Icon name="settings" />
      </button>
    </nav>
  );
}

export function Header({ controller }: { controller: GameController }): ReactElement {
  return (
    <header className="top">
      <button type="button" className="logo" onClick={() => controller.navigate({ name: 'home' })} aria-label="Chess Nook Home">
        <img src="/assets/brand/mark.svg" alt="" aria-hidden="true" />
        <span>Chess Nook</span>
      </button>
      <NavLinks controller={controller} />
    </header>
  );
}
