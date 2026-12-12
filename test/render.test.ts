import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_REPO_SETTINGS, newCard, newWidget, withoutAnimation } from '../src/shared/card.ts';
import { THEMES } from '../src/shared/themes.ts';
import { WIDGET_TYPES } from '../src/shared/widgets.ts';
import { createCache } from '../src/server/cache.ts';
import { createDataLoader, type Owner } from '../src/server/data.ts';
import { openDb } from '../src/server/db.ts';
import { createSampleApi, SAMPLE_REPO } from '../src/server/github/sample.ts';
import { renderCard } from '../src/server/render/card.ts';
import { esc, formatDuration, formatNumber, measure, setMeasureFont, truncate, wrap } from '../src/server/render/svg.ts';
import { computeStreaks } from '../src/server/render/widgets.ts';
import { assertWellFormedSvg } from './helpers.ts';

const NOW = Date.parse('2026-12-11T12:00:00Z');
const names = { user: 'Sample Developer', repo: (r: string) => r.split('/')[1]! };

function sampleOwner(): Owner {
  return { userId: 0, login: 'sample-dev', name: 'Sample Developer', api: createSampleApi(NOW), repoSettings: () => DEFAULT_REPO_SETTINGS, onAuthFailure() {} };
}

describe('text helpers', () => {
  it('escapes XML special characters', () => {
    assert.equal(esc(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });

  it('formats numbers, short or in full', () => {
    assert.equal(formatNumber(999, true), '999');
    assert.equal(formatNumber(1234, true), '1.2k');
    assert.equal(formatNumber(1000, true), '1k');
    assert.equal(formatNumber(123_456, true), '123k');
    assert.equal(formatNumber(2_500_000, true), '2.5M');
    assert.equal(formatNumber(1234, false), '1,234');
  });

  it('formats durations', () => {
    assert.equal(formatDuration(42), '42s');
    assert.equal(formatDuration(200), '3m 20s');
    assert.equal(formatDuration(3900), '1h 5m');
  });

  it('truncates and wraps to a width', () => {
    setMeasureFont('sans');
    const t = truncate('a very long repository description that does not fit', 120, 13);
    assert.ok(t.endsWith('…'));
    assert.ok(measure(t, 13) <= 120);
    const lines = wrap('one two three four five six seven eight nine ten eleven twelve', 100, 13, 2);
    assert.equal(lines.length, 2);
    assert.ok(lines[1]!.endsWith('…'));
  });
});

describe('computeStreaks', () => {
  const day = (date: string, count: number) => ({ date, count });

  it('does not break the current streak on a still-empty today', () => {
    const s = computeStreaks([day('2026-01-01', 1), day('2026-01-02', 0), day('2026-01-03', 2), day('2026-01-04', 1), day('2026-01-05', 0)]);
    assert.equal(s.current.length, 2);
    assert.equal(s.current.start, '2026-01-03');
    assert.equal(s.current.end, '2026-01-04');
  });

  it('ends the current streak after a missed day', () => {
    const s = computeStreaks([day('2026-01-01', 3), day('2026-01-02', 0), day('2026-01-03', 0)]);
    assert.equal(s.current.length, 0);
    assert.equal(s.longest.length, 1);
    assert.equal(s.total, 3);
  });

  it('finds the longest streak', () => {
    const s = computeStreaks([day('2026-01-01', 1), day('2026-01-02', 1), day('2026-01-03', 1), day('2026-01-04', 0), day('2026-01-05', 1)]);
    assert.deepEqual(s.longest, { length: 3, start: '2026-01-01', end: '2026-01-03' });
    assert.equal(s.first, '2026-01-01');
  });
});

describe('renderCard', () => {
  const loader = createDataLoader(createCache(openDb(':memory:')), { dataTtlMinutes: 60, locMaxRepoMb: 300 });

  for (const type of WIDGET_TYPES) {
    it(`renders ${type} as a well-formed SVG in every theme`, async () => {
      const card = newCard([newWidget(type, SAMPLE_REPO, 'w')]);
      const data = await loader.loadCard(sampleOwner(), card, 5000);
      assert.ok(data.get('w')?.ok, `data for ${type} loaded`);
      for (const theme of THEMES) {
        const svg = renderCard({ ...card, theme: theme.id }, data, { names, now: NOW });
        assertWellFormedSvg(svg);
        assert.match(svg, /^<svg [^>]*width="495" height="\d+"/);
      }
    });
  }

  it('lays out a multi-column card with panels and a title', async () => {
    const card = newCard(
      [{ ...newWidget('profile-header', undefined, 'a'), span: 2 }, newWidget('profile-stats', undefined, 'b'), newWidget('top-languages', undefined, 'c')],
      { columns: 2, width: 1000, title: 'Hello', gradient: true },
    );
    const svg = renderCard(card, await loader.loadCard(sampleOwner(), card, 5000), { names, now: NOW });
    assertWellFormedSvg(svg);
    assert.match(svg, /linearGradient id="gs-bg"/);
    assert.equal((svg.match(/stroke-opacity="0.7"/g) ?? []).length, 3, 'one panel per widget');
    assert.match(svg, />Hello</);
  });

  it('escapes text from users and GitHub', () => {
    const evil = '</text><script>alert(1)</script>&';
    const card = newCard([{ ...newWidget('text', undefined, 'w'), title: evil, options: { ...newWidget('text').options, text: evil } }], { name: evil, title: evil });
    const svg = renderCard(card, new Map([['w', { ok: true, data: {} }]]), { names, now: NOW });
    assertWellFormedSvg(svg);
    assert.doesNotMatch(svg, /<script/);
  });

  it('shows placeholders for widgets whose data is missing', () => {
    const card = newCard([newWidget('repo-commits', 'a/b', 'w'), newWidget('repo-loc', 'a/b', 'x')]);
    const svg = renderCard(card, new Map([['w', { ok: false, state: 'pending', message: 'GitHub is still preparing these statistics.' }]]), { names, now: NOW });
    assertWellFormedSvg(svg);
    assert.match(svg, /still preparing/);
    assert.match(svg, /Still loading/);
  });

  it('fades the title and widgets in one after another, unless turned off', () => {
    const data = new Map([['a', { ok: true as const, data: {} }], ['b', { ok: true as const, data: {} }]]);
    const card = newCard([newWidget('text', undefined, 'a'), newWidget('text', undefined, 'b')], { title: 'Hi' });
    const svg = renderCard(card, data, { names });
    assertWellFormedSvg(svg);
    assert.match(svg, /prefers-reduced-motion/);
    assert.equal((svg.match(/class="gs-in"/g) ?? []).length, 3, 'title and two widgets');
    assert.match(svg, /animation-delay:90ms[\s\S]*animation-delay:180ms/);
    const still = withoutAnimation(svg);
    assertWellFormedSvg(still);
    assert.doesNotMatch(still, /<style/);
    const off = renderCard({ ...card, animate: false }, data, { names });
    assert.doesNotMatch(off, /gs-in|<style/);
  });

  it('scales widgets by the card text size unless a widget sets its own', async () => {
    const height = (svg: string) => Number(/height="(\d+)"/.exec(svg)![1]);
    const card = newCard([newWidget('profile-stats', undefined, 'a'), newWidget('top-languages', undefined, 'b')]);
    const data = await loader.loadCard(sampleOwner(), card, 5000);
    const normal = renderCard(card, data, { names, now: NOW });
    assert.doesNotMatch(normal, /scale\(/);
    const larger = renderCard({ ...card, textSize: 125 }, data, { names, now: NOW });
    assertWellFormedSvg(larger);
    assert.equal((larger.match(/transform="scale\(1\.25\)"/g) ?? []).length, 2);
    assert.ok(height(larger) > height(normal), 'larger text makes the card taller');
    const own = { ...card, textSize: 125, widgets: [{ ...card.widgets[0]!, textSize: 100 }, card.widgets[1]!] };
    const mixed = renderCard(own, data, { names, now: NOW });
    assert.equal((mixed.match(/transform="scale\(1\.25\)"/g) ?? []).length, 1, 'the widget with its own size is not scaled');
  });

  it('adds the credit line unless the card turns it off', () => {
    const data = new Map([['w', { ok: true as const, data: {} }]]);
    const card = newCard([newWidget('text', undefined, 'w')]);
    const withCredit = renderCard(card, data, { names, credit: 'readme.cards' });
    assertWellFormedSvg(withCredit);
    assert.match(withCredit, />Made with readme\.cards</);
    const without = renderCard({ ...card, credit: false }, data, { names, credit: 'readme.cards' });
    assert.doesNotMatch(without, /Made with/);
    const height = (svg: string) => Number(/height="(\d+)"/.exec(svg)![1]);
    assert.ok(height(withCredit) > height(without), 'the credit line adds height');
  });

  it('leaves out the description line of a repository without one', () => {
    const repo = { fullName: 'a/b', name: 'b', description: null, isFork: false, isArchived: false, stars: 1, forks: 0, pushedAt: '2026-01-01T00:00:00Z', primaryLanguage: { name: 'Rust', color: '#dea584' }, languages: [], owned: true };
    const card = newCard([newWidget('top-repos', undefined, 'w')]);
    const svg = renderCard(card, new Map([['w', { ok: true as const, data: { repos: [repo] } }]]), { names, now: NOW });
    assertWellFormedSvg(svg);
    assert.doesNotMatch(svg, /No description/);
    assert.match(svg, />Rust</);
  });

  it('lets a theme from the URL replace the card colours', () => {
    const card = newCard([newWidget('text', undefined, 'w')], { theme: 'dracula', colors: { bg: '#123456' } });
    const data = new Map([['w', { ok: true as const, data: {} }]]);
    assert.match(renderCard(card, data, { names }), /fill="#123456"/);
    const light = renderCard(card, data, { names, themeOverride: 'github-light' });
    assert.match(light, /fill="#ffffff"/);
    assert.doesNotMatch(light, /#123456/);
  });
});
