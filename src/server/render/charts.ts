import { esc, formatPercent, measure, round, truncate } from './svg.ts';
import type { ResolvedTheme } from './theme.ts';

export interface RenderCtx {
  theme: ResolvedTheme;
  // Width available to the widget's content.
  width: number;
  compact: boolean;
  // Prefix for ids (clip paths, gradients) so widgets never clash.
  uid: string;
  now: number;
}

export interface Rendered {
  height: number;
  svg: string;
}

interface TextOptions {
  size?: number;
  color: string;
  weight?: number;
  anchor?: 'start' | 'middle' | 'end';
}

export function text(x: number, y: number, value: string, o: TextOptions): string {
  const weight = o.weight && o.weight !== 400 ? ` font-weight="${o.weight}"` : '';
  const anchor = o.anchor && o.anchor !== 'start' ? ` text-anchor="${o.anchor}"` : '';
  return `<text x="${round(x)}" y="${round(y)}" font-size="${o.size ?? 13}" fill="${esc(o.color)}"${weight}${anchor}>${esc(value)}</text>`;
}

export function rect(x: number, y: number, w: number, h: number, fill: string, rx = 0, extra = ''): string {
  return `<rect x="${round(x)}" y="${round(y)}" width="${round(Math.max(0, w))}" height="${round(Math.max(0, h))}"${rx ? ` rx="${rx}"` : ''} fill="${esc(fill)}"${extra}/>`;
}

export interface Slice {
  name: string;
  color: string | null;
  value: number;
}

/**
 * Keeps the `max` biggest slices and folds the rest into "Other", so the
 * percentages shown still add up to the whole.
 */
export function topSlices(slices: Slice[], max: number, otherColor: string): (Slice & { share: number; color: string })[] {
  const total = slices.reduce((n, s) => n + s.value, 0) || 1;
  const sorted = [...slices].sort((a, b) => b.value - a.value);
  const shown = sorted.slice(0, max);
  const rest = sorted.slice(max).reduce((n, s) => n + s.value, 0);
  const out = shown.map((s) => ({ ...s, color: s.color ?? otherColor, share: s.value / total }));
  if (rest > 0) out.push({ name: 'Other', color: otherColor, value: rest, share: rest / total });
  return out;
}

export function stackedBar(slices: { color: string; share: number }[], width: number, y: number, height: number, ctx: RenderCtx): string {
  const id = `${ctx.uid}-bar`;
  let x = 0;
  const parts = slices.map((s) => {
    const w = s.share * width;
    const part = rect(x, y, w + 0.5, height, s.color);
    x += w;
    return part;
  });
  return `<clipPath id="${id}"><rect x="0" y="${y}" width="${round(width)}" height="${height}" rx="${height / 2}"/></clipPath>${rect(0, y, width, height, ctx.theme.track, height / 2)}<g clip-path="url(#${id})">${parts.join('')}</g>`;
}

function legendRow(x: number, y: number, s: { name: string; color: string; share: number }, width: number, ctx: RenderCtx, valueLabel?: string): string {
  const pct = formatPercent(s.share);
  const right = valueLabel ? `${valueLabel} · ${pct}` : pct;
  const rightW = measure(right, 12);
  return (
    `<circle cx="${round(x + 5)}" cy="${round(y - 4)}" r="5" fill="${esc(s.color)}"/>` +
    text(x + 16, y, truncate(s.name, width - rightW - 26, 13), { color: ctx.theme.text }) +
    text(x + width, y, right, { size: 12, color: ctx.theme.muted, anchor: 'end' })
  );
}

export type LanguageLayout = 'bars' | 'compact' | 'donut' | 'list';

/** The language breakdown, used by Top languages, Repo languages and Lines of code. */
export function languageDisplay(slices: Slice[], layout: LanguageLayout, max: number, ctx: RenderCtx, valueLabel?: (s: Slice) => string): Rendered {
  const { theme, width } = ctx;
  const items = topSlices(slices.filter((s) => s.value > 0), max, theme.muted);
  if (!items.length) return { height: 22, svg: text(0, 15, 'No code found yet.', { color: theme.muted }) };

  if (layout === 'bars') {
    const rowH = 34;
    const svg = items
      .map((s, i) => {
        const y = i * rowH;
        const label = valueLabel ? `${valueLabel(s)} · ${formatPercent(s.share)}` : formatPercent(s.share);
        const labelW = measure(label, 12);
        return (
          text(0, y + 13, truncate(s.name, width - labelW - 12, 13), { color: theme.text }) +
          text(width, y + 13, label, { size: 12, color: theme.muted, anchor: 'end' }) +
          rect(0, y + 20, width, 6, theme.track, 3) +
          rect(0, y + 20, Math.max(6, s.share * width), 6, s.color, 3)
        );
      })
      .join('');
    return { height: items.length * rowH - 6, svg };
  }

  if (layout === 'donut') {
    const radius = Math.min(54, Math.max(36, width * 0.2));
    const thickness = Math.max(12, radius * 0.3);
    const mid = radius - thickness / 2;
    const circumference = 2 * Math.PI * mid;
    const stacked = width < 300;
    const cx = stacked ? width / 2 : radius;
    const cy = radius;
    let offset = 0;
    const gap = items.length > 1 ? 1.5 : 0;
    const arcs = items
      .map((s) => {
        const len = Math.max(0.5, s.share * circumference - gap);
        const arc = `<circle cx="${round(cx)}" cy="${round(cy)}" r="${round(mid)}" fill="none" stroke="${esc(s.color)}" stroke-width="${round(thickness)}" stroke-dasharray="${round(len)} ${round(circumference - len)}" stroke-dashoffset="${round(-offset)}" transform="rotate(-90 ${round(cx)} ${round(cy)})"/>`;
        offset += s.share * circumference;
        return arc;
      })
      .join('');
    const legendX = stacked ? 0 : radius * 2 + 24;
    const legendY = stacked ? radius * 2 + 22 : Math.max(16, radius - (items.length * 22) / 2 + 14);
    const legendW = width - legendX;
    const legend = items.map((s, i) => legendRow(legendX, legendY + i * 22, s, legendW, ctx, valueLabel?.(s))).join('');
    const height = stacked ? legendY + (items.length - 1) * 22 + 6 : Math.max(radius * 2, legendY + (items.length - 1) * 22 + 6);
    return { height, svg: arcs + legend };
  }

  // compact (bar + legend) and list (legend only) share the legend grid.
  const columns = width >= 600 ? 3 : width >= 340 ? 2 : 1;
  const gapX = 24;
  const colW = (width - gapX * (columns - 1)) / columns;
  const top = layout === 'compact' ? 24 : 14;
  const rows = Math.ceil(items.length / columns);
  const legend = items
    .map((s, i) => {
      // Fill column by column so the biggest languages read top to bottom.
      const col = Math.floor(i / rows);
      const row = i % rows;
      return legendRow(col * (colW + gapX), top + row * 24, s, colW, ctx, valueLabel?.(s));
    })
    .join('');
  const bar = layout === 'compact' ? stackedBar(items, width, 0, 8, ctx) : '';
  return { height: top + (rows - 1) * 24 + 5, svg: bar + legend };
}

export function barChart(values: number[], width: number, height: number, color: string, ctx: RenderCtx): string {
  if (!values.length) return '';
  const max = Math.max(...values, 1);
  const gap = values.length > 60 ? 1 : 2;
  const barW = Math.max(1, (width - gap * (values.length - 1)) / values.length);
  const bars = values
    .map((v, i) => {
      const h = v > 0 ? Math.max(2, (v / max) * height) : 0;
      return h ? rect(i * (barW + gap), height - h, barW, h, color, Math.min(2, barW / 2)) : '';
    })
    .join('');
  return rect(0, height, width, 1, ctx.theme.track) + bars;
}

export function areaChart(points: { x: number; y: number }[], width: number, height: number, color: string, ctx: RenderCtx): string {
  if (points.length === 0) return '';
  const maxX = Math.max(...points.map((p) => p.x), 1e-9);
  const minX = Math.min(...points.map((p) => p.x));
  const maxY = Math.max(...points.map((p) => p.y), 1);
  const spanX = maxX - minX || 1;
  const xy = points.map((p) => [((p.x - minX) / spanX) * width, height - (p.y / maxY) * (height - 2) - 1] as const);
  if (xy.length === 1) xy.push([width, xy[0]![1]]);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${round(x)} ${round(y)}`).join('');
  const area = `${line}L${round(xy[xy.length - 1]![0])} ${height}L${round(xy[0]![0])} ${height}Z`;
  const id = `${ctx.uid}-fill`;
  return (
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${esc(color)}" stop-opacity="0.35"/><stop offset="1" stop-color="${esc(color)}" stop-opacity="0.02"/></linearGradient></defs>` +
    rect(0, height, width, 1, ctx.theme.track) +
    `<path d="${area}" fill="url(#${id})"/>` +
    `<path d="${line}" fill="none" stroke="${esc(color)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
  );
}

export function avatar(x: number, y: number, size: number, href: string | null, login: string, id: string, ctx: RenderCtx): string {
  const r = size / 2;
  const cx = round(x + r);
  const cy = round(y + r);
  const ring = `<circle cx="${cx}" cy="${cy}" r="${round(r - 0.5)}" fill="none" stroke="${esc(ctx.theme.border)}"/>`;
  if (!href) {
    // Without a picture, the person's initial on a neutral disc.
    return (
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${esc(ctx.theme.track)}"/>` +
      text(x + r, y + r + size * 0.17, (login[0] ?? '?').toUpperCase(), { size: Math.round(size * 0.45), color: ctx.theme.muted, weight: 600, anchor: 'middle' }) +
      ring
    );
  }
  return (
    `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>` +
    `<image x="${round(x)}" y="${round(y)}" width="${size}" height="${size}" href="${esc(href)}" clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice"/>` +
    ring
  );
}

/** Small muted labels under a chart, at the left and right edge. */
export function axisLabels(left: string, right: string, y: number, ctx: RenderCtx): string {
  return text(0, y, left, { size: 11, color: ctx.theme.muted }) + text(ctx.width, y, right, { size: 11, color: ctx.theme.muted, anchor: 'end' });
}
