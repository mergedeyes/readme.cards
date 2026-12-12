import { useEffect, useRef, useState } from 'preact/hooks';
import type { Me, RepoListItem } from '../../shared/api.ts';
import type { Field } from '../../shared/fields.ts';
import { CARD_FIELDS, COLOR_FIELDS, MAX_WIDGETS, MIN_TEXT_SIZE, newWidget, WIDGET_COMMON_FIELDS, withoutAnimation, type CardConfig, type WidgetConfig } from '../../shared/card.ts';
import { findTheme, THEMES, type ThemeColors } from '../../shared/themes.ts';
import { WIDGETS, widgetSpec, type WidgetType } from '../../shared/widgets.ts';
import { api, cardUrl, loadRepos, RequestError } from '../api.ts';
import { FieldInput, FieldsForm } from '../components/fields.tsx';
import { copyText, download, PageLoading, slug, Spinner, svgToPng, toast } from '../components/ui.tsx';
import { Link, navigate, setLeaveGuard } from '../router.tsx';

const commonField = (key: string): Field => WIDGET_COMMON_FIELDS.find((f) => f.key === key)!;

function describeError(err: unknown): string {
  if (err instanceof RequestError && err.details.length) return `${err.message} ${err.details.join('; ')}`;
  return (err as Error).message;
}

// Renders the card on the server while it is being edited. Requests are
// debounced and the previous one is cancelled, so typing stays smooth.
function usePreview(config: CardConfig | null) {
  const [svg, setSvg] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The fade-in plays in the first preview only; replaying it after every edit
  // would make the preview flicker.
  const played = useRef(false);
  const key = config ? JSON.stringify(config) : '';

  useEffect(() => {
    if (!config) return;
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        setSvg(await api.preview(config, controller.signal));
        setError(null);
      } catch (err) {
        if (!controller.signal.aborted) setError(describeError(err));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key]);

  useEffect(() => {
    if (!svg) return;
    const next = URL.createObjectURL(new Blob([played.current ? withoutAnimation(svg) : svg], { type: 'image/svg+xml' }));
    played.current = true;
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [svg]);

  return { svg, url, loading, error };
}

function ThemeGrid({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <div class="theme-grid">
      {THEMES.map((t) => (
        <button
          type="button"
          key={t.id}
          class={`theme-swatch ${value === t.id ? 'on' : ''}`}
          style={{ background: t.colors.bg, color: t.colors.text, borderColor: t.colors.border }}
          aria-pressed={value === t.id}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          <span class="bars">
            <span style={{ background: t.colors.title }} />
            <span style={{ background: t.colors.icon }} />
            <span style={{ background: t.colors.accent }} />
          </span>
        </button>
      ))}
    </div>
  );
}

function WidgetItem(props: {
  widget: WidgetConfig;
  index: number;
  total: number;
  open: boolean;
  columns: number;
  cardTextSize: number;
  repos: RepoListItem[];
  languages: string[];
  dragging: boolean;
  dropTarget: boolean;
  onToggle: () => void;
  onChange: (w: WidgetConfig) => void;
  onRemove: () => void;
  onMove: (to: number) => void;
  drag: {
    onDragStart: (e: DragEvent) => void;
    onDragOver: (e: DragEvent) => void;
    onDrop: (e: DragEvent) => void;
    onDragEnd: () => void;
  };
}) {
  const { widget: w, index, total } = props;
  const spec = widgetSpec(w.type)!;
  const repoOptions = [...props.repos].sort((a, b) => Number(b.owned) - Number(a.owned));
  if (w.repo && !repoOptions.some((r) => r.fullName === w.repo)) repoOptions.unshift({ fullName: w.repo, owned: false } as RepoListItem);
  const subtitle = spec.scope === 'repo' ? (w.repo ?? 'Choose a repository') : w.title || spec.description;
  // The real heading uses the repo's display name and your name; the hint only
  // needs to show the shape.
  const defaultHeading = spec.defaultTitle ? spec.defaultTitle.replace('{repo}', w.repo?.split('/')[1] ?? 'repo').replace('{user}', 'Your name') : 'No heading';

  return (
    <div
      class={`widget-item ${props.dragging ? 'dragging' : ''} ${props.dropTarget ? 'drop-target' : ''}`}
      onDragOver={props.drag.onDragOver}
      onDrop={props.drag.onDrop}
    >
      <header draggable onDragStart={props.drag.onDragStart} onDragEnd={props.drag.onDragEnd}>
        <span class="grip" title="Drag to reorder" aria-hidden="true">
          ⋮⋮
        </span>
        <button type="button" class="title" onClick={props.onToggle} aria-expanded={props.open}>
          {spec.label}
          <small>{subtitle}</small>
        </button>
        <button type="button" class="btn ghost icon" disabled={index === 0} onClick={() => props.onMove(index - 1)} aria-label="Move up">
          ↑
        </button>
        <button type="button" class="btn ghost icon" disabled={index === total - 1} onClick={() => props.onMove(index + 1)} aria-label="Move down">
          ↓
        </button>
        <button type="button" class="btn ghost icon" onClick={props.onRemove} aria-label={`Remove ${spec.label}`}>
          ✕
        </button>
      </header>
      {props.open ? (
        <div class="body">
          <div class="fields" style={{ marginTop: '10px' }}>
            {spec.scope === 'repo' ? (
              <label class="field">
                <span class="label">Repository</span>
                <select value={w.repo ?? ''} onChange={(e) => props.onChange({ ...w, repo: e.currentTarget.value || undefined })}>
                  {!w.repo ? <option value="">Choose a repository</option> : null}
                  {repoOptions.map((r) => (
                    <option value={r.fullName} key={r.fullName}>
                      {r.fullName}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <FieldInput
              field={{ ...commonField('title'), placeholder: defaultHeading } as Field}
              value={w.title}
              onChange={(v) => props.onChange({ ...w, title: v as string })}
            />
            <FieldInput field={commonField('hideTitle')} value={w.hideTitle} onChange={(v) => props.onChange({ ...w, hideTitle: v as boolean })} />
            {props.columns > 1 ? (
              <FieldInput
                field={{ ...commonField('span'), max: props.columns } as Field}
                value={Math.min(w.span, props.columns)}
                onChange={(v) => props.onChange({ ...w, span: v as number })}
              />
            ) : null}
            <FieldInput
              field={{ key: 'ownTextSize', label: 'Own text size', kind: 'toggle', default: false, help: 'Off uses the text size of the card.' }}
              value={w.textSize > 0}
              onChange={(v) => props.onChange({ ...w, textSize: v ? props.cardTextSize : 0 })}
            />
            {w.textSize > 0 ? (
              <FieldInput field={{ ...commonField('textSize'), min: MIN_TEXT_SIZE } as Field} value={w.textSize} onChange={(v) => props.onChange({ ...w, textSize: v as number })} />
            ) : null}
            <FieldsForm
              fields={spec.fields}
              values={w.options}
              onChange={(key, value) => props.onChange({ ...w, options: { ...w.options, [key]: value } })}
              suggestions={{ hide: props.languages }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function EmbedPanel({ me, id, name, credit, svg, dirty }: { me: Me; id: string; name: string; credit: boolean; svg: string | null; dirty: boolean }) {
  const [tab, setTab] = useState<'markdown' | 'html' | 'url' | 'picture'>('markdown');
  const [lightTheme, setLightTheme] = useState('github-light');
  const [darkTheme, setDarkTheme] = useState('github-dark');
  const url = cardUrl(me.baseUrl, id);
  const alt = name.replace(/["[\]<>]/g, '');
  // With the credit line on, a click on the card leads to this site. GitHub
  // shows the card as a plain image, so a link inside the SVG cannot be clicked.
  const site = me.baseUrl;
  const picture = `<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="${cardUrl(me.baseUrl, id, darkTheme)}" />\n  <img src="${cardUrl(me.baseUrl, id, lightTheme)}" alt="${alt}" />\n</picture>`;
  const code = {
    markdown: credit ? `[![${alt}](${url})](${site})` : `![${alt}](${url})`,
    html: credit ? `<a href="${site}"><img src="${url}" alt="${alt}" /></a>` : `<img src="${url}" alt="${alt}" />`,
    url,
    picture: credit ? `<a href="${site}">\n${picture}\n</a>` : picture,
  }[tab];

  async function png() {
    if (!svg) return;
    try {
      download(`${slug(name)}.png`, await svgToPng(svg, 2));
    } catch (err) {
      toast((err as Error).message);
    }
  }

  return (
    <div class="embed">
      <div class="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div class="segmented">
          {(
            [
              ['markdown', 'Markdown'],
              ['html', 'HTML'],
              ['url', 'Link'],
              ['picture', 'Light + dark'],
            ] as const
          ).map(([value, label]) => (
            <button type="button" key={value} class={tab === value ? 'on' : ''} onClick={() => setTab(value)}>
              {label}
            </button>
          ))}
        </div>
        <div class="actions">
          <button class="btn small" disabled={!svg} onClick={() => svg && download(`${slug(name)}.svg`, new Blob([svg], { type: 'image/svg+xml' }))}>
            Download SVG
          </button>
          <button class="btn small" disabled={!svg} onClick={png}>
            Download PNG
          </button>
        </div>
      </div>
      {tab === 'picture' ? (
        <div class="row small">
          <span class="muted">Light mode:</span>
          <select value={lightTheme} onChange={(e) => setLightTheme(e.currentTarget.value)} style={{ maxWidth: '180px' }}>
            {THEMES.map((t) => (
              <option value={t.id} key={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <span class="muted">Dark mode:</span>
          <select value={darkTheme} onChange={(e) => setDarkTheme(e.currentTarget.value)} style={{ maxWidth: '180px' }}>
            {THEMES.map((t) => (
              <option value={t.id} key={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div class="code">
        <pre>{code}</pre>
        <button class="btn" onClick={() => copyText(code)}>
          Copy
        </button>
      </div>
      <div class="muted small">
        {dirty
          ? 'Save to publish your changes to the live link. The downloads already include them.'
          : 'The link always shows the saved card with fresh data. GitHub keeps a cached copy of README images for a while, so changes can take some time to appear there.'}
        {tab === 'picture' ? ' The theme picked here replaces the card’s own colours.' : ''}
      </div>
    </div>
  );
}

// JSON with object keys sorted. The server stores some objects, such as the
// custom colours, in its own key order, so plain JSON of an unchanged card could
// differ from the saved one and the card would look unsaved.
function configKey(config: CardConfig): string {
  return JSON.stringify(config, (_key, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : value,
  );
}

export function EditorPage({ id, me }: { id: string; me: Me }) {
  const [config, setConfig] = useState<CardConfig | null>(null);
  const [savedJson, setSavedJson] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [repos, setRepos] = useState<RepoListItem[]>([]);
  const [openWidget, setOpenWidget] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [backdrop, setBackdrop] = useState<'readme-dark' | 'readme-light' | 'checker'>('readme-dark');
  const preview = usePreview(config);
  const dirty = config !== null && configKey(config) !== savedJson;

  useEffect(() => {
    api.card(id).then(
      (record) => {
        setConfig(record.config);
        setSavedJson(configKey(record.config));
        setBackdrop(findTheme(record.config.theme).light ? 'readme-light' : 'readme-dark');
      },
      (err: Error) => setLoadError(err.message),
    );
    loadRepos().then(setRepos, () => setRepos([]));
  }, [id]);

  useEffect(() => {
    setLeaveGuard(dirty ? () => confirm('You have unsaved changes. Leave without saving?') : null);
    if (!dirty) return () => setLeaveGuard(null);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => {
      removeEventListener('beforeunload', warn);
      setLeaveGuard(null);
    };
  }, [dirty]);

  async function save() {
    if (!config || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const sent = config;
      const record = await api.saveCard(id, sent);
      setSavedJson(configKey(record.config));
      // Take the stored version, which the server may have tidied, unless the
      // card was changed while it was being saved.
      setConfig((current) => (current === sent ? record.config : current));
      toast('Saved');
    } catch (err) {
      setSaveError(describeError(err));
    } finally {
      setSaving(false);
    }
  }

  // Ctrl+S calls the save of the latest render. A listener added in an effect
  // could still hold an older one right after an edit, and save the card as it
  // was before that edit.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        void saveRef.current();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  if (loadError) {
    return (
      <div class="page">
        <div class="banner error">{loadError}</div>
        <Link href="/cards">← Back to your cards</Link>
      </div>
    );
  }
  if (!config) return <PageLoading />;

  const set = <K extends keyof CardConfig>(key: K, value: CardConfig[K]) => setConfig({ ...config, [key]: value });
  const setWidgets = (widgets: WidgetConfig[]) => setConfig({ ...config, widgets });
  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= config.widgets.length) return;
    const list = [...config.widgets];
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item!);
    setWidgets(list);
  };
  const defaultRepo = () => [...config.widgets].reverse().find((w) => w.repo)?.repo ?? repos.find((r) => r.owned)?.fullName ?? repos[0]?.fullName;
  const add = (type: WidgetType) => {
    const w = newWidget(type, defaultRepo());
    w.span = Math.min(widgetSpec(type)!.defaultSpan, config.columns);
    setWidgets([...config.widgets, w]);
    setOpenWidget(w.id);
    setAdding(false);
  };
  const theme = findTheme(config.theme);
  const languages = [...new Set(repos.flatMap((r) => r.languages))].sort();
  const size = preview.svg?.match(/width="(\d+)" height="(\d+)"/);

  async function remove() {
    if (!confirm(`Delete "${config!.name}"? READMEs that show it will show "card not found" instead.`)) return;
    await api.deleteCard(id);
    setSavedJson(configKey(config!));
    setLeaveGuard(null);
    toast('Card deleted');
    navigate('/cards');
  }

  return (
    <div class="editor">
      <aside class="sidebar">
        <div class="editor-head">
          <Link href="/cards" class="btn ghost icon" title="Back to your cards">
            ←
          </Link>
          <input type="text" value={config.name} maxLength={80} aria-label="Card name" onInput={(e) => set('name', e.currentTarget.value)} />
          <span class={`status ${dirty ? 'dirty' : ''}`}>{saving ? 'Saving…' : dirty ? 'Unsaved' : 'Saved'}</span>
          <button class="btn primary small" disabled={!dirty || saving} onClick={save} title="Save (Ctrl+S)">
            Save
          </button>
        </div>
        {saveError ? (
          <div class="banner error" style={{ margin: '12px' }}>
            {saveError}
          </div>
        ) : null}

        <details open>
          <summary>Widgets ({config.widgets.length})</summary>
          <div class="section-body">
            <div class="widget-list">
              {config.widgets.map((w, i) => (
                <WidgetItem
                  key={w.id}
                  widget={w}
                  index={i}
                  total={config.widgets.length}
                  open={openWidget === w.id}
                  columns={config.columns}
                  cardTextSize={config.textSize}
                  repos={repos}
                  languages={languages}
                  dragging={dragFrom === i}
                  dropTarget={dragOver === i && dragFrom !== i}
                  onToggle={() => setOpenWidget(openWidget === w.id ? null : w.id)}
                  onChange={(next) => setWidgets(config.widgets.map((x) => (x.id === w.id ? next : x)))}
                  onRemove={() => setWidgets(config.widgets.filter((x) => x.id !== w.id))}
                  onMove={(to) => move(i, to)}
                  drag={{
                    onDragStart: (e) => {
                      setDragFrom(i);
                      e.dataTransfer?.setData('text/plain', String(i));
                      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
                    },
                    onDragOver: (e) => {
                      if (dragFrom === null) return;
                      e.preventDefault();
                      setDragOver(i);
                    },
                    onDrop: (e) => {
                      e.preventDefault();
                      if (dragFrom !== null) move(dragFrom, i);
                      setDragFrom(null);
                      setDragOver(null);
                    },
                    onDragEnd: () => {
                      setDragFrom(null);
                      setDragOver(null);
                    },
                  }}
                />
              ))}
            </div>
            {config.widgets.length < MAX_WIDGETS ? (
              <button class="btn" style={{ marginTop: '10px', width: '100%' }} onClick={() => setAdding(!adding)} aria-expanded={adding}>
                {adding ? 'Close' : '+ Add widget'}
              </button>
            ) : (
              <p class="muted small">A card can hold {MAX_WIDGETS} widgets.</p>
            )}
            {adding ? (
              <div class="add-menu">
                {(
                  [
                    ['Profile', 'profile'],
                    ['Repository', 'repo'],
                    ['Other', 'any'],
                  ] as const
                ).map(([title, scope]) => (
                  <div key={scope}>
                    <h4>{title}</h4>
                    {WIDGETS.filter((w) => w.scope === scope).map((w) => (
                      <button type="button" key={w.type} onClick={() => add(w.type)}>
                        {w.label}
                        <small>{w.description}</small>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </details>

        <details open>
          <summary>Card</summary>
          <div class="section-body">
            <FieldsForm
              fields={CARD_FIELDS.filter((f) => f.key !== 'name' && f.key !== 'theme')}
              values={config as unknown as Record<string, unknown>}
              onChange={(key, value) => setConfig({ ...config, [key]: value })}
            />
            <div class="presets" style={{ marginTop: '10px' }}>
              <span class="muted small">Width presets:</span>
              {(
                [
                  [495, 'Half README'],
                  [1000, 'Full README'],
                  [1200, 'Wide'],
                ] as const
              ).map(([width, label]) => (
                <button class="btn small" key={width} onClick={() => set('width', width)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </details>

        <details open>
          <summary>Theme</summary>
          <div class="section-body">
            <ThemeGrid value={config.theme} onChange={(t) => set('theme', t)} />
            <details style={{ border: 0, marginTop: '12px' }}>
              <summary style={{ padding: '8px 0', fontWeight: 600 }}>Custom colours</summary>
              <FieldsForm
                fields={COLOR_FIELDS}
                values={config.colors}
                colorFallbacks={theme.colors as unknown as Record<string, string>}
                onChange={(key, value) => {
                  const colors = { ...config.colors };
                  if (value) colors[key as keyof ThemeColors] = value as string;
                  else delete colors[key as keyof ThemeColors];
                  set('colors', colors);
                }}
              />
            </details>
          </div>
        </details>

        <details>
          <summary>Danger zone</summary>
          <div class="section-body">
            <button class="btn danger" onClick={remove}>
              Delete this card
            </button>
          </div>
        </details>
      </aside>

      <main class="stage">
        <div class="stage-bar">
          <div class="row">
            <strong>Preview</strong>
            {size ? (
              <span class="muted small mono">
                {size[1]} × {size[2]}
              </span>
            ) : null}
          </div>
          <div class="segmented" aria-label="Preview background">
            {(
              [
                ['readme-dark', 'Dark README'],
                ['readme-light', 'Light README'],
                ['checker', 'Transparent'],
              ] as const
            ).map(([value, label]) => (
              <button type="button" key={value} class={backdrop === value ? 'on' : ''} onClick={() => setBackdrop(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div class={`canvas ${backdrop}`}>
          {preview.loading ? (
            <div class="loading">
              <Spinner /> Loading data from GitHub…
            </div>
          ) : null}
          {preview.error ? <div class="banner error">{preview.error}</div> : null}
          {preview.url ? <img src={preview.url} alt="Card preview" style={{ opacity: preview.loading ? 0.6 : 1 }} /> : !preview.error ? <Spinner /> : null}
        </div>
        <EmbedPanel me={me} id={id} name={config.name} credit={config.credit} svg={preview.svg} dirty={dirty} />
      </main>
    </div>
  );
}
