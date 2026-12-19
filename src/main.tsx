import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createSoundPlayer } from './adapters/browser/audio';
import { createTabCoordinator } from './adapters/browser/ownership';
import { createStockfishEngine } from './adapters/engine/stockfishWorker';
import { createIndexedDbRepository, type GameRepository } from './adapters/storage/repository';
import { createGameController } from './application/controller';
import { App } from './app/App';
import './ui/styles/tokens.css';
import './ui/styles/app.css';

async function bootstrap(): Promise<void> {
  let repository: GameRepository | null = null;
  try {
    repository = await createIndexedDbRepository();
  } catch {
    repository = null;
  }
  const controller = createGameController({
    repository,
    engine: createStockfishEngine(),
    tabs: createTabCoordinator(),
    sound: createSoundPlayer(),
  });
  const rootEl = document.getElementById('root');
  if (!rootEl) return;
  createRoot(rootEl).render(
    <StrictMode>
      <App controller={controller} />
    </StrictMode>,
  );
}

void bootstrap();
