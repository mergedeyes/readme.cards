import type { Db } from './db.ts';

// A read-through cache for GitHub data, stored in SQLite so it survives
// restarts. Entries are "fresh" for their TTL; after that the stale value is
// still served while a refresh runs in the background, and it is kept as a
// fallback for when GitHub is down or the owner's token stops working.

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

export function createCache(db: Db, now: () => number = Date.now): Cache {
  const inflight = new Map<string, Promise<unknown>>();

  function refresh<T>(key: string, opts: CacheOptions, load: () => Promise<T>): Promise<T> {
    const running = inflight.get(key);
    if (running) return running as Promise<T>;
    const job = load()
      .then((value) => {
        const t = now();
        db.putCache(key, JSON.stringify(value), t + opts.freshMs, t + Math.max(opts.keepMs ?? 30 * DAY, opts.freshMs));
        return value;
      })
      .finally(() => inflight.delete(key));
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
        // Refresh in the background; errors there are ignored on purpose because
        // the stale value is still a good answer.
        refresh(key, opts, load).catch(() => {});
        return value;
      }
      return refresh(key, opts, load);
    },
    drop(key: string) {
      db.deleteCache(key);
    },
    async idle() {
      while (inflight.size > 0) await Promise.allSettled([...inflight.values()]);
    },
  };
}
