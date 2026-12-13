import type { Db } from './db.ts';

// A read-through cache for GitHub data, stored in SQLite so it survives
// restarts. Entries are "fresh" for their TTL. After that they are refreshed
// before they are used again; the stale value is only the answer when the
// refresh fails or is slow, and it is kept as a fallback for when GitHub is
// down or the owner's token stops working.

export interface CacheOptions {
  freshMs: number;
  // How long a stale value may still be served. Defaults to 30 days.
  keepMs?: number;
}

export interface Cache {
  get<T>(key: string, opts: CacheOptions, load: () => Promise<T>): Promise<T>;
  drop(key: string): void;
  // Waits for any background refreshes to finish; used by tests.
  idle(): Promise<void>;
}

const DAY = 24 * 60 * 60 * 1000;
// How long a request waits for a stale value to be refreshed before it takes
// the stale one. A widget can wait for two values in a row (the profile, then
// the contribution history), and both together have to stay well within the
// eight seconds a live card waits for its widgets.
const STALE_WAIT_MS = 3000;

export function createCache(db: Db, now: () => number = Date.now, staleWaitMs = STALE_WAIT_MS): Cache {
  const inflight = new Map<string, Promise<unknown>>();

  function refresh<T>(key: string, opts: CacheOptions, load: () => Promise<T>, hasStale: boolean): Promise<T> {
    const running = inflight.get(key);
    if (running) return running as Promise<T>;
    const job = load()
      .then((value) => {
        const t = now();
        db.putCache(key, JSON.stringify(value), t + opts.freshMs, t + Math.max(opts.keepMs ?? 30 * DAY, opts.freshMs));
        return value;
      })
      .finally(() => inflight.delete(key));
    // Without a stale value the error reaches the widget and is handled there.
    // With one, the card looks fine, so the log is the only place this shows up.
    if (hasStale) job.catch((err: Error) => console.error(`Refreshing ${key} failed, older data is shown: ${err.message}`));
    inflight.set(key, job);
    return job;
  }

  return {
    async get<T>(key: string, opts: CacheOptions, load: () => Promise<T>): Promise<T> {
      const row = db.getCache(key);
      const t = now();
      if (row && row.keep_until > t) {
        const value = JSON.parse(row.value) as T;
        if (row.fresh_until > t) return value;
        // Waiting for the refresh keeps a card that is seen only now and then
        // from showing what was fetched when it was last seen, which can be
        // days old. A slow refresh goes on in the background for the next request.
        let timer: NodeJS.Timeout | undefined;
        const slow = new Promise<T>((resolve) => {
          timer = setTimeout(() => resolve(value), staleWaitMs);
        });
        try {
          return await Promise.race([refresh(key, opts, load, true).catch(() => value), slow]);
        } finally {
          clearTimeout(timer);
        }
      }
      return refresh(key, opts, load, false);
    },
    drop(key: string) {
      db.deleteCache(key);
    },
    async idle() {
      while (inflight.size > 0) await Promise.allSettled([...inflight.values()]);
    },
  };
}
