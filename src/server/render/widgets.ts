import type { Values } from '../../shared/fields.ts';
import type { WidgetType } from '../../shared/widgets.ts';
import type { WidgetDataMap } from '../data.ts';
import type { CalendarDay } from '../github/types.ts';
import { areaChart, avatar, axisLabels, barChart, languageDisplay, rect, stackedBar, text, topSlices, type LanguageLayout, type RenderCtx, type Rendered } from './charts.ts';
import { icon, type IconName } from './icons.ts';
import { esc, formatDate, formatDuration, formatNumber, formatPercent, measure, monthName, round, shortDate, timeAgo, truncate, wrap } from './svg.ts';

type Renderer<K extends WidgetType> = (data: WidgetDataMap[K], options: Values, ctx: RenderCtx) => Rendered;

export interface Streaks {
  current: { length: number; start: string | null; end: string | null };
  longest: { length: number; start: string | null; end: string | null };
  total: number;
  first: string | null;
}

/**
 * Streaks over a list of days sorted by date. Today does not break the current
 * streak while it still has no contributions, the same way GitHub counts it.
 */
export function computeStreaks(days: CalendarDay[]): Streaks {
  let longest = { length: 0, start: null as string | null, end: null as string | null };
  let run = 0;
  let runStart: string | null = null;
  for (const d of days) {
    if (d.count > 0) {
      if (run === 0) runStart = d.date;
      run++;
      if (run > longest.length) longest = { length: run, start: runStart, end: d.date };
    } else {
      run = 0;
    }
  }
  let i = days.length - 1;
  if (i >= 0 && days[i]!.count === 0) i--;
  const end = i >= 0 && days[i]!.count > 0 ? days[i]!.date : null;
  let length = 0;
  while (i >= 0 && days[i]!.count > 0) {
    length++;
    i--;
  }
  return {
    current: { length, start: length ? days[i + 1]!.date : null, end },
    longest,
    total: days.reduce((n, d) => n + d.count, 0),
    first: days.find((d) => d.count > 0)?.date ?? null,
  };
}

function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

// Splits days into weeks starting on Sunday, like the GitHub calendar.
function toWeeks(days: CalendarDay[]): CalendarDay[][] {
  const weeks: CalendarDay[][] = [];
  for (const d of days) {
    if (!weeks.length || weekday(d.date) === 0) weeks.push([]);
    weeks[weeks.length - 1]!.push(d);
  }
  return weeks;
}

function heatLevels(counts: number[]): (count: number) => number {
  const nonZero = counts.filter((c) => c > 0).sort((a, b) => a - b);
  if (!nonZero.length) return () => 0;
  const q = (p: number) => nonZero[Math.min(nonZero.length - 1, Math.floor(p * nonZero.length))]!;
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  return (c) => (c <= 0 ? 0 : c <= q1 ? 1 : c <= q2 ? 2 : c <= q3 ? 3 : 4);
}

export function statRow(x: number, y: number, width: number, iconName: IconName | null, label: string, value: string, ctx: RenderCtx): string {
  const { theme } = ctx;
  const valueW = measure(value, 14, true);
  const labelX = iconName ? x + 26 : x;
  return (
    (iconName ? icon(iconName, x, y - 12, theme.icon) : '') +
    text(labelX, y, truncate(label, width - (labelX - x) - valueW - 12, 14), { size: 14, color: theme.text }) +
    text(x + width, y, value, { size: 14, color: theme.text, weight: 700, anchor: 'end' })
  );
}

// Items laid out left to right, wrapping onto new lines when the row is full.
function flow(items: { width: number; svg: (x: number, y: number) => string }[], width: number, lineHeight: number, gap: number): Rendered {
  let x = 0;
  let y = 0;
  const parts: string[] = [];
  for (const item of items) {
    if (x > 0 && x + item.width > width) {
      x = 0;
      y += lineHeight;
    }
    parts.push(item.svg(x, y));
    x += item.width + gap;
  }
  return { height: items.length ? y + lineHeight : 0, svg: parts.join('') };
}

function iconItem(name: IconName, label: string, ctx: RenderCtx, color = ctx.theme.muted) {
  const w = 20 + measure(label, 12);
  return {
    width: w,
    svg: (x: number, y: number) => icon(name, x, y + 1, ctx.theme.icon, 14) + text(x + 20, y + 12.5, label, { size: 12, color }),
  };
}

export function placeholder(state: 'pending' | 'error', message: string, ctx: RenderCtx): Rendered {
  const lines = wrap(message, ctx.width - 28, 12, 3);
  return {
    height: Math.max(24, lines.length * 17 + 4),
    svg:
      icon(state === 'pending' ? 'clock' : 'cross', 0, 2, state === 'pending' ? ctx.theme.warn : ctx.theme.muted) +
      lines.map((l, i) => text(26, 14 + i * 17, l, { size: 12, color: ctx.theme.muted })).join(''),
  };
}

const profileHeader: Renderer<'profile-header'> = ({ profile: p, avatar: img }, o, ctx) => {
  const { theme, width } = ctx;
  const size = img || o.showAvatar ? 72 : 0;
  const left = size ? size + 18 : 0;
  const textW = width - left;
  const parts: string[] = [];
  if (size) parts.push(avatar(0, 0, size, img, p.login, `${ctx.uid}-av`, ctx));
  let y = 22;
  parts.push(text(left, y, truncate(p.name || p.login, textW, 22, true), { size: 22, color: theme.title, weight: 700 }));
  y += 20;
  parts.push(text(left, y, truncate(`@${p.login}`, textW, 14), { size: 14, color: theme.muted }));
  if (o.showBio && p.bio) {
    const lines = wrap(p.bio, textW, 13, 3);
    y += 8;
    for (const l of lines) {
      y += 18;
      parts.push(text(left, y, l, { color: theme.text }));
    }
  }
  const items = o.items as string[];
  const meta: ReturnType<typeof iconItem>[] = [];
  if (items.includes('location') && p.location) meta.push(iconItem('location', truncate(p.location, 180, 12), ctx));
  if (items.includes('company') && p.company) meta.push(iconItem('org', truncate(p.company, 160, 12), ctx));
  if (items.includes('website') && p.websiteUrl) meta.push(iconItem('link', truncate(p.websiteUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''), 200, 12), ctx));
  if (items.includes('joined')) meta.push(iconItem('calendar', `Joined ${formatDate(p.createdAt, false)}`, ctx));
  if (items.includes('followers')) {
    meta.push(iconItem('people', `${formatNumber(p.followers, ctx.compact)} followers · ${formatNumber(p.following, ctx.compact)} following`, ctx));
  }
  if (meta.length) {
    const block = flow(meta, textW, 20, 16);
    parts.push(`<g transform="translate(${left} ${y + 12})">${block.svg}</g>`);
    y += 12 + block.height;
  }
  return { height: Math.max(size, y + 2), svg: parts.join('') };
};

const STAT_LABELS: Record<string, [IconName, string]> = {
  stars: ['star', 'Total stars'],
  commits: ['commit', 'Commits (past year)'],
  prs: ['pr', 'Pull requests'],
  issues: ['issue', 'Issues'],
  reviews: ['review', 'Reviews (past year)'],
  contributed: ['branch', 'Contributed to (past year)'],
  repos: ['repo', 'Public repos'],
  followers: ['people', 'Followers'],
};

const profileStats: Renderer<'profile-stats'> = ({ profile: p, stars }, o, ctx) => {
  const values: Record<string, number> = {
    stars,
    commits: p.year.commits,
    prs: p.pullRequests,
    issues: p.issues,
    reviews: p.year.reviews,
    contributed: p.year.contributedRepos,
    repos: p.publicRepos,
    followers: p.followers,
  };
  const items = o.items as string[];
  const columns = o.columns === '2' && ctx.width >= 400 ? 2 : 1;
  const gap = 28;
  const colW = (ctx.width - gap * (columns - 1)) / columns;
  const rows = Math.ceil(items.length / columns);
  const svg = items
    .map((key, i) => {
      const [iconName, label] = STAT_LABELS[key]!;
      const col = Math.floor(i / rows);
      const row = i % rows;
      return statRow(col * (colW + gap), 16 + row * 30, colW, o.showIcons ? iconName : null, label, formatNumber(values[key] ?? 0, ctx.compact), ctx);
    })
    .join('');
  return { height: items.length ? rows * 30 - 6 : 0, svg };
};

const streak: Renderer<'streak'> = ({ days }, o, ctx) => {
  const { theme, width } = ctx;
  const s = computeStreaks(days);
  const items = o.items as string[];
  const range = (start: string | null, end: string | null) => (start && end ? (start === end ? shortDate(start) : `${shortDate(start)} – ${shortDate(end)}`) : 'No streak yet');
  const columns: { key: string; svg: (cx: number) => string }[] = [];
  if (items.includes('total')) {
    columns.push({
      key: 'total',
      svg: (cx) =>
        text(cx, 52, formatNumber(s.total, ctx.compact), { size: 28, color: theme.title, weight: 700, anchor: 'middle' }) +
        text(cx, 80, 'Total contributions', { size: 13, color: theme.text, anchor: 'middle' }) +
        text(cx, 98, s.first ? `${formatDate(s.first, false)} – now` : 'No contributions yet', { size: 11, color: theme.muted, anchor: 'middle' }),
    });
  }
  if (items.includes('current')) {
    columns.push({
      key: 'current',
      svg: (cx) =>
        `<circle cx="${round(cx)}" cy="44" r="32" fill="none" stroke="${esc(theme.accent)}" stroke-width="4"/>` +
        `<circle cx="${round(cx)}" cy="12" r="11" fill="${esc(theme.bg)}"/>` +
        icon('flame', cx - 8, 3, theme.accent) +
        text(cx, 54, formatNumber(s.current.length, ctx.compact), { size: 28, color: theme.title, weight: 700, anchor: 'middle' }) +
        text(cx, 98, 'Current streak', { size: 13, color: theme.text, weight: 600, anchor: 'middle' }) +
        text(cx, 116, range(s.current.start, s.current.end), { size: 11, color: theme.muted, anchor: 'middle' }),
    });
  }
  if (items.includes('longest')) {
    columns.push({
      key: 'longest',
      svg: (cx) =>
        text(cx, 52, formatNumber(s.longest.length, ctx.compact), { size: 28, color: theme.title, weight: 700, anchor: 'middle' }) +
        text(cx, 80, 'Longest streak', { size: 13, color: theme.text, anchor: 'middle' }) +
        text(cx, 98, range(s.longest.start, s.longest.end), { size: 11, color: theme.muted, anchor: 'middle' }),
    });
  }
  const colW = width / Math.max(1, columns.length);
  const svg = columns
    .map((c, i) => {
      const divider = i > 0 ? rect(i * colW, 12, 1, 96, theme.track) : '';
      return divider + c.svg(i * colW + colW / 2);
    })
    .join('');
  return { height: columns.length ? 122 : 0, svg };
};

const heatmap: Renderer<'heatmap'> = ({ days }, o, ctx) => {
  const { theme, width } = ctx;
  const allWeeks = toWeeks(days);
  const labelW = 28;
  const available = width - labelW;
  let cols = Math.min(o.weeks as number, allWeeks.length);
  let step = available / Math.max(cols, 1);
  if (step < 9) {
    cols = Math.max(1, Math.floor(available / 9));
    step = 9;
  }
  step = Math.min(step, 17);
  const gap = Math.max(2, Math.round(step * 0.2));
  const cell = round(step - gap);
  const weeks = allWeeks.slice(-cols);
  const visible = weeks.flat();
  const level = heatLevels(visible.map((d) => d.count));
  const top = 18;
  const parts: string[] = [];
  let lastLabelX = -Infinity;
  weeks.forEach((week, col) => {
    const x = labelW + col * step;
    const first = week[0]!;
    const dayOfMonth = Number(first.date.slice(8, 10));
    if (dayOfMonth <= 7 && x - lastLabelX >= 30) {
      parts.push(text(x, 11, monthName(Number(first.date.slice(5, 7)) - 1), { size: 11, color: theme.muted }));
      lastLabelX = x;
    }
    for (const d of week) {
      const y = top + weekday(d.date) * step;
      parts.push(rect(x, y, cell, cell, theme.heat[level(d.count)]!, Math.min(3, cell / 4)));
    }
  });
  for (const [row, name] of [
    [1, 'Mon'],
    [3, 'Wed'],
    [5, 'Fri'],
  ] as const) {
    parts.push(text(0, top + row * step + cell - 1.5, name, { size: 10, color: theme.muted }));
  }
  let y = top + 7 * step - gap;
  if (o.showTotal || o.showLegend) {
    y += 20;
    if (o.showTotal) {
      const total = visible.reduce((n, d) => n + d.count, 0);
      const span = weeks.length >= 52 ? 'in the last year' : `in the last ${weeks.length} weeks`;
      parts.push(text(labelW, y, `${formatNumber(total, ctx.compact)} contributions ${span}`, { size: 12, color: theme.muted }));
    }
    if (o.showLegend) {
      const box = 10;
      const startX = width - (5 * (box + 3) + measure('More', 11) + 8);
      parts.push(text(startX - 6, y, 'Less', { size: 11, color: theme.muted, anchor: 'end' }));
      theme.heat.forEach((c, i) => parts.push(rect(startX + i * (box + 3), y - 9, box, box, c, 2)));
      parts.push(text(startX + 5 * (box + 3) + 3, y, 'More', { size: 11, color: theme.muted }));
    }
  }
  return { height: y + 3, svg: parts.join('') };
};

const activity: Renderer<'activity'> = ({ days }, o, ctx) => {
  const { theme, width } = ctx;
  const range = Number(o.range);
  let values: number[];
  let start: string;
  let end: string;
  if (range === 365) {
    const recent = days.slice(-364);
    values = [];
    for (let i = 0; i < recent.length; i += 7) values.push(recent.slice(i, i + 7).reduce((n, d) => n + d.count, 0));
    start = recent[0]?.date ?? '';
    end = recent[recent.length - 1]?.date ?? '';
  } else {
    const recent = days.slice(-range);
    values = recent.map((d) => d.count);
    start = recent[0]?.date ?? '';
    end = recent[recent.length - 1]?.date ?? '';
  }
  const sum = values.reduce((a, b) => a + b, 0);
  const best = Math.max(0, ...values);
  const unit = range === 365 ? 'week' : 'day';
  const chartTop = 26;
  const chartH = 84;
  const chart =
    o.style === 'bars'
      ? barChart(values, width, chartH, theme.accent, ctx)
      : areaChart(values.map((v, i) => ({ x: i, y: v })), width, chartH, theme.accent, ctx);
  return {
    height: chartTop + chartH + 20,
    svg:
      text(0, 13, `${formatNumber(sum, ctx.compact)} contributions`, { size: 13, color: theme.text, weight: 600 }) +
      text(width, 13, `best ${unit}: ${formatNumber(best, ctx.compact)}`, { size: 12, color: theme.muted, anchor: 'end' }) +
      `<g transform="translate(0 ${chartTop})">${chart}</g>` +
      (start ? axisLabels(shortDate(start), shortDate(end), chartTop + chartH + 17, ctx) : ''),
  };
};

const topLanguages: Renderer<'top-languages'> = ({ languages }, o, ctx) =>
  languageDisplay(languages.map((l) => ({ name: l.name, color: l.color, value: l.size })), o.layout as LanguageLayout, o.max as number, ctx);

const repoLanguages: Renderer<'repo-languages'> = ({ languages }, o, ctx) =>
  languageDisplay(languages.map((l) => ({ name: l.name, color: l.color, value: l.size })), o.layout as LanguageLayout, o.max as number, ctx);

const topRepos: Renderer<'top-repos'> = ({ repos }, o, ctx) => {
  const { theme, width } = ctx;
  if (!repos.length) return { height: 20, svg: text(0, 14, 'No public repositories yet.', { color: theme.muted }) };
  const rowH = o.showDescription ? 50 : 30;
  const svg = repos
    .map((r, i) => {
      const y = i * rowH;
      const stars = formatNumber(r.stars, ctx.compact);
      const forks = formatNumber(r.forks, ctx.compact);
      const statsW = 20 + measure(stars, 12) + 16 + 20 + measure(forks, 12);
      const statsX = width - statsW;
      const lang = r.primaryLanguage;
      let line =
        icon('repo', 0, y + 2, theme.icon) +
        text(24, y + 14, truncate(r.name, statsX - 36, 14, true), { size: 14, color: theme.title, weight: 600 }) +
        icon('star', statsX, y + 3, theme.muted, 13) +
        text(statsX + 17, y + 14, stars, { size: 12, color: theme.muted }) +
        icon('fork', statsX + 20 + measure(stars, 12) + 16, y + 3, theme.muted, 13) +
        text(statsX + 20 + measure(stars, 12) + 33, y + 14, forks, { size: 12, color: theme.muted });
      if (o.showDescription) {
        const langW = lang ? 14 + measure(lang.name, 12) : 0;
        // A repository without a description leaves the line empty, like the repo overview does.
        if (r.description) line += text(24, y + 33, truncate(r.description, width - 24 - langW - 16, 12), { size: 12, color: theme.muted });
        if (lang) {
          line +=
            `<circle cx="${round(width - langW + 4)}" cy="${y + 29}" r="4.5" fill="${esc(lang.color ?? theme.muted)}"/>` +
            text(width, y + 33, lang.name, { size: 12, color: theme.muted, anchor: 'end' });
        }
      }
      return line;
    })
    .join('');
  return { height: repos.length * rowH - (o.showDescription ? 12 : 8), svg };
};

const repoOverview: Renderer<'repo-overview'> = ({ repo: r }, o, ctx) => {
  const { theme, width } = ctx;
  const parts: string[] = [];
  let y = 0;
  if (r.isArchived || r.isFork) {
    const badge = r.isArchived ? 'Archived' : 'Fork';
    const w = measure(badge, 11) + 14;
    parts.push(rect(0, y, w, 18, 'none', 9, ` stroke="${esc(theme.border)}"`) + text(7, y + 12.5, badge, { size: 11, color: theme.muted }));
    y += 26;
  }
  if (o.showDescription && r.description) {
    for (const l of wrap(r.description, width, 13, 3)) {
      parts.push(text(0, y + 14, l, { color: theme.text }));
      y += 19;
    }
    y += 6;
  }
  if (o.showTopics && r.topics.length) {
    const pillOpacity = ` fill-opacity="${theme.light ? 0.12 : 0.16}"`;
    const pills = r.topics.map((t) => {
      const w = measure(t, 11, true) + 16;
      return { width: w, svg: (x: number, yy: number) => rect(x, yy, w, 20, theme.accent, 10, pillOpacity) + text(x + 8, yy + 14, t, { size: 11, color: theme.accent, weight: 600 }) };
    });
    const block = flow(pills, width, 26, 6);
    parts.push(`<g transform="translate(0 ${y})">${block.svg}</g>`);
    y += Math.min(block.height, 52) + 6;
  }
  if (o.showLanguageBar && r.languages.length) {
    const slices = topSlices(r.languages.map((l) => ({ name: l.name, color: l.color, value: l.size })), 4, theme.muted);
    parts.push(`<g transform="translate(0 ${y})">${stackedBar(slices, width, 0, 6, ctx)}</g>`);
    const legend = flow(
      slices.map((s) => {
        const label = `${s.name} ${formatPercent(s.share)}`;
        return {
          width: 14 + measure(label, 12),
          svg: (x: number, yy: number) => `<circle cx="${round(x + 4)}" cy="${yy + 8}" r="4" fill="${esc(s.color)}"/>` + text(x + 13, yy + 12, label, { size: 12, color: theme.muted }),
        };
      }),
      width,
      18,
      14,
    );
    parts.push(`<g transform="translate(0 ${y + 12})">${legend.svg}</g>`);
    y += 12 + legend.height + 8;
  }
  const items = o.items as string[];
  const n = (v: number, one: string, many: string) => `${formatNumber(v, ctx.compact)} ${v === 1 ? one : many}`;
  const stats: ReturnType<typeof iconItem>[] = [];
  if (items.includes('stars')) stats.push(iconItem('star', n(r.stars, 'star', 'stars'), ctx, theme.text));
  if (items.includes('forks')) stats.push(iconItem('fork', n(r.forks, 'fork', 'forks'), ctx, theme.text));
  if (items.includes('watchers')) stats.push(iconItem('eye', `${formatNumber(r.watchers, ctx.compact)} watching`, ctx, theme.text));
  if (items.includes('issues')) stats.push(iconItem('issue', n(r.openIssues, 'open issue', 'open issues'), ctx, theme.text));
  if (items.includes('prs')) stats.push(iconItem('pr', n(r.openPullRequests, 'open PR', 'open PRs'), ctx, theme.text));
  if (items.includes('commits') && r.commits !== null) stats.push(iconItem('commit', n(r.commits, 'commit', 'commits'), ctx, theme.text));
  if (items.includes('license') && r.license) stats.push(iconItem('law', r.license, ctx, theme.text));
  if (items.includes('release') && r.latestRelease) stats.push(iconItem('tag', r.latestRelease.tag, ctx, theme.text));
  if (items.includes('updated') && r.pushedAt) stats.push(iconItem('history', `Updated ${timeAgo(r.pushedAt, ctx.now)}`, ctx, theme.text));
  if (stats.length) {
    const block = flow(stats, width, 22, 18);
    parts.push(`<g transform="translate(0 ${y})">${block.svg}</g>`);
    y += block.height;
  }
  return { height: Math.max(y - 4, 0), svg: parts.join('') };
};

const repoLoc: Renderer<'repo-loc'> = ({ loc }, o, ctx) => {
  const { theme } = ctx;
  const counted = o.count === 'all' ? 'lines' : 'code';
  const total = loc[counted];
  const big = formatNumber(total, ctx.compact);
  const bigW = measure(big, 30, true);
  let header =
    text(0, 30, big, { size: 30, color: theme.title, weight: 700 }) + text(bigW + 8, 30, o.count === 'all' ? 'lines' : 'lines of code', { size: 14, color: theme.muted });
  if (o.showFiles) header += text(ctx.width, 30, `${formatNumber(loc.files, ctx.compact)} files`, { size: 12, color: theme.muted, anchor: 'end' });
  const body = languageDisplay(
    loc.languages.map((l) => ({ name: l.name, color: l.color, value: l[counted] })),
    o.layout as LanguageLayout,
    o.max as number,
    ctx,
    (s) => formatNumber(s.value, ctx.compact),
  );
  return { height: 46 + body.height, svg: header + `<g transform="translate(0 46)">${body.svg}</g>` };
};

const repoContributors: Renderer<'repo-contributors'> = ({ contributors }, o, ctx) => {
  const { theme, width } = ctx;
  if (!contributors.length) return { height: 20, svg: text(0, 14, 'No contributors yet.', { color: theme.muted }) };
  if (o.layout === 'list') {
    const max = Math.max(...contributors.map((c) => c.contributions), 1);
    const svg = contributors
      .map((c, i) => {
        const y = i * 32;
        const count = formatNumber(c.contributions, ctx.compact);
        const countW = o.showCounts ? measure(count, 12) + 10 : 0;
        const nameW = Math.min(150, width * 0.4);
        const barX = 34 + nameW;
        const barW = width - barX - countW;
        return (
          avatar(0, y, 24, c.avatar, c.login, `${ctx.uid}-a${i}`, ctx) +
          text(34, y + 16.5, truncate(c.login, nameW - 8, 13), { color: theme.text }) +
          (barW > 20 ? rect(barX, y + 9, barW, 6, theme.track, 3) + rect(barX, y + 9, Math.max(6, (c.contributions / max) * barW), 6, theme.accent, 3) : '') +
          (o.showCounts ? text(width, y + 16.5, count, { size: 12, color: theme.muted, anchor: 'end' }) : '')
        );
      })
      .join('');
    return { height: contributors.length * 32 - 8, svg };
  }
  const cellW = 68;
  const perRow = Math.max(1, Math.floor((width + 4) / cellW));
  const stepX = perRow > 1 ? (width - cellW) / (perRow - 1) : 0;
  const rowH = o.showCounts ? 78 : 64;
  const svg = contributors
    .map((c, i) => {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      const cx = col * Math.min(stepX, cellW + 12) + cellW / 2;
      const y = row * rowH;
      return (
        avatar(cx - 22, y, 44, c.avatar, c.login, `${ctx.uid}-a${i}`, ctx) +
        text(cx, y + 60, truncate(c.login, cellW - 4, 11), { size: 11, color: theme.text, anchor: 'middle' }) +
        (o.showCounts ? text(cx, y + 74, `${formatNumber(c.contributions, ctx.compact)} commit${c.contributions === 1 ? '' : 's'}`, { size: 10, color: theme.muted, anchor: 'middle' }) : '')
      );
    })
    .join('');
  return { height: Math.ceil(contributors.length / perRow) * rowH - 4, svg };
};

const repoCommits: Renderer<'repo-commits'> = ({ weeks }, o, ctx) => {
  const { theme, width } = ctx;
  const shown = weeks.slice(-Number(o.weeks));
  const total = shown.reduce((n, w) => n + w.total, 0);
  const top = o.showTotal ? 26 : 4;
  const chartH = 80;
  return {
    height: top + chartH + 20,
    svg:
      (o.showTotal
        ? text(0, 13, `${formatNumber(total, ctx.compact)} commits`, { size: 13, color: theme.text, weight: 600 }) +
          text(width, 13, `last ${shown.length} weeks`, { size: 12, color: theme.muted, anchor: 'end' })
        : '') +
      `<g transform="translate(0 ${top})">${barChart(shown.map((w) => w.total), width, chartH, theme.accent, ctx)}</g>` +
      (shown.length ? axisLabels(shortDate(new Date(shown[0]!.week * 1000).toISOString()), 'this week', top + chartH + 17, ctx) : ''),
  };
};

const repoCodeFrequency: Renderer<'repo-code-frequency'> = ({ weeks }, o, ctx) => {
  const { theme, width } = ctx;
  const shown = weeks.slice(-Number(o.weeks));
  const added = shown.reduce((n, w) => n + w.additions, 0);
  const removed = shown.reduce((n, w) => n + w.deletions, 0);
  // A square-root scale keeps one huge import week from flattening the rest.
  const scale = (v: number) => Math.sqrt(v);
  const max = Math.max(1, ...shown.map((w) => scale(Math.max(w.additions, w.deletions))));
  const top = 26;
  const half = 42;
  const mid = top + half;
  const gap = shown.length > 60 ? 1 : 2;
  const barW = shown.length ? Math.max(1, (width - gap * (shown.length - 1)) / shown.length) : 0;
  const bars = shown
    .map((w, i) => {
      const x = i * (barW + gap);
      const up = (scale(w.additions) / max) * half;
      const down = (scale(w.deletions) / max) * half;
      return (up ? rect(x, mid - up, barW, up, theme.good) : '') + (down ? rect(x, mid, barW, down, theme.bad) : '');
    })
    .join('');
  const addLabel = `+${formatNumber(added, ctx.compact)}`;
  return {
    height: mid + half + 20,
    svg:
      text(0, 13, addLabel, { size: 13, color: theme.good, weight: 600 }) +
      text(measure(addLabel, 13, true) + 10, 13, `−${formatNumber(removed, ctx.compact)}`, { size: 13, color: theme.bad, weight: 600 }) +
      text(width, 13, `lines, last ${shown.length} weeks`, { size: 12, color: theme.muted, anchor: 'end' }) +
      rect(0, mid - 0.5, width, 1, theme.track) +
      bars +
      (shown.length ? axisLabels(shortDate(new Date(shown[0]!.week * 1000).toISOString()), 'this week', mid + half + 17, ctx) : ''),
  };
};

const repoStars: Renderer<'repo-stars'> = ({ points, total }, o, ctx) => {
  const { theme, width } = ctx;
  const top = o.showTotal ? 30 : 4;
  const chartH = 84;
  let header = '';
  if (o.showTotal) {
    const n = formatNumber(total, ctx.compact);
    header =
      icon('star', 0, 2, theme.icon, 18) +
      text(26, 17, n, { size: 18, color: theme.title, weight: 700 }) +
      text(26 + measure(n, 18, true) + 6, 17, total === 1 ? 'star' : 'stars', { size: 13, color: theme.muted });
  }
  if (points.length < 2) {
    return { height: top + 20, svg: header + text(0, top + 14, 'Not enough stars yet to draw a history.', { size: 12, color: theme.muted }) };
  }
  const chart = areaChart(points.map((p) => ({ x: Date.parse(p.date), y: p.count })), width, chartH, theme.accent, ctx);
  return {
    height: top + chartH + 20,
    svg: header + `<g transform="translate(0 ${top})">${chart}</g>` + axisLabels(formatDate(points[0]!.date, false), 'now', top + chartH + 17, ctx),
  };
};

const repoActions: Renderer<'repo-actions'> = ({ workflows }, o, ctx) => {
  const { theme, width } = ctx;
  if (!workflows.length) return { height: 20, svg: text(0, 14, 'No active workflows.', { color: theme.muted }) };
  const items = o.items as string[];
  let y = 0;
  const parts: string[] = [];
  for (const wf of workflows) {
    const status: [IconName, string] =
      wf.lastStatus && wf.lastStatus !== 'completed'
        ? ['dot', theme.warn]
        : wf.lastConclusion === 'success'
          ? ['check', theme.good]
          : ['failure', 'timed_out', 'startup_failure'].includes(wf.lastConclusion ?? '')
            ? ['cross', theme.bad]
            : ['dot', theme.muted];
    const facts: string[] = [];
    if (items.includes('rate') && wf.successRate !== null) facts.push(`${Math.round(wf.successRate * 100)}% passing`);
    if (items.includes('duration') && wf.avgDurationSec !== null) facts.push(`⌀ ${formatDuration(wf.avgDurationSec)}`);
    if (items.includes('lastRun') && wf.lastRunAt) facts.push(timeAgo(wf.lastRunAt, ctx.now));
    const right = facts.join(' · ');
    const rightW = measure(right, 12);
    parts.push(
      icon(status[0], 0, y + 1, status[1]) +
        text(24, y + 13, truncate(wf.name, width - 24 - rightW - 14, 13, true), { color: theme.text, weight: 600 }) +
        text(width, y + 13, right, { size: 12, color: theme.muted, anchor: 'end' }),
    );
    y += 20;
    if (items.includes('runners') && wf.runners.length) {
      parts.push(icon('server', 24, y + 1, theme.muted, 12) + text(42, y + 11, truncate(wf.runners.join(' · '), width - 42, 11), { size: 11, color: theme.muted }));
      y += 18;
    }
    y += 10;
  }
  return { height: y - 10, svg: parts.join('') };
};

const SIZES = { sm: 12, md: 14, lg: 20 } as const;

const textWidget: Renderer<'text'> = (_data, o, ctx) => {
  const size = SIZES[o.size as keyof typeof SIZES] ?? 14;
  const lineH = Math.round(size * 1.45);
  const align = o.align as 'start' | 'middle' | 'end';
  const x = align === 'middle' ? ctx.width / 2 : align === 'end' ? ctx.width : 0;
  const color = (o.color as string) || ctx.theme.text;
  const lines: { text: string; bold: boolean }[] = [];
  (o.text as string).split('\n').forEach((paragraph, i) => {
    const bold = Boolean(o.bold) && i === 0;
    if (!paragraph.trim()) lines.push({ text: '', bold });
    else for (const l of wrap(paragraph, ctx.width, size, 12, bold)) lines.push({ text: l, bold });
  });
  const shown = lines.slice(0, 12);
  const svg = shown
    .map((l, i) => (l.text ? text(x, size + i * lineH, l.text, { size: l.bold ? Math.round(size * 1.15) : size, color: l.bold ? ctx.theme.title : color, weight: l.bold ? 700 : 400, anchor: align }) : ''))
    .join('');
  return { height: Math.max(lineH, shown.length * lineH - (lineH - size) + 4), svg };
};

export const RENDERERS: { [K in WidgetType]: Renderer<K> } = {
  'profile-header': profileHeader,
  'profile-stats': profileStats,
  streak,
  heatmap,
  activity,
  'top-languages': topLanguages,
  'top-repos': topRepos,
  'repo-overview': repoOverview,
  'repo-languages': repoLanguages,
  'repo-loc': repoLoc,
  'repo-contributors': repoContributors,
  'repo-commits': repoCommits,
  'repo-code-frequency': repoCodeFrequency,
  'repo-stars': repoStars,
  'repo-actions': repoActions,
  text: textWidget,
};
