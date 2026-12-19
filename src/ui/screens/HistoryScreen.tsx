import type { ReactElement } from 'react';
import type { HistoryFilter } from '../../adapters/storage/repository';
import type { GameController } from '../../application/controller';
import type { ViewSnapshot } from '../../application/types';
import { COPY, formatOutcomeHeadline, scopeLabel } from '../../content/en-GB/strings';
import { formatBoardResult } from '../../domain/scoring';
import type { Finished } from '../../domain/types';
import { Icon } from '../components/Icon';

const FILTERS: readonly { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'local', label: 'Two Players' },
  { id: 'cpu:easy', label: 'Easy' },
  { id: 'cpu:medium', label: 'Medium' },
  { id: 'cpu:hard', label: 'Hard' },
];

function formatDate(ts: number): string {
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(ts);
}

function HistoryList({ items, loading, onOpen }: {
  items: readonly Finished[]; loading: boolean; onOpen: (id: string) => void;
}): ReactElement {
  if (items.length === 0 && !loading) return <div className="panel"><p>{COPY.emptyHistory}</p></div>;
  return (
    <div className="stack">
      {items.map((g) => (
        <button key={g.id} type="button" className="gamecard" onClick={() => onOpen(g.id)}>
          <span>
            <strong>{formatOutcomeHeadline(g.outcome, g.setup)}</strong>
            <small>{scopeLabel(g.scope)} · {formatDate(g.finishedAt)} · {g.moves.length} plies</small>
          </span>
          <strong>{formatBoardResult(g.outcome)}</strong>
          <Icon name="right" />
        </button>
      ))}
    </div>
  );
}

function HistoryHeader({ hasActiveGame, controller }: { hasActiveGame: boolean; controller: GameController }): ReactElement {
  return (
    <div className="spread">
      <h1>History</h1>
      <div className="row">
        {hasActiveGame && (
          <button type="button" className="primary" onClick={() => controller.navigate({ name: 'play' })}>
            <Icon name="left" />Back to Game
          </button>
        )}
        <button type="button" className="secondary" onClick={() => controller.openModal({ kind: 'clearData' })}>
          <Icon name="trash" />Clear Game Data
        </button>
      </div>
    </div>
  );
}

export function HistoryScreen({ snapshot, controller }: { snapshot: ViewSnapshot; controller: GameController }): ReactElement {
  const { filter, items, hasMore, loading } = snapshot.history;
  const hasActiveGame = Boolean(snapshot.activeGame && snapshot.activePosition);
  return (
    <main className="page stack">
      <HistoryHeader hasActiveGame={hasActiveGame} controller={controller} />
      <p><small>{COPY.privacyNotice}</small></p>
      <div className="filters" role="group" aria-label="Filter games">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className={filter === f.id ? 'filter on' : 'filter'} aria-pressed={filter === f.id} onClick={() => void controller.setHistoryFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      <HistoryList items={items} loading={loading} onOpen={(id) => controller.navigate({ name: 'replay', id })} />
      {hasMore && (
        <button type="button" className="secondary" disabled={loading} onClick={() => void controller.loadMoreHistory()}>
          {loading ? 'Loading…' : 'Load More'}
        </button>
      )}
    </main>
  );
}
