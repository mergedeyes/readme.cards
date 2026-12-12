import { defaults, sanitize, type Field, type Sanitized, type Values } from './fields.ts';
import { COLOR_KEYS, COLOR_LABELS, DEFAULT_THEME, THEMES, type ThemeColors } from './themes.ts';
import { isWidgetType, widgetSpec, type WidgetType } from './widgets.ts';

export const MAX_WIDGETS = 16;
export const MAX_CARDS_PER_USER = 200;

// owner/name as GitHub allows it: owners are letters, digits and dashes, repo
// names may also hold dots and underscores.
export const REPO_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;

export function isRepoName(value: unknown): value is string {
  return typeof value === 'string' && REPO_PATTERN.test(value) && !value.endsWith('/.') && !value.endsWith('/..');
}

export const FONT_STACKS = {
  sans: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif",
  mono: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace",
  serif: "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif",
} as const;

export type FontName = keyof typeof FONT_STACKS;

// The fade-in lives in one <style> element with this id, so a still copy of a
// card (the PNG download, previews after the first) can leave it out.
export const ANIMATION_STYLE_ID = 'gs-anim';

export function withoutAnimation(svg: string): string {
  return svg.replace(new RegExp(`<style id="${ANIMATION_STYLE_ID}">[^<]*</style>`), '');
}

export const CARD_FIELDS: Field[] = [
  { key: 'name', label: 'Name', kind: 'text', maxLength: 80, default: 'Untitled card', help: 'Only you see this.' },
  { key: 'title', label: 'Card title', kind: 'text', maxLength: 80, default: '', placeholder: 'No title', help: 'Shown at the top of the card.' },
  { key: 'theme', label: 'Theme', kind: 'select', choices: THEMES.map((t) => ({ value: t.id, label: t.label })), default: DEFAULT_THEME },
  {
    key: 'font',
    label: 'Font',
    kind: 'select',
    choices: [
      { value: 'sans', label: 'Sans serif' },
      { value: 'mono', label: 'Monospace' },
      { value: 'serif', label: 'Serif' },
    ],
    default: 'sans',
  },
  { key: 'textSize', label: 'Text size', kind: 'number', min: 80, max: 150, step: 5, default: 100, help: 'In percent. Text, icons and charts grow together, so less fits on a line.' },
  { key: 'width', label: 'Width', kind: 'number', min: 300, max: 1400, step: 1, default: 495, help: 'In pixels. 495 fits two cards side by side in a README, 1000 fills the width.' },
  { key: 'columns', label: 'Columns', kind: 'number', min: 1, max: 4, step: 1, default: 1 },
  { key: 'borderRadius', label: 'Corner radius', kind: 'number', min: 0, max: 32, step: 1, default: 8 },
  { key: 'hideBorder', label: 'Hide border', kind: 'toggle', default: false },
  { key: 'gradient', label: 'Background gradient', kind: 'toggle', default: false },
  { key: 'panels', label: 'Panel behind each widget', kind: 'toggle', default: true, help: 'Only on cards with more than one widget.' },
  { key: 'compactNumbers', label: 'Short numbers (1.2k)', kind: 'toggle', default: true },
  { key: 'animate', label: 'Fade in when shown', kind: 'toggle', default: true, help: 'The widgets appear one after another when the card loads. Readers who turned on reduced motion see the card at once.' },
  { key: 'credit', label: 'Show where the card comes from', kind: 'toggle', default: true, help: 'A small line at the bottom, so others can make their own.' },
];

export const COLOR_FIELDS: Field[] = COLOR_KEYS.map((key) => ({ key, label: COLOR_LABELS[key], kind: 'color' as const, default: '' }));

export const WIDGET_COMMON_FIELDS: Field[] = [
  { key: 'title', label: 'Heading', kind: 'text', maxLength: 80, default: '', placeholder: 'Default heading' },
  { key: 'hideTitle', label: 'Hide heading', kind: 'toggle', default: false },
  { key: 'span', label: 'Columns taken', kind: 'number', min: 1, max: 4, step: 1, default: 1 },
  // 0 follows the card's text size; anything else replaces it for this widget.
  { key: 'textSize', label: 'Text size', kind: 'number', min: 0, max: 150, step: 5, default: 0, help: 'In percent, for this widget only.' },
];

export const MIN_TEXT_SIZE = 80;

export interface WidgetConfig {
  id: string;
  type: WidgetType;
  // Only for repo widgets: owner/name.
  repo?: string;
  title: string;
  hideTitle: boolean;
  span: number;
  // Percent; 0 means "same as the card".
  textSize: number;
  options: Values;
}

export interface CardConfig {
  name: string;
  title: string;
  theme: string;
  font: FontName;
  // Percent; scales each widget and the card title.
  textSize: number;
  width: number;
  columns: number;
  borderRadius: number;
  hideBorder: boolean;
  gradient: boolean;
  panels: boolean;
  compactNumbers: boolean;
  animate: boolean;
  credit: boolean;
  colors: Partial<ThemeColors>;
  widgets: WidgetConfig[];
}

const WIDGET_ID = /^[A-Za-z0-9_-]{1,24}$/;

export function sanitizeCard(input: unknown): Sanitized<CardConfig> {
  const source = input !== null && typeof input === 'object' ? (input as Values) : {};
  const card = sanitize(CARD_FIELDS, source);
  const colors = sanitize(COLOR_FIELDS, source.colors, 'colors.');
  const errors = [...card.errors, ...colors.errors];

  const widgets: WidgetConfig[] = [];
  const rawWidgets = Array.isArray(source.widgets) ? source.widgets : [];
  if (!Array.isArray(source.widgets)) errors.push('widgets: must be a list');
  if (rawWidgets.length > MAX_WIDGETS) errors.push(`widgets: a card may have at most ${MAX_WIDGETS} widgets`);
  const seen = new Set<string>();
  rawWidgets.slice(0, MAX_WIDGETS).forEach((raw: unknown, i: number) => {
    const w = raw !== null && typeof raw === 'object' ? (raw as Values) : {};
    const where = `widgets[${i}].`;
    if (!isWidgetType(w.type)) {
      errors.push(`${where}type: unknown widget type`);
      return;
    }
    const spec = widgetSpec(w.type)!;
    let id = typeof w.id === 'string' && WIDGET_ID.test(w.id) ? w.id : '';
    if (!id || seen.has(id)) {
      if (w.id !== undefined) errors.push(`${where}id: must be unique and use only letters, digits, _ and -`);
      id = `w${i}`;
      while (seen.has(id)) id += '_';
    }
    seen.add(id);
    const common = sanitize(WIDGET_COMMON_FIELDS, w, where);
    const options = sanitize(spec.fields, w.options, `${where}options.`);
    errors.push(...common.errors, ...options.errors);
    let textSize = common.value.textSize as number;
    if (textSize !== 0 && textSize < MIN_TEXT_SIZE) {
      errors.push(`${where}textSize: must be 0 (same as the card) or between ${MIN_TEXT_SIZE} and 150`);
      textSize = 0;
    }
    const widget: WidgetConfig = {
      id,
      type: w.type,
      title: common.value.title as string,
      hideTitle: common.value.hideTitle as boolean,
      span: common.value.span as number,
      textSize,
      options: options.value,
    };
    if (spec.scope === 'repo') {
      if (isRepoName(w.repo)) widget.repo = w.repo;
      else errors.push(`${where}repo: choose a repository (owner/name)`);
    }
    widgets.push(widget);
  });

  const colorValues: Partial<ThemeColors> = {};
  for (const key of COLOR_KEYS) {
    const v = colors.value[key];
    if (typeof v === 'string' && v) colorValues[key] = v;
  }

  return {
    value: { ...(card.value as Omit<CardConfig, 'colors' | 'widgets'>), colors: colorValues, widgets },
    errors,
  };
}

export function newWidget(type: WidgetType, repo?: string, id?: string): WidgetConfig {
  const spec = widgetSpec(type)!;
  const widget: WidgetConfig = {
    id: id ?? `w${Math.random().toString(36).slice(2, 10)}`,
    type,
    title: '',
    hideTitle: false,
    span: 1,
    textSize: 0,
    options: defaults(spec.fields),
  };
  if (spec.scope === 'repo' && repo) widget.repo = repo;
  return widget;
}

export function newCard(widgets: WidgetConfig[], overrides: Partial<CardConfig> = {}): CardConfig {
  return {
    ...(defaults(CARD_FIELDS) as Omit<CardConfig, 'colors' | 'widgets'>),
    colors: {},
    widgets,
    ...overrides,
  };
}

// Settings the owner keeps per repository; they apply to every card that uses
// the repo.
export const REPO_SETTING_FIELDS: Field[] = [
  { key: 'displayName', label: 'Display name', kind: 'text', maxLength: 80, default: '', placeholder: 'Repo name', help: 'Used in place of the repo name in widget headings.' },
  { key: 'hideFromProfile', label: 'Leave out of profile widgets', kind: 'toggle', default: false, help: 'Not counted in Top languages, Top repositories or Total stars.' },
  { key: 'hiddenLanguages', label: 'Hidden languages', kind: 'tags', maxItems: 30, maxLength: 60, default: [], placeholder: 'e.g. Roff', help: 'Never shown for this repo, and not counted in your profile languages.' },
  { key: 'locIgnore', label: 'Paths to skip when counting lines', kind: 'tags', maxItems: 30, maxLength: 200, default: [], placeholder: 'e.g. docs/** or *.generated.ts' },
  { key: 'locIncludeData', label: 'Count data and prose files', kind: 'toggle', default: false, help: 'JSON, YAML, Markdown and similar. Off counts code and markup only.' },
];

export interface RepoSettings {
  displayName: string;
  hideFromProfile: boolean;
  hiddenLanguages: string[];
  locIgnore: string[];
  locIncludeData: boolean;
}

export function sanitizeRepoSettings(input: unknown): Sanitized<RepoSettings> {
  const r = sanitize(REPO_SETTING_FIELDS, input);
  return { value: r.value as unknown as RepoSettings, errors: r.errors };
}

export const DEFAULT_REPO_SETTINGS: RepoSettings = defaults(REPO_SETTING_FIELDS) as unknown as RepoSettings;
