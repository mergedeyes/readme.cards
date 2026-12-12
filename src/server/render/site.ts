import { newCard, newWidget } from '../../shared/card.ts';
import type { SiteStats } from '../../shared/api.ts';
import { axisLabels, barChart, text, type RenderCtx, type Rendered } from './charts.ts';
import { formatNumber } from './svg.ts';
import { renderCard } from './card.ts';
import { statRow } from './widgets.ts';

// The site's own stats card (/stats.svg): a few totals and the new cards of the
// last 30 days, drawn in the same frame and themes as every other card.

function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function body(stats: SiteStats, ctx: RenderCtx): Rendered {
  const { theme, width } = ctx;
  const rows: [Parameters<typeof statRow>[3], string, number][] = [
    ['people', 'Users', stats.totals.users],
    ['file', 'Cards', stats.totals.cards],
    ['code', 'Widgets on cards', stats.totals.widgets],
    ['pulse', 'Active in the last 30 days', stats.activity.active30],
  ];
  const columns = width >= 400 ? 2 : 1;
  const gap = 28;
  const colW = (width - gap * (columns - 1)) / columns;
  const perColumn = Math.ceil(rows.length / columns);
  let svg = rows
    .map(([iconName, label, value], i) => {
      const col = Math.floor(i / perColumn);
      return statRow(col * (colW + gap), 16 + (i % perColumn) * 30, colW, iconName, label, formatNumber(value, ctx.compact), ctx);
    })
    .join('');
  let y = perColumn * 30 + 10;
  svg += text(0, y + 12, 'New cards per day, last 30 days', { size: 12, color: theme.muted });
  y += 22;
  const chartH = 48;
  svg += `<g transform="translate(0 ${y})">${barChart(stats.daily.map((d) => d.cards), width, chartH, theme.accent, ctx)}</g>`;
  svg += axisLabels(shortDay(stats.daily[0]!.day), shortDay(stats.daily.at(-1)!.day), y + chartH + 16, ctx);
  return { height: y + chartH + 18, svg };
}

export function renderSiteCard(stats: SiteStats, opts: { themeOverride?: string; credit: string }): string {
  const widget = { ...newWidget('text', undefined, 'site'), title: 'README.cards in numbers' };
  const card = newCard([widget], { name: 'README.cards in numbers' });
  return renderCard(card, new Map([['site', { ok: true, data: {} }]]), {
    names: { user: '', repo: () => '' },
    themeOverride: opts.themeOverride,
    credit: opts.credit,
    now: stats.generatedAt,
    custom: new Map([['site', (ctx) => body(stats, ctx)]]),
  });
}
