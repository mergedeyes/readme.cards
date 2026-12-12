import { THEMES } from '../shared/themes.ts';

// Clears changed cards from the bunny.net CDN, so a saved card shows up without
// waiting for the CDN's copy to expire. GitHub's image proxy keeps its own copy
// for CARD_CACHE_SECONDS; that one cannot be cleared from here.

export interface CdnPurger {
  // Starts clearing the given cards and returns at once. Failures are logged:
  // the change is saved either way, the CDN copy just expires later.
  purgeCards(ids: string[]): void;
}

export const noPurge: CdnPurger = { purgeCards() {} };

const PURGE_URL = 'https://api.bunny.net/purge';
// Requests in flight at once, so deleting an account with many cards does not
// send thousands of requests at the same moment.
const CONCURRENCY = 4;

/**
 * Every address a card is handed out under: the plain link and one per theme
 * (`?theme=`), which the CDN caches separately. bunny.net does not document a
 * wildcard for query strings, so each one is cleared on its own.
 */
export function cardUrls(baseUrl: string, id: string): string[] {
  const plain = `${baseUrl}/c/${id}.svg`;
  return [plain, ...THEMES.map((t) => `${plain}?theme=${t.id}`)];
}

export function createBunnyPurger(opts: { apiKey: string; baseUrl: string; fetch?: typeof fetch }): CdnPurger {
  if (!opts.apiKey) return noPurge;
  const send = opts.fetch ?? fetch;
  const queue: string[] = [];
  let running = 0;
  // One message per failure kind and burst, not one per address.
  let lastError = '';

  const next = () => {
    while (running < CONCURRENCY && queue.length) {
      const url = queue.shift()!;
      running++;
      send(`${PURGE_URL}?url=${encodeURIComponent(url)}&async=true`, { method: 'POST', headers: { AccessKey: opts.apiKey } })
        .then((res) => {
          if (!res.ok) throw new Error(`bunny.net answered HTTP ${res.status}`);
        })
        .catch((err: Error) => {
          if (err.message !== lastError) console.error(`Clearing a card from the CDN failed: ${err.message}`);
          lastError = err.message;
        })
        .finally(() => {
          running--;
          if (!queue.length && !running) lastError = '';
          next();
        });
    }
  };

  return {
    purgeCards(ids) {
      for (const id of ids) queue.push(...cardUrls(opts.baseUrl, id));
      next();
    },
  };
}
