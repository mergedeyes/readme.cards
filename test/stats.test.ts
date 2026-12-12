import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { newCard, newWidget } from '../src/shared/card.ts';
import { openDb } from '../src/server/db.ts';
import { renderSiteCard } from '../src/server/render/site.ts';
import { computeSiteStats, createSiteStats, STATS_DAYS } from '../src/server/stats.ts';
import { assertWellFormedSvg } from './helpers.ts';

function seeded() {
  const db = openDb(':memory:');
  for (const id of [1, 2]) db.upsertUser({ id, login: `u${id}`, name: null, avatarUrl: '', token: 'x' });
  db.insertCards(1, [
    { id: 'a', config: newCard([newWidget('profile-stats'), newWidget('streak')], { theme: 'nord', font: 'mono' }) },
    { id: 'b', config: newCard([newWidget('streak')], { theme: 'nord' }) },
  ]);
  db.insertCards(2, [{ id: 'c', config: newCard([newWidget('text')]) }]);
  db.createSession('s1', 1, 60_000);
  return db;
}

describe('site stats', () => {
  it('counts users, cards, widgets, themes and fonts', () => {
    const stats = computeSiteStats(seeded());
    assert.deepEqual(stats.totals, { users: 2, cards: 3, widgets: 4 });
    assert.deepEqual(stats.widgets[0], { id: 'streak', count: 2 });
    assert.deepEqual(stats.themes, [
      { id: 'nord', count: 2 },
      { id: 'github-dark', count: 1 },
    ]);
    assert.deepEqual(stats.fonts, [
      { id: 'sans', count: 2 },
      { id: 'mono', count: 1 },
    ]);
    assert.deepEqual(stats.activity, { active7: 2, active30: 2, sessions: 1, cardsEdited7: 3 });
  });

  it('lists the last 30 UTC days with today last', () => {
    const now = Date.now();
    const stats = computeSiteStats(seeded(), now);
    assert.equal(stats.daily.length, STATS_DAYS);
    assert.equal(stats.daily.at(-1)!.day, new Date(now).toISOString().slice(0, 10));
    assert.deepEqual(stats.daily.at(-1), { day: stats.daily.at(-1)!.day, users: 2, cards: 3 });
    assert.equal(stats.daily[0]!.cards, 0);
  });

  it('works out the numbers again only after five minutes', () => {
    const db = seeded();
    let t = Date.now();
    const stats = createSiteStats(db, () => t);
    assert.equal(stats().totals.users, 2);
    db.upsertUser({ id: 3, login: 'u3', name: null, avatarUrl: '', token: 'x' });
    t += 60_000;
    assert.equal(stats().totals.users, 2, 'still the cached numbers');
    t += 5 * 60_000;
    assert.equal(stats().totals.users, 3);
  });

  it('draws the stats card in any theme', () => {
    const stats = computeSiteStats(seeded());
    for (const themeOverride of [undefined, 'github-light']) {
      const svg = renderSiteCard(stats, { themeOverride, credit: 'readme.cards' });
      assertWellFormedSvg(svg);
      assert.match(svg, />README\.cards in numbers</);
      assert.match(svg, />Users</);
      assert.match(svg, /Made with readme\.cards/);
    }
  });
});
