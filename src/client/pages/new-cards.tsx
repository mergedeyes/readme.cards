import { useEffect, useMemo, useState } from 'preact/hooks';
import type { RepoListItem } from '../../shared/api.ts';
import { MAX_WIDGETS, newCard, newWidget, type CardConfig, type WidgetConfig } from '../../shared/card.ts';
import { THEMES } from '../../shared/themes.ts';
import { WIDGETS, WIDGET_TYPES, widgetSpec, type WidgetType } from '../../shared/widgets.ts';
import { api, loadRepos, RequestError } from '../api.ts';
import { Spinner, toast } from '../components/ui.tsx';
import { navigate } from '../router.tsx';

type Mode = 'single' | 'per-repo' | 'per-widget';

const MODES: { id: Mode; title: string; text: string }[] = [
  { id: 'single', title: 'One big card', text: 'Every widget on one card, in columns.' },
  { id: 'per-repo', title: 'One card per repo', text: 'A card for each repo, plus one for your profile widgets.' },
  { id: 'per-widget', title: 'One card per widget', text: 'Small separate cards to arrange yourself.' },
];

const repoName = (full: string) => full.split('/')[1] ?? full;

// Orders widgets so half-width ones pair up: when the next widget does not fit
// beside the previous one, the first later widget that does is pulled forward.
function pack(widgets: WidgetConfig[], columns: number): WidgetConfig[] {
  const rest = [...widgets];
  const out: WidgetConfig[] = [];
  let used = 0;
  while (rest.length) {
    const i = rest.findIndex((w) => used + w.span <= columns);
    if (i === -1) {
      used = 0;
      continue;
    }
    const [w] = rest.splice(i, 1);
    out.push(w!);
    used = used + w!.span >= columns ? 0 : used + w!.span;
  }
  return out;
}

function layout(widgets: WidgetConfig[], name: string, theme: string): CardConfig {
  const columns = widgets.length > 1 ? 2 : 1;
  const sized = widgets.map((w) => ({ ...w, span: Math.min(widgetSpec(w.type)!.defaultSpan, columns) }));
  return newCard(pack(sized, columns), { name, theme, columns, width: columns > 1 ? 1000 : 495 });
}

export function buildCards(mode: Mode, types: WidgetType[], repos: string[], theme: string): CardConfig[] {
  const ordered = WIDGET_TYPES.filter((t) => types.includes(t));
  const profileTypes = ordered.filter((t) => widgetSpec(t)!.scope !== 'repo');
  const repoTypes = ordered.filter((t) => widgetSpec(t)!.scope === 'repo');
  const repoWidgets = (repo: string) => repoTypes.map((t) => newWidget(t, repo));
  const profileWidgets = () => profileTypes.map((t) => newWidget(t));

  if (mode === 'single') {
    const widgets = [...profileWidgets(), ...repos.flatMap(repoWidgets)];
    return widgets.length ? [layout(widgets, repos.length === 1 && !profileTypes.length ? repoName(repos[0]!) : 'My GitHub card', theme)] : [];
  }
  if (mode === 'per-repo') {
    const cards = profileTypes.length ? [layout(profileWidgets(), 'My profile', theme)] : [];
    return [...cards, ...(repoTypes.length ? repos.map((r) => layout(repoWidgets(r), repoName(r), theme)) : [])];
  }
  return [
    ...profileTypes.map((t) => layout([newWidget(t)], widgetSpec(t)!.label, theme)),
    ...repos.flatMap((r) => repoTypes.map((t) => layout([newWidget(t, r)], `${repoName(r)} · ${widgetSpec(t)!.label}`, theme))),
  ];
}

export function NewCardsPage({ preselectedRepo }: { preselectedRepo: string | null }) {
  const [mode, setMode] = useState<Mode>(preselectedRepo ? 'per-repo' : 'single');
  const [types, setTypes] = useState<WidgetType[]>(
    preselectedRepo ? ['repo-overview', 'repo-loc', 'repo-contributors', 'repo-actions'] : ['profile-header', 'profile-stats', 'top-languages', 'heatmap'],
  );
  const [selectedRepos, setSelectedRepos] = useState<string[]>(preselectedRepo ? [preselectedRepo] : []);
  const [theme, setTheme] = useState('github-dark');
  const [repos, setRepos] = useState<RepoListItem[] | null>(null);
  const [repoError, setRepoError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadRepos().then(setRepos, (err: Error) => setRepoError(err.message));
  }, []);

  const needsRepos = types.some((t) => widgetSpec(t)!.scope === 'repo');
  const cards = useMemo(() => buildCards(mode, types, needsRepos ? selectedRepos : [], theme), [mode, types, selectedRepos, theme, needsRepos]);
  const tooBig = cards.some((c) => c.widgets.length > MAX_WIDGETS);
  const missingRepos = needsRepos && selectedRepos.length === 0;

  const toggleType = (t: WidgetType) => setTypes((list) => (list.includes(t) ? list.filter((x) => x !== t) : [...list, t]));
  const toggleRepo = (r: string) => setSelectedRepos((list) => (list.includes(r) ? list.filter((x) => x !== r) : [...list, r]));

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const created = await api.createCards(cards);
      toast(created.length === 1 ? 'Card created' : `${created.length} cards created`);
      if (created.length === 1) navigate(`/cards/${created[0]!.id}`);
      else navigate(`/cards?new=${created.map((c) => c.id).join(',')}`);
    } catch (err) {
      setError(err instanceof RequestError && err.details.length ? `${err.message} ${err.details.join('; ')}` : (err as Error).message);
      setBusy(false);
    }
  }

  const shownRepos = (repos ?? []).filter((r) => r.fullName.toLowerCase().includes(filter.toLowerCase()));
  const groups: [string, typeof WIDGETS][] = [
    ['Profile', WIDGETS.filter((w) => w.scope === 'profile')],
    ['Repository', WIDGETS.filter((w) => w.scope === 'repo')],
    ['Other', WIDGETS.filter((w) => w.scope === 'any')],
  ];

  return (
    <div class="page wizard">
      <div class="page-head">
        <div>
          <h1>New cards</h1>
          <p>Choose a layout, the widgets and the repositories. You can change every detail afterwards.</p>
        </div>
      </div>

      <section class="panel">
        <div class="eyebrow">
          <span class="num">01</span> Layout
        </div>
        <h2>What should the app make?</h2>
        <div class="mode-options">
          {MODES.map((m) => (
            <button type="button" key={m.id} class={`option-card ${mode === m.id ? 'on' : ''}`} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
              <strong>{m.title}</strong>
              <span>{m.text}</span>
            </button>
          ))}
        </div>
      </section>

      <section class="panel">
        <div class="eyebrow">
          <span class="num">02</span> Widgets
        </div>
        <h2>Which widgets?</h2>
        {groups.map(([title, list]) => (
          <div key={title}>
            <div class="group-title">{title}</div>
            <div class="widget-picker">
              {list.map((w) => {
                const on = types.includes(w.type);
                return (
                  <button type="button" key={w.type} class={`widget-tile ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggleType(w.type)}>
                    {on ? <span class="tick">✓</span> : null}
                    <img src={`/api/samples/${w.type}.svg?theme=${theme}`} alt="" loading="lazy" />
                    <div>
                      <strong>{w.label}</strong>
                      <div class="muted small">{w.description}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      {needsRepos ? (
        <section class="panel">
          <div class="eyebrow">
            <span class="num">03</span> Repositories
          </div>
          <h2>Which repositories?</h2>
          {repoError ? <div class="banner error">{repoError}</div> : null}
          {!repos && !repoError ? <Spinner /> : null}
          {repos ? (
            <>
              <div class="row" style={{ marginBottom: '12px' }}>
                <input type="search" placeholder="Filter repositories" value={filter} onInput={(e) => setFilter(e.currentTarget.value)} style={{ maxWidth: '320px' }} />
                <span class="muted small">{selectedRepos.length} selected</span>
                {selectedRepos.length ? (
                  <button class="btn ghost small" onClick={() => setSelectedRepos([])}>
                    Clear
                  </button>
                ) : null}
              </div>
              <div class="repo-check-list">
                {shownRepos.map((r) => (
                  <label class="check small" key={r.fullName} title={r.description ?? ''}>
                    <input type="checkbox" checked={selectedRepos.includes(r.fullName)} onChange={() => toggleRepo(r.fullName)} />
                    <span>
                      {r.owned ? repoName(r.fullName) : r.fullName}
                      {r.isFork ? <span class="muted"> · fork</span> : null}
                    </span>
                  </label>
                ))}
                {!shownRepos.length ? <span class="muted small">No repositories match.</span> : null}
              </div>
            </>
          ) : null}
        </section>
      ) : null}

      <section class="panel">
        <div class="eyebrow">
          <span class="num">{needsRepos ? '04' : '03'}</span> Theme
        </div>
        <h2>Which colours?</h2>
        <select value={theme} onChange={(e) => setTheme(e.currentTarget.value)} style={{ maxWidth: '320px' }}>
          {THEMES.map((t) => (
            <option value={t.id} key={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </section>

      {error ? <div class="banner error">{error}</div> : null}
      <div class="sticky-foot">
        <span class="muted">
          {missingRepos
            ? 'Choose at least one repository for the repository widgets.'
            : tooBig
              ? `A card can hold at most ${MAX_WIDGETS} widgets. Choose fewer, or make one card per repo.`
              : cards.length
                ? `This makes ${cards.length} card${cards.length === 1 ? '' : 's'} with ${cards.reduce((n, c) => n + c.widgets.length, 0)} widgets.`
                : 'Choose at least one widget.'}
        </span>
        <button class="btn primary" disabled={busy || !cards.length || tooBig || missingRepos} onClick={create}>
          {busy ? 'Creating…' : cards.length > 1 ? `Create ${cards.length} cards` : 'Create card'}
        </button>
      </div>
    </div>
  );
}
