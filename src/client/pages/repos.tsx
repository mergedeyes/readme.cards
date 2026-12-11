import { useEffect, useState } from 'preact/hooks';
import type { RepoListItem } from '../../shared/api.ts';
import { REPO_SETTING_FIELDS, type RepoSettings } from '../../shared/card.ts';
import { api, loadRepos, updateCachedRepoSettings, RequestError } from '../api.ts';
import { FieldsForm } from '../components/fields.tsx';
import { PageLoading, toast } from '../components/ui.tsx';
import { navigate } from '../router.tsx';

function RepoRow({ repo }: { repo: RepoListItem }) {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<RepoSettings>(repo.settings);
  const [saved, setSaved] = useState(JSON.stringify(repo.settings));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(settings) !== saved;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const result = await api.saveRepoSettings(repo.fullName, settings);
      updateCachedRepoSettings(repo.fullName, result);
      setSaved(JSON.stringify(result));
      toast('Repository settings saved');
    } catch (err) {
      setError(err instanceof RequestError && err.details.length ? err.details.join('; ') : (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const customised = saved !== JSON.stringify(REPO_SETTING_FIELDS.reduce((o, f) => ({ ...o, [f.key]: f.default }), {}));

  return (
    <article class="panel repo-row">
      <header>
        <div style={{ minWidth: 0 }}>
          <div class="repo-name">
            {repo.fullName}{' '}
            {repo.isFork ? <span class="pill">fork</span> : null} {repo.isArchived ? <span class="pill">archived</span> : null}{' '}
            {!repo.owned ? <span class="pill">organisation or shared</span> : null} {customised ? <span class="pill">custom settings</span> : null}
          </div>
          <div class="facts">
            {repo.primaryLanguage ? (
              <span>
                <span class="lang-dot" style={{ background: repo.primaryLanguage.color ?? 'var(--faint)' }} />
                {repo.primaryLanguage.name}
              </span>
            ) : null}
            <span>★ {repo.stars}</span>
            {repo.description ? <span>{repo.description}</span> : null}
          </div>
        </div>
        <div class="actions">
          <button class="btn small" onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? 'Close' : 'Settings'}
          </button>
          <button class="btn small primary" onClick={() => navigate(`/cards/new?repo=${encodeURIComponent(repo.fullName)}`)}>
            Make cards
          </button>
        </div>
      </header>
      {open ? (
        <>
          <div class="repo-settings">
            <FieldsForm
              fields={REPO_SETTING_FIELDS}
              values={settings as unknown as Record<string, unknown>}
              onChange={(key, value) => setSettings({ ...settings, [key]: value })}
              suggestions={{ hiddenLanguages: repo.languages }}
            />
          </div>
          {error ? (
            <div class="banner error" style={{ marginTop: '12px' }}>
              {error}
            </div>
          ) : null}
          <div class="actions" style={{ marginTop: '14px' }}>
            <button class="btn primary small" disabled={!dirty || busy} onClick={save}>
              {busy ? 'Saving…' : 'Save settings'}
            </button>
            <span class="muted small">Applies to every card that uses this repository.</span>
          </div>
        </>
      ) : null}
    </article>
  );
}

export function ReposPage() {
  const [repos, setRepos] = useState<RepoListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'all' | 'owned' | 'other'>('all');

  useEffect(() => {
    loadRepos().then(setRepos, (err: Error) => setError(err.message));
  }, []);

  if (error) return <div class="page"><div class="banner error">{error}</div></div>;
  if (!repos) return <PageLoading />;

  const q = query.toLowerCase();
  const shown = repos.filter(
    (r) => (scope === 'all' || (scope === 'owned') === r.owned) && (r.fullName.toLowerCase().includes(q) || (r.description ?? '').toLowerCase().includes(q)),
  );

  return (
    <div class="page">
      <div class="page-head">
        <div>
          <h1>Your repositories</h1>
          <p>Public repositories you own or belong to. Settings here apply to every card that shows the repo.</p>
        </div>
        <div class="actions">
          <input type="search" placeholder="Search" value={query} onInput={(e) => setQuery(e.currentTarget.value)} style={{ width: '220px' }} />
          <div class="segmented">
            {(
              [
                ['all', 'All'],
                ['owned', 'Yours'],
                ['other', 'Organisations'],
              ] as const
            ).map(([value, label]) => (
              <button type="button" key={value} class={scope === value ? 'on' : ''} onClick={() => setScope(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div class="repo-list">
        {shown.map((r) => (
          <RepoRow repo={r} key={r.fullName} />
        ))}
        {!shown.length ? <div class="empty">No repositories match.</div> : null}
      </div>
    </div>
  );
}
