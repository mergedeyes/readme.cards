import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { createHttp, GitHubError, type GitHubHttp } from './http.ts';
import { countTarball, type LocOptions } from './loc.ts';
import type {
  ActionsSummary,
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
} from './types.ts';

// Everything the cards need from GitHub, read with one user's token. The
// interface lets tests and the sample cards swap in fixed data.
export interface GitHubApi {
  viewer(): Promise<{ id: number; login: string; name: string | null; avatarUrl: string }>;
  profile(): Promise<Profile>;
  contributionHistory(since: string): Promise<CalendarDay[]>;
  repos(): Promise<RepoSummary[]>;
  repo(fullName: string): Promise<RepoDetails>;
  contributors(fullName: string): Promise<Contributor[]>;
  // null while GitHub is still computing the statistic.
  commitActivity(fullName: string): Promise<WeekCount[] | null>;
  codeFrequency(fullName: string): Promise<CodeFrequencyWeek[] | null>;
  starHistory(fullName: string, total: number): Promise<StarPoint[]>;
  actions(fullName: string, runsPerWorkflow: number): Promise<ActionsSummary>;
  loc(fullName: string, opts: LocOptions, maxBytes: number): Promise<LocResult>;
  // Returns a data: URI, because SVGs shown through <img> cannot load images.
  image(url: string): Promise<string>;
}

interface GqlLanguages {
  totalSize?: number;
  edges: { size: number; node: { name: string; color: string | null } }[];
}

const languagesOf = (l: GqlLanguages | null | undefined): LanguageSize[] =>
  (l?.edges ?? []).map((e) => ({ name: e.node.name, color: e.node.color, size: e.size }));

const CONTRIBUTION_DAYS = 'weeks { contributionDays { date contributionCount } }';

function calendarDays(weeks: { contributionDays: { date: string; contributionCount: number }[] }[]): CalendarDay[] {
  return weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })));
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  });
  await Promise.all(workers);
  return out;
}

export function createGitHubApi(token: string, fetchImpl: typeof fetch = fetch): GitHubApi {
  const http: GitHubHttp = createHttp(token, fetchImpl);
  const repoPath = (fullName: string) => `/repos/${fullName.split('/').map(encodeURIComponent).join('/')}`;

  return {
    async viewer() {
      const data = await http.graphql<{ viewer: { databaseId: number; login: string; name: string | null; avatarUrl: string } }>(
        'query { viewer { databaseId login name avatarUrl } }',
        {},
      );
      return { id: data.viewer.databaseId, login: data.viewer.login, name: data.viewer.name, avatarUrl: data.viewer.avatarUrl };
    },

    async profile() {
      const data = await http.graphql<{ viewer: any }>(
        `query {
          viewer {
            databaseId login name bio location company websiteUrl avatarUrl createdAt
            followers { totalCount } following { totalCount }
            repositories(ownerAffiliations: OWNER, privacy: PUBLIC) { totalCount }
            pullRequests { totalCount }
            issues { totalCount }
            contributionsCollection {
              totalCommitContributions totalPullRequestContributions totalIssueContributions
              totalPullRequestReviewContributions totalRepositoriesWithContributedCommits restrictedContributionsCount
              contributionCalendar { totalContributions ${CONTRIBUTION_DAYS} }
            }
          }
        }`,
        {},
      );
      const v = data.viewer;
      const c = v.contributionsCollection;
      return {
        id: v.databaseId,
        login: v.login,
        name: v.name,
        bio: v.bio,
        location: v.location,
        company: v.company,
        websiteUrl: v.websiteUrl,
        avatarUrl: v.avatarUrl,
        createdAt: v.createdAt,
        followers: v.followers.totalCount,
        following: v.following.totalCount,
        publicRepos: v.repositories.totalCount,
        pullRequests: v.pullRequests.totalCount,
        issues: v.issues.totalCount,
        year: {
          commits: c.totalCommitContributions,
          pullRequests: c.totalPullRequestContributions,
          issues: c.totalIssueContributions,
          reviews: c.totalPullRequestReviewContributions,
          contributedRepos: c.totalRepositoriesWithContributedCommits,
          restricted: c.restrictedContributionsCount,
        },
        calendar: { total: c.contributionCalendar.totalContributions, days: calendarDays(c.contributionCalendar.weeks) },
      };
    },

    async contributionHistory(since: string) {
      // One aliased query per calendar year since the account was created, so
      // streaks are not cut off at the one-year window of the default calendar.
      const first = new Date(since).getUTCFullYear();
      const now = new Date();
      const parts: string[] = [];
      for (let year = first; year <= now.getUTCFullYear(); year++) {
        const from = year === first ? new Date(since).toISOString() : `${year}-01-01T00:00:00Z`;
        const to = year === now.getUTCFullYear() ? now.toISOString() : `${year}-12-31T23:59:59Z`;
        parts.push(`y${year}: contributionsCollection(from: "${from}", to: "${to}") { contributionCalendar { ${CONTRIBUTION_DAYS} } }`);
      }
      const data = await http.graphql<{ viewer: Record<string, { contributionCalendar: { weeks: any[] } }> }>(
        `query { viewer { ${parts.join('\n')} } }`,
        {},
      );
      const byDate = new Map<string, number>();
      for (const year of Object.values(data.viewer)) {
        for (const day of calendarDays(year.contributionCalendar.weeks)) byDate.set(day.date, day.count);
      }
      return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count }));
    },

    async repos() {
      const out: RepoSummary[] = [];
      let cursor: string | null = null;
      // At most 1000 repos; more would make the repo list unusable anyway.
      for (let page = 0; page < 10; page++) {
        const data: { viewer: { login: string; repositories: any } } = await http.graphql(
          `query($cursor: String) {
            viewer {
              login
              repositories(first: 100, after: $cursor, privacy: PUBLIC,
                ownerAffiliations: [OWNER, ORGANIZATION_MEMBER, COLLABORATOR],
                orderBy: { field: PUSHED_AT, direction: DESC }) {
                pageInfo { hasNextPage endCursor }
                nodes {
                  nameWithOwner name description isFork isArchived stargazerCount forkCount pushedAt
                  owner { login }
                  primaryLanguage { name color }
                  languages(first: 20, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
                }
              }
            }
          }`,
          { cursor },
        );
        const { login, repositories } = data.viewer;
        for (const r of repositories.nodes) {
          out.push({
            fullName: r.nameWithOwner,
            name: r.name,
            description: r.description,
            isFork: r.isFork,
            isArchived: r.isArchived,
            stars: r.stargazerCount,
            forks: r.forkCount,
            pushedAt: r.pushedAt,
            primaryLanguage: r.primaryLanguage,
            languages: languagesOf(r.languages),
            owned: r.owner.login === login,
          });
        }
        if (!repositories.pageInfo.hasNextPage) break;
        cursor = repositories.pageInfo.endCursor;
      }
      return out;
    },

    async repo(fullName: string) {
      const [owner, name] = fullName.split('/');
      const data = await http.graphql<{ repository: any }>(
        `query($owner: String!, $name: String!) {
          repository(owner: $owner, name: $name) {
            nameWithOwner name owner { login } description homepageUrl isFork isArchived isPrivate createdAt pushedAt
            stargazerCount forkCount watchers { totalCount }
            issues(states: OPEN) { totalCount } pullRequests(states: OPEN) { totalCount }
            licenseInfo { spdxId name }
            repositoryTopics(first: 12) { nodes { topic { name } } }
            latestRelease { tagName publishedAt }
            defaultBranchRef { name target { ... on Commit { oid history { totalCount } } } }
            languages(first: 30, orderBy: { field: SIZE, direction: DESC }) { totalSize edges { size node { name color } } }
            diskUsage
          }
        }`,
        { owner, name },
      );
      const r = data.repository;
      // The OAuth app has no scopes, so GitHub never returns private repos; the
      // check makes sure a card can never show one even if that changes.
      if (!r || r.isPrivate) throw new GitHubError(`Repository ${fullName} not found`, 404, 'not_found');
      const license = r.licenseInfo ? (r.licenseInfo.spdxId && r.licenseInfo.spdxId !== 'NOASSERTION' ? r.licenseInfo.spdxId : r.licenseInfo.name) : null;
      return {
        fullName: r.nameWithOwner,
        name: r.name,
        owner: r.owner.login,
        description: r.description,
        homepageUrl: r.homepageUrl || null,
        isFork: r.isFork,
        isArchived: r.isArchived,
        createdAt: r.createdAt,
        pushedAt: r.pushedAt,
        stars: r.stargazerCount,
        forks: r.forkCount,
        watchers: r.watchers.totalCount,
        openIssues: r.issues.totalCount,
        openPullRequests: r.pullRequests.totalCount,
        commits: r.defaultBranchRef?.target?.history?.totalCount ?? null,
        license,
        topics: r.repositoryTopics.nodes.map((n: any) => n.topic.name),
        latestRelease: r.latestRelease ? { tag: r.latestRelease.tagName, publishedAt: r.latestRelease.publishedAt } : null,
        defaultBranch: r.defaultBranchRef?.name ?? null,
        headSha: r.defaultBranchRef?.target?.oid ?? null,
        diskUsageKb: r.diskUsage ?? null,
        languages: languagesOf(r.languages),
      };
    },

    async contributors(fullName: string) {
      const res = await http.rest<{ login: string; avatar_url: string; contributions: number; type: string }[] | null>(
        `${repoPath(fullName)}/contributors?per_page=100`,
      );
      return (res.data ?? []).map((c) => ({
        login: c.login,
        avatarUrl: c.avatar_url,
        contributions: c.contributions,
        isBot: c.type === 'Bot' || c.login.endsWith('[bot]'),
      }));
    },

    async commitActivity(fullName: string) {
      const res = await http.rest<{ week: number; total: number }[] | null>(`${repoPath(fullName)}/stats/commit_activity`);
      if (res.status === 202 || !res.data) return null;
      return res.data.map((w) => ({ week: w.week, total: w.total }));
    },

    async codeFrequency(fullName: string) {
      const res = await http.rest<[number, number, number][] | null>(`${repoPath(fullName)}/stats/code_frequency`);
      if (res.status === 202 || !res.data) return null;
      return res.data.map(([week, additions, deletions]) => ({ week, additions, deletions: Math.abs(deletions) }));
    },

    async starHistory(fullName: string, total: number) {
      if (total === 0) return [];
      // GitHub lists at most 400 pages of stargazers. For big repos only a dozen
      // evenly spread pages are read: the first star on each page gives one point
      // of the curve, which is plenty for a small chart.
      const pages = Math.min(Math.ceil(total / 100), 400);
      const sample = pages <= 12 ? Array.from({ length: pages }, (_, i) => i + 1) : Array.from({ length: 12 }, (_, i) => Math.round(1 + (i * (pages - 1)) / 11));
      const results = await mapLimit([...new Set(sample)], 4, async (page) => {
        const res = await http.rest<{ starred_at: string }[]>(`${repoPath(fullName)}/stargazers?per_page=100&page=${page}`, {
          accept: 'application/vnd.github.star+json',
        });
        return { page, stars: res.data ?? [] };
      });
      const points: StarPoint[] = [];
      for (const { page, stars } of results) {
        if (pages <= 12) stars.forEach((s, i) => points.push({ date: s.starred_at, count: (page - 1) * 100 + i + 1 }));
        else if (stars[0]) points.push({ date: stars[0].starred_at, count: (page - 1) * 100 + 1 });
      }
      points.sort((a, b) => a.date.localeCompare(b.date));
      // Thin out to about 60 points so small repos do not produce huge paths.
      const step = Math.max(1, Math.ceil(points.length / 60));
      const thinned = points.filter((_, i) => i % step === 0);
      // Start the curve at zero on the day of the first star, so a repo with a
      // handful of stars shows a step up rather than a flat line along the top.
      if (thinned[0]) thinned.unshift({ date: thinned[0].date, count: 0 });
      thinned.push({ date: new Date().toISOString(), count: total });
      return thinned;
    },

    async actions(fullName: string, runsPerWorkflow: number) {
      const list = await http.rest<{ workflows: { id: number; name: string; path: string; state: string }[] }>(
        `${repoPath(fullName)}/actions/workflows?per_page=100`,
      );
      const active = (list.data?.workflows ?? []).filter((w) => w.state === 'active').slice(0, 20);
      const workflows = await mapLimit(active, 4, async (w): Promise<WorkflowSummary> => {
        const runs = await http.rest<{ workflow_runs: { id: number; status: string; conclusion: string | null; run_started_at: string; updated_at: string }[] }>(
          `${repoPath(fullName)}/actions/workflows/${w.id}/runs?per_page=${runsPerWorkflow}&exclude_pull_requests=true`,
        );
        const all = runs.data?.workflow_runs ?? [];
        const judged = all.filter((r) => r.status === 'completed' && ['success', 'failure', 'timed_out', 'startup_failure'].includes(r.conclusion ?? ''));
        const durations = judged
          .map((r) => (Date.parse(r.updated_at) - Date.parse(r.run_started_at)) / 1000)
          .filter((d) => Number.isFinite(d) && d >= 0);
        const lastCompleted = all.find((r) => r.status === 'completed');
        let runners: string[] = [];
        if (lastCompleted) {
          const jobs = await http.rest<{ jobs: { labels: string[]; runner_name: string | null }[] }>(
            `${repoPath(fullName)}/actions/runs/${lastCompleted.id}/jobs?per_page=100`,
          );
          const labels = new Set<string>();
          for (const job of jobs.data?.jobs ?? []) {
            if (job.labels.length) job.labels.forEach((l) => labels.add(l));
            else if (job.runner_name) labels.add(job.runner_name);
          }
          runners = [...labels];
        }
        const last = all[0];
        return {
          name: w.name,
          path: w.path,
          dynamic: w.path.startsWith('dynamic/'),
          lastConclusion: last?.conclusion ?? null,
          lastStatus: last?.status ?? null,
          lastRunAt: last?.run_started_at ?? null,
          successRate: judged.length ? judged.filter((r) => r.conclusion === 'success').length / judged.length : null,
          avgDurationSec: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null,
          runsCounted: judged.length,
          runners,
        };
      });
      workflows.sort((a, b) => (b.lastRunAt ?? '').localeCompare(a.lastRunAt ?? ''));
      return { workflows };
    },

    async loc(fullName: string, opts: LocOptions, maxBytes: number) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(new Error('Counting lines took too long')), 120_000);
      try {
        const res = await http.download(`${repoPath(fullName)}/tarball/${encodeURIComponent(opts.sha)}`, controller.signal);
        if (!res.body) throw new GitHubError('Empty download', 502, 'other');
        let received = 0;
        const source = Readable.fromWeb(res.body as unknown as WebReadableStream<Uint8Array>);
        source.on('data', (chunk: Buffer) => {
          received += chunk.length;
          if (received > maxBytes) source.destroy(new GitHubError('Repository is too large to count', 413, 'too_large'));
        });
        return await countTarball(source, opts);
      } finally {
        clearTimeout(timer);
      }
    },

    async image(url: string) {
      const { type, bytes } = await http.image(url);
      return `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
    },
  };
}
