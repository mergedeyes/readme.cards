import { ANIMATION_STYLE_ID, FONT_STACKS, type CardConfig, type WidgetConfig } from '../../shared/card.ts';
import { widgetSpec } from '../../shared/widgets.ts';
import type { WidgetData } from '../data.ts';
import { text, type RenderCtx, type Rendered } from './charts.ts';
import { icon } from './icons.ts';
import { esc, round, setMeasureFont, truncate } from './svg.ts';
import { resolveTheme } from './theme.ts';
import { placeholder, RENDERERS } from './widgets.ts';

export interface CardNames {
  // The owner's display name, for {user} in headings.
  user: string;
  // A repo's display name (its own setting, else its name), for {repo}.
  repo(fullName: string): string;
}

export interface RenderOptions {
  themeOverride?: string;
  names: CardNames;
  now?: number;
  // The site's host name, for the credit line at the bottom; none leaves it out.
  credit?: string;
  // Draws the widgets with these ids itself, in place of their type's renderer.
  // Used for cards the site makes, such as its own stats card.
  custom?: Map<string, (ctx: RenderCtx) => Rendered>;
}

const HEADING_SIZE = 15;
const HEADING_HEIGHT = 30;
const GAP = 14;
// Time between two widgets fading in, and the longest wait for the last one.
const STAGGER_MS = 90;
const MAX_DELAY_MS = 900;

const ANIMATION_STYLE =
  `<style id="${ANIMATION_STYLE_ID}">` +
  '@keyframes gs-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}' +
  '.gs-in{animation:gs-in .6s ease-out both}' +
  '@media (prefers-reduced-motion:reduce){.gs-in{animation:none}}' +
  '</style>';

export function widgetHeading(w: WidgetConfig, names: CardNames): string {
  if (w.hideTitle) return '';
  const template = w.title || widgetSpec(w.type)!.defaultTitle;
  return template.replaceAll('{user}', names.user).replaceAll('{repo}', w.repo ? names.repo(w.repo) : '');
}

function renderWidget(w: WidgetConfig, data: WidgetData | undefined, ctx: RenderCtx): Rendered {
  if (!data) return placeholder('pending', 'Still loading.', ctx);
  if (!data.ok) return placeholder(data.state, data.message, ctx);
  const render = RENDERERS[w.type] as (d: unknown, o: WidgetConfig['options'], c: RenderCtx) => Rendered;
  return render(data.data, w.options, ctx);
}

/**
 * Lays the widgets out on a grid of `columns` equal columns. A widget takes
 * `span` columns and starts a new row when it does not fit next to the previous
 * one; each row is as tall as its tallest widget.
 */
export function renderCard(card: CardConfig, data: Map<string, WidgetData>, opts: RenderOptions): string {
  setMeasureFont(card.font);
  const theme = resolveTheme(card, opts.themeOverride);
  const now = opts.now ?? Date.now();
  const width = card.width;
  const columns = Math.max(1, Math.min(card.columns, card.widgets.length || 1));
  const multi = card.widgets.length > 1;
  const panels = card.panels && multi;
  const pad = 22;
  const inner = panels ? 16 : 0;
  const colW = (width - pad * 2 - GAP * (columns - 1)) / columns;

  const parts: string[] = [];
  // Wraps one piece of the card so it fades in after the pieces before it. The
  // CSS transform needs an element of its own: on an element that already has a
  // transform attribute it would replace the position.
  let pieces = 0;
  const appear = (svg: string) => {
    if (!card.animate) return svg;
    const delay = Math.min(pieces++ * STAGGER_MS, MAX_DELAY_MS);
    return `<g class="gs-in"${delay ? ` style="animation-delay:${delay}ms"` : ''}>${svg}</g>`;
  };
  let y = pad;
  const cardScale = card.textSize / 100;
  if (card.title) {
    const size = 20 * cardScale;
    parts.push(appear(text(pad, y + 18 * cardScale, truncate(card.title, width - pad * 2, size, true), { size: round(size), color: theme.title, weight: 700 })));
    y += 38 * cardScale;
  }

  if (!card.widgets.length) {
    parts.push(text(pad, y + 16, 'Add a widget to show something here.', { color: theme.muted }));
    y += 26;
  }

  type Placed = { x: number; w: number; height: number; svg: string };
  let row: Placed[] = [];
  let used = 0;
  const flush = () => {
    if (!row.length) return;
    const rowH = Math.max(...row.map((p) => p.height));
    for (const p of row) {
      const panel = panels
        ? `<rect x="0.5" y="0.5" width="${round(p.w - 1)}" height="${round(rowH - 1)}" rx="${Math.min(card.borderRadius, 12)}" fill="${esc(theme.panel)}" stroke="${esc(theme.border)}" stroke-opacity="0.7"/>`
        : '';
      parts.push(`<g transform="translate(${round(p.x)} ${round(y)})">${appear(`${panel}<g transform="translate(${inner} ${inner})">${p.svg}</g>`)}</g>`);
    }
    y += rowH + GAP;
    row = [];
    used = 0;
  };

  card.widgets.forEach((w) => {
    const span = Math.min(w.span, columns);
    if (used + span > columns) flush();
    const boxW = span * colW + (span - 1) * GAP;
    // A widget is drawn at its normal sizes into a narrower box and then scaled
    // up (or down), so text, icons and charts keep their proportions and every
    // renderer lays itself out as usual.
    const scale = (w.textSize || card.textSize) / 100;
    const ctx: RenderCtx = { theme, width: (boxW - inner * 2) / scale, compact: card.compactNumbers, uid: `gs-${w.id}`, now };
    const heading = widgetHeading(w, opts.names);
    const custom = opts.custom?.get(w.id);
    const body = custom ? custom(ctx) : renderWidget(w, data.get(w.id), ctx);
    let svg = '';
    let top = 0;
    if (heading) {
      const withIcon = w.type === 'repo-overview';
      const textX = withIcon ? 24 : 0;
      svg += (withIcon ? icon('repo', 0, 2, theme.icon) : '') + text(textX, 15, truncate(heading, ctx.width - textX, HEADING_SIZE, true), { size: HEADING_SIZE, color: theme.title, weight: 700 });
      top = HEADING_HEIGHT;
    }
    svg += `<g transform="translate(0 ${top})">${body.svg}</g>`;
    if (scale !== 1) svg = `<g transform="scale(${round(scale)})">${svg}</g>`;
    row.push({ x: pad + used * (colW + GAP), w: boxW, height: (top + body.height) * scale + inner * 2, svg });
    used += span;
  });
  flush();
  if (card.widgets.length) y -= GAP;
  if (card.credit && opts.credit) {
    y += 8;
    parts.push(appear(text(width - pad, y + 10, `Made with ${opts.credit}`, { size: 10, color: theme.muted, anchor: 'end' })));
    y += 12;
  }
  const height = Math.ceil(y + pad);

  const radius = card.borderRadius;
  const label = card.title || card.name;
  const background = card.gradient
    ? `<defs><linearGradient id="gs-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${esc(theme.bg)}"/><stop offset="1" stop-color="${esc(theme.bg2)}"/></linearGradient></defs><rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="${radius}" fill="url(#gs-bg)"`
    : `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="${radius}" fill="${esc(theme.bg)}"`;
  const border = card.hideBorder ? ' stroke="none"/>' : ` stroke="${esc(theme.border)}"/>`;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" role="img" aria-label="${esc(label)}">` +
    `<title>${esc(label)}</title>` +
    (card.animate ? ANIMATION_STYLE : '') +
    background +
    border +
    `<g font-family="${esc(FONT_STACKS[card.font])}">${parts.join('')}</g>` +
    '</svg>'
  );
}
