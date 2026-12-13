import { sha256 } from './crypto.ts';
import type { Cache, CacheOptions } from './cache.ts';
import type { CardConfig, RepoSettings, WidgetConfig } from '../shared/card.ts';
import type { WidgetType } from '../shared/widgets.ts';
import type { GitHubApi } from './github/api.ts';
import { GitHubError } from './github/http.ts';
import type {
  CalendarDay,
  CodeFrequencyWeek,
  Contributor,
  LanguageSize,
  LocResult,
  Profile,
  RepoDetails,
  RepoSummary,
  StarPoint,
  WeekCount,
  WorkflowSummary,
} from './github/types.ts';

// Loads the data each widget needs, through the cache, and turns failures into
// short messages that are safe to show on a public card.

export interface WidgetDataMap {
  'profile-header': { profile: Profile; avatar: string | null };
  'profile-stats': { profile: Profile; stars: number };
  streak: { days: CalendarDay[] };
  heatmap: { days: CalendarDay[]; total: number };
  activity: { days: CalendarDay[] };
  'top-languages': { languages: LanguageSize[] };
  'top-repos': { repos: RepoSummary[] };
  'repo-overview': { repo: RepoDetails };
  'repo-languages': { languages: LanguageSize[] };
  'repo-loc': { loc: LocResult };
  'repo-contributors': { contributors: (Contributor & { avatar: string | null })[] };
  'repo-commits': { weeks: WeekCount[] };
  'repo-code-frequency': { weeks: CodeFrequencyWeek[] };
  'repo-stars': { points: StarPoint[]; total: number };
  'repo-actions': { workflows: WorkflowSummary[] };
  text: Record<string, never>;
}

export type WidgetData = { ok: true; data: unknown } | { ok: false; state: 'pending' | 'error'; message: string };

export interface Owner {
  userId: number;
  login: string;
  name: string | null;
  api: GitHubApi;
  repoSettings(repo: string): RepoSettings;
  // Called when GitHub rejects the owner's token, so the account can be marked.
  onAuthFailure(): void;
}

export interface DataOptions {
  dataTtlMinutes: number;
  locMaxRepoMb: number;
}

class PendingError extends Error {}
// An error whose message is written for the people reading the card.
class ShowableError extends Error {}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const AVATAR_HOST = 'https://avatars.githubusercontent.com/';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// GitHub computes some statistics on demand and answers 202 until they are
// ready; a couple of short retries cover the common case of a quick result.
async function retryPending<T>(load: () => Promise<T | null>, attempts = 3, waitMs = 2000): Promise<T> {
  for (let i = 0; i < attempts; i++) {
    const value = await load();
    if (value !== null) return value;
    if (i < attempts - 1) await delay(waitMs);
  }
  throw new PendingError('GitHub is still preparing these statistics');
}

// Only one or two repositories are downloaded for line counting at a time.
let locRunning = 0;
const locQueue: (() => void)[] = [];
async function withLocSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (locRunning >= 2) await new Promise<void>((resolve) => locQueue.push(resolve));
  locRunning++;
  try {
    return await fn();
  } finally {
    locRunning--;
    locQueue.shift()?.();
  }
}

export function avatarUrl(url: string, size: number): string | null {
  if (!url.startsWith(AVATAR_HOST)) return null;
  const u = new URL(url);
  u.searchParams.set('s', String(size));
  return u.toString();
}

export function createDataLoader(cache: Cache, opts: DataOptions) {
  const ttl = opts.dataTtlMinutes * MINUTE;

  // A refused token is reported from every load, not only when a widget fails:
  // while older data is cached the widget shows that instead of failing, and
  // the owner would never be asked to sign in again.
  const cached = <T>(o: Owner, key: string, cacheOpts: CacheOptions, load: () => Promise<T>) =>
    cache.get(key, cacheOpts, () =>
      load().catch((err: unknown) => {
        if (err instanceof GitHubError && err.kind === 'auth') o.onAuthFailure();
        throw err;
      }),
    );

  const profile = (o: Owner) => cached(o, `profile:${o.userId}`, { freshMs: ttl }, () => o.api.profile());
  const repos = (o: Owner) => cached(o, `repos:${o.userId}`, { freshMs: ttl }, () => o.api.repos());
  const repo = (o: Owner, name: string) => cached(o, `repo:${name.toLowerCase()}`, { freshMs: ttl }, () => o.api.repo(name));

  async function image(o: Owner, url: string, size: number): Promise<string | null> {
    const sized = avatarUrl(url, size);
    if (!sized) return null;
    try {
      return await cached(o, `img:${sized}`, { freshMs: 7 * DAY }, () => o.api.image(sized));
    } catch {
      // A missing avatar is not worth failing the widget for; it falls back to initials.
      return null;
    }
  }

  function profileRepos(list: RepoSummary[], o: Owner, excludeForks: boolean) {
    return list.filter((r) => r.owned && !(excludeForks && r.isFork) && !o.repoSettings(r.fullName).hideFromProfile);
  }

  function visibleLanguages(languages: LanguageSize[], hidden: string[]): LanguageSize[] {
    const set = new Set(hidden.map((h) => h.toLowerCase()));
    return languages.filter((l) => !set.has(l.name.toLowerCase()));
  }

  const loaders: { [K in WidgetType]: (o: Owner, w: WidgetConfig) => Promise<WidgetDataMap[K]> } = {
    async 'profile-header'(o, w) {
      const p = await profile(o);
      return { profile: p, avatar: w.options.showAvatar ? await image(o, p.avatarUrl, 160) : null };
    },
    async 'profile-stats'(o) {
      const [p, list] = await Promise.all([profile(o), repos(o)]);
      const stars = profileRepos(list, o, false).reduce((n, r) => n + r.stars, 0);
      return { profile: p, stars };
    },
    async streak(o) {
      const p = await profile(o);
      const days = await cached(o, `history:${o.userId}`, { freshMs: ttl }, () => o.api.contributionHistory(p.createdAt));
      return { days };
    },
    async heatmap(o) {
      const p = await profile(o);
      return { days: p.calendar.days, total: p.calendar.total };
    },
    async activity(o) {
      return { days: (await profile(o)).calendar.days };
    },
    async 'top-languages'(o, w) {
      const list = profileRepos(await repos(o), o, w.options.excludeForks as boolean);
      const totals = new Map<string, LanguageSize>();
      for (const r of list) {
        for (const l of visibleLanguages(r.languages, o.repoSettings(r.fullName).hiddenLanguages)) {
          const t = totals.get(l.name) ?? { name: l.name, color: l.color, size: 0 };
          t.size += l.size;
          totals.set(l.name, t);
        }
      }
      const languages = visibleLanguages([...totals.values()], w.options.hide as string[]).sort((a, b) => b.size - a.size);
      return { languages };
    },
    async 'top-repos'(o, w) {
      const list = profileRepos(await repos(o), o, w.options.excludeForks as boolean);
      const sorted = [...list].sort((a, b) => (w.options.sort === 'pushed' ? b.pushedAt.localeCompare(a.pushedAt) : b.stars - a.stars || b.pushedAt.localeCompare(a.pushedAt)));
      return { repos: sorted.slice(0, w.options.count as number) };
    },
    async 'repo-overview'(o, w) {
      const r = await repo(o, w.repo!);
      return { repo: { ...r, languages: visibleLanguages(r.languages, o.repoSettings(r.fullName).hiddenLanguages) } };
    },
    async 'repo-languages'(o, w) {
      const r = await repo(o, w.repo!);
      return { languages: visibleLanguages(r.languages, o.repoSettings(r.fullName).hiddenLanguages) };
    },
    async 'repo-loc'(o, w) {
      const r = await repo(o, w.repo!);
      if (!r.headSha) throw new ShowableError('This repository has no commits yet.');
      const limitKb = opts.locMaxRepoMb * 1024;
      if (r.diskUsageKb !== null && r.diskUsageKb > limitKb) {
        throw new ShowableError(`Too large to count: ${Math.round(r.diskUsageKb / 1024)} MB, the limit is ${opts.locMaxRepoMb} MB.`);
      }
      const settings = o.repoSettings(r.fullName);
      const locOpts = {
        sha: r.headSha,
        hints: r.languages.map((l) => l.name),
        hiddenLanguages: settings.hiddenLanguages,
        ignore: settings.locIgnore,
        includeData: settings.locIncludeData,
      };
      // The count only changes with a new commit or new settings, so it is keyed
      // by both and kept for a long time.
      const key = `loc:${r.fullName.toLowerCase()}:${sha256(JSON.stringify(locOpts)).slice(0, 16)}`;
      const loc = await cached(o, key, { freshMs: 30 * DAY, keepMs: 60 * DAY }, () =>
        withLocSlot(() => o.api.loc(r.fullName, locOpts, opts.locMaxRepoMb * 1024 * 1024)),
      );
      return { loc };
    },
    async 'repo-contributors'(o, w) {
      const all = await cached(o, `contributors:${w.repo!.toLowerCase()}`, { freshMs: ttl }, () => o.api.contributors(w.repo!));
      const shown = all.filter((c) => !(w.options.excludeBots && c.isBot)).slice(0, w.options.max as number);
      const contributors = await Promise.all(shown.map(async (c) => ({ ...c, avatar: await image(o, c.avatarUrl, 80) })));
      return { contributors };
    },
    async 'repo-commits'(o, w) {
      const weeks = await cached(o, `commits:${w.repo!.toLowerCase()}`, { freshMs: ttl * 3 }, () => retryPending(() => o.api.commitActivity(w.repo!)));
      return { weeks };
    },
    async 'repo-code-frequency'(o, w) {
      const weeks = await cached(o, `codefreq:${w.repo!.toLowerCase()}`, { freshMs: ttl * 3 }, () => retryPending(() => o.api.codeFrequency(w.repo!)));
      return { weeks };
    },
    async 'repo-stars'(o, w) {
      const r = await repo(o, w.repo!);
      const points = await cached(o, `stars:${r.fullName.toLowerCase()}`, { freshMs: Math.max(ttl, 12 * 60 * MINUTE) }, () => o.api.starHistory(r.fullName, r.stars));
      return { points, total: r.stars };
    },
    async 'repo-actions'(o, w) {
      const runs = w.options.runs as number;
      const summary = await cached(o, `actions:${w.repo!.toLowerCase()}:${runs}`, { freshMs: Math.min(ttl, 15 * MINUTE) }, () => o.api.actions(w.repo!, runs));
      const workflows = summary.workflows.filter((wf) => w.options.includeDynamic || !wf.dynamic).slice(0, w.options.maxWorkflows as number);
      return { workflows };
    },
    async text() {
      return {};
    },
  };

  function describe(err: unknown, o: Owner): WidgetData {
    if (err instanceof PendingError) return { ok: false, state: 'pending', message: 'GitHub is still preparing these statistics. They appear within a few minutes.' };
    if (err instanceof ShowableError) return { ok: false, state: 'error', message: err.message };
    if (err instanceof GitHubError) {
      switch (err.kind) {
        case 'auth':
          o.onAuthFailure();
          return { ok: false, state: 'error', message: 'The owner of this card needs to sign in again.' };
        case 'not_found':
          return { ok: false, state: 'error', message: 'Not found, or not public.' };
        case 'rate_limit':
          return { ok: false, state: 'pending', message: 'GitHub rate limit reached. Try again later.' };
        case 'too_large':
          return { ok: false, state: 'error', message: 'Too large for GitHub to compute or count.' };
        default:
          break;
      }
    }
    console.error('Widget data failed:', err);
    return { ok: false, state: 'error', message: 'Could not load this from GitHub.' };
  }

  return {
    // The repo picker uses the same cached list as the profile widgets.
    listRepos: repos,

    // Removes what was cached under an account's id when the account is
    // deleted. Repo data is shared by everyone who shows the repo, so it stays
    // and runs out on its own. A new cache key with a user id belongs here too.
    forgetUser(userId: number) {
      for (const key of [`profile:${userId}`, `repos:${userId}`, `history:${userId}`]) cache.drop(key);
    },

    loadWidget(o: Owner, w: WidgetConfig): Promise<WidgetData> {
      return (loaders[w.type] as (o: Owner, w: WidgetConfig) => Promise<unknown>)(o, w).then(
        (data) => ({ ok: true, data }),
        (err) => describe(err, o),
      );
    },

    /**
     * Loads every widget of a card in parallel. A widget that takes longer than
     * `waitMs` is shown as "still loading" while its data keeps loading into the
     * cache for the next request.
     */
    async loadCard(o: Owner, card: CardConfig, waitMs: number): Promise<Map<string, WidgetData>> {
      const results = await Promise.all(
        card.widgets.map(async (w) => {
          let timer: NodeJS.Timeout | undefined;
          const timeout = new Promise<WidgetData>((resolve) => {
            timer = setTimeout(() => resolve({ ok: false, state: 'pending', message: 'Still loading. Refresh in a minute.' }), waitMs);
          });
          const data = await Promise.race([this.loadWidget(o, w), timeout]);
          clearTimeout(timer);
          return [w.id, data] as const;
        }),
      );
      return new Map(results);
    },
  };
}

export type DataLoader = ReturnType<typeof createDataLoader>;
