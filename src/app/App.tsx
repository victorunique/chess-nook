import { useEffect, useSyncExternalStore, type ReactElement } from 'react';
import type { GameController } from '../application/controller';
import type { ViewSnapshot } from '../application/types';
import { Header } from '../ui/components/Header';
import { Modals } from '../ui/components/Modals';
import { ResultModal } from '../ui/components/ResultModal';
import { HistoryScreen } from '../ui/screens/HistoryScreen';
import { HomeScreen } from '../ui/screens/HomeScreen';
import { PlayScreen } from '../ui/screens/PlayScreen';
import { ReplayScreen } from '../ui/screens/ReplayScreen';
import { SettingsScreen } from '../ui/screens/SettingsScreen';
import { CpuSetupScreen, LocalSetupScreen } from '../ui/screens/SetupScreen';

function ScreenRouter({
  snapshot,
  controller,
}: {
  snapshot: ViewSnapshot;
  controller: GameController;
}): ReactElement {
  switch (snapshot.route.name) {
    case 'setupCpu':
      return <CpuSetupScreen snapshot={snapshot} controller={controller} />;
    case 'setupLocal':
      return <LocalSetupScreen snapshot={snapshot} controller={controller} />;
    case 'play':
    case 'result':
      return <PlayScreen snapshot={snapshot} controller={controller} />;
    case 'history':
      return <HistoryScreen snapshot={snapshot} controller={controller} />;
    case 'replay':
      return <ReplayScreen snapshot={snapshot} controller={controller} />;
    case 'settings':
      return <SettingsScreen snapshot={snapshot} controller={controller} />;
    default:
      return <HomeScreen snapshot={snapshot} controller={controller} />;
  }
}

export function App({ controller }: { controller: GameController }): ReactElement {
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);

  useEffect(() => {
    void controller.init();
  }, [controller]);

  const inGame =
    snapshot.route.name === 'play' ||
    snapshot.route.name === 'result' ||
    snapshot.route.name === 'replay';

  return (
    <div id="app" className={inGame ? 'in-game' : ''}>
      <Header controller={controller} />
      {snapshot.bannerError && (
        <div className="alert" role="alert">
          <span>{snapshot.bannerError}</span>
          <button type="button" onClick={() => void controller.retryRecovery()}>Retry</button>
        </div>
      )}
      <ScreenRouter snapshot={snapshot} controller={controller} />
      <Modals snapshot={snapshot} controller={controller} />
      <ResultModal snapshot={snapshot} controller={controller} />
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {snapshot.announcement}
      </div>
    </div>
  );
}
