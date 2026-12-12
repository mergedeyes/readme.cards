import type { SiteStats } from '../shared/api.ts';
import type { Db } from './db.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
export const STATS_DAYS = 30;
// The page is public, so the numbers are worked out at most this often.
const CACHE_MS = 5 * 60 * 1000;

function sortedCounts(counts: Map<string, number>): { id: string; count: number }[] {
  return [...counts].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}

export function computeSiteStats(db: Db, now = Date.now()): SiteStats {
  // Whole UTC days: today and the 29 before it.
  const today = Math.floor(now / DAY_MS) * DAY_MS;
  const since = today - (STATS_DAYS - 1) * DAY_MS;
  const perDay = db.newPerDay(since);
  const users = new Map(perDay.users.map((r) => [r.day, r.n]));
  const cards = new Map(perDay.cards.map((r) => [r.day, r.n]));
  const daily = Array.from({ length: STATS_DAYS }, (_, i) => {
    const day = new Date(since + i * DAY_MS).toISOString().slice(0, 10);
    return { day, users: users.get(day) ?? 0, cards: cards.get(day) ?? 0 };
  });

  const widgets = new Map<string, number>();
  const themes = new Map<string, number>();
  const fonts = new Map<string, number>();
  let widgetTotal = 0;
  for (const raw of db.cardConfigs()) {
    // Stored configs passed validation when they were saved; a broken row is skipped.
    let config: { theme?: unknown; font?: unknown; widgets?: unknown };
    try {
      config = JSON.parse(raw);
    } catch {
      continue;
    }
    if (typeof config.theme === 'string') themes.set(config.theme, (themes.get(config.theme) ?? 0) + 1);
    if (typeof config.font === 'string') fonts.set(config.font, (fonts.get(config.font) ?? 0) + 1);
    for (const w of Array.isArray(config.widgets) ? config.widgets : []) {
      const type = (w as { type?: unknown })?.type;
      if (typeof type !== 'string') continue;
      widgets.set(type, (widgets.get(type) ?? 0) + 1);
      widgetTotal++;
    }
  }

  return {
    generatedAt: now,
    totals: { ...db.siteCounts(), widgets: widgetTotal },
    daily,
    widgets: sortedCounts(widgets),
    themes: sortedCounts(themes),
    fonts: sortedCounts(fonts),
    activity: {
      active7: db.activeUsers(now - 7 * DAY_MS),
      active30: db.activeUsers(now - 30 * DAY_MS),
      sessions: db.openSessions(),
      cardsEdited7: db.cardsEditedSince(now - 7 * DAY_MS),
    },
  };
}

export function createSiteStats(db: Db, clock: () => number = Date.now): () => SiteStats {
  let cached: SiteStats | null = null;
  return () => {
    const now = clock();
    if (!cached || now - cached.generatedAt >= CACHE_MS) cached = computeSiteStats(db, now);
    return cached;
  };
}
