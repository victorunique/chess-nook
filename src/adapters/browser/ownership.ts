export type SyncNotification = Readonly<{
  epoch: string;
  dataVersion: number;
  kind: string;
}>;

export interface TabCoordinator {
  acquire(onAcquired: () => Promise<void>, onLost: () => void): Promise<boolean>;
  release(): void;
  broadcast(note: SyncNotification): void;
  subscribe(listener: (note: SyncNotification) => void): () => void;
  dispose(): void;
}

const LOCK_NAME = 'chess-nook:writer';
const CHANNEL_NAME = 'chess-nook:sync';
const STORAGE_KEY = 'chess-nook:sync-event';

function parseNote(raw: unknown): SyncNotification | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj['epoch'] === 'string' &&
    typeof obj['dataVersion'] === 'number' &&
    typeof obj['kind'] === 'string'
  ) {
    return { epoch: obj['epoch'], dataVersion: obj['dataVersion'], kind: obj['kind'] };
  }
  return null;
}

function tryWebLockAcquire(
  onHold: (releaseFn: () => void) => Promise<void>,
): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.locks) {
    return Promise.resolve(false);
  }
  return new Promise<boolean>((resolveAcquire) => {
    void navigator.locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => {
      if (!lock) {
        resolveAcquire(false);
        return;
      }
      await new Promise<void>((releaseLock) => {
        void onHold(releaseLock).then(
          () => resolveAcquire(true),
          () => {
            releaseLock();
            resolveAcquire(false);
          },
        );
      });
    });
  });
}

function broadcastNote(channel: BroadcastChannel | null, note: SyncNotification): void {
  if (channel) {
    channel.postMessage(note);
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...note, nonce: Date.now() }));
  } catch {
    // Storage event fallback is best-effort only.
  }
}

function attachSyncListeners(
  channel: BroadcastChannel | null,
  notify: (raw: unknown) => void,
): () => void {
  if (channel) {
    channel.onmessage = (ev) => notify(ev.data);
  }
  const onStorage = (ev: StorageEvent): void => {
    if (ev.key === STORAGE_KEY && ev.newValue) {
      try {
        notify(JSON.parse(ev.newValue));
      } catch {
        // Ignore malformed cross-tab storage payloads.
      }
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    channel?.close();
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

async function acquireLockSlot(
  holder: { release: (() => void) | null },
  onAcquired: () => Promise<void>,
  onLost: () => void,
): Promise<boolean> {
  if (holder.release) return true;
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return tryWebLockAcquire(async (releaseFn) => {
      holder.release = () => {
        holder.release = null;
        releaseFn();
        onLost();
      };
      await onAcquired();
    });
  }
  await onAcquired();
  return true;
}

export function createTabCoordinator(): TabCoordinator {
  const listeners = new Set<(note: SyncNotification) => void>();
  const holder: { release: (() => void) | null } = { release: null };
  const channel =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
  const detach = attachSyncListeners(channel, (raw) => {
    const parsed = parseNote(raw);
    if (parsed) listeners.forEach((fn) => fn(parsed));
  });
  const release = (): void => {
    const fn = holder.release;
    holder.release = null;
    fn?.();
  };
  return {
    acquire: (onAcquired, onLost) => acquireLockSlot(holder, onAcquired, onLost),
    release,
    broadcast: (note) => broadcastNote(channel, note),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose(): void {
      release();
      detach();
      listeners.clear();
    },
  };
}
