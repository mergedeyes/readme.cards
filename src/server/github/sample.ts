import type { GitHubApi } from './api.ts';
import type { CalendarDay, Profile, RepoDetails, RepoSummary } from './types.ts';

// Made-up data for the widget previews on the landing page and in the editor's
// widget picker, and for tests. It never touches GitHub.

function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isoDay(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

export function sampleCalendar(days: number, now = Date.now(), seed = 7): CalendarDay[] {
  const rnd = random(seed);
  const today = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  const out: CalendarDay[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const t = today - i * 86_400_000;
    const weekend = [0, 6].includes(new Date(t).getUTCDay());
    const busy = Math.sin(i / 23) + 1;
    const base = rnd() < (weekend ? 0.35 : 0.85) ? Math.floor(rnd() * 6 * busy + 1) : 0;
    // The last two weeks are always active so the sample shows a live streak.
    out.push({ date: isoDay(t), count: i < 14 ? Math.max(base, 1 + Math.floor(rnd() * 4)) : base });
  }
  return out;
}

const LANG = {
  Rust: '#dea584',
  TypeScript: '#3178c6',
  Go: '#00ADD8',
  Shell: '#89e051',
  CSS: '#663399',
  HTML: '#e34c26',
  Python: '#3572A5',
};

const REPOS: RepoSummary[] = [
  {
    fullName: 'sample-dev/aurora-cli',
    name: 'aurora-cli',
    description: 'A fast terminal dashboard for your servers, written in Rust.',
    isFork: false,
    isArchived: false,
    stars: 1284,
    forks: 96,
    pushedAt: '2026-12-09T10:00:00Z',
    primaryLanguage: { name: 'Rust', color: LANG.Rust },
    languages: [
      { name: 'Rust', color: LANG.Rust, size: 812_000 },
      { name: 'Shell', color: LANG.Shell, size: 21_000 },
      { name: 'Python', color: LANG.Python, size: 9_000 },
    ],
    owned: true,
  },
  {
    fullName: 'sample-dev/pixel-garden',
    name: 'pixel-garden',
    description: 'Grow tiny pixel-art plants in your browser.',
    isFork: false,
    isArchived: false,
    stars: 342,
    forks: 28,
    pushedAt: '2026-11-28T10:00:00Z',
    primaryLanguage: { name: 'TypeScript', color: LANG.TypeScript },
    languages: [
      { name: 'TypeScript', color: LANG.TypeScript, size: 401_000 },
      { name: 'CSS', color: LANG.CSS, size: 52_000 },
      { name: 'HTML', color: LANG.HTML, size: 12_000 },
    ],
    owned: true,
  },
  {
    fullName: 'sample-dev/tiny-http',
    name: 'tiny-http',
    description: 'A minimal HTTP server for embedded Go projects.',
    isFork: false,
    isArchived: false,
    stars: 97,
    forks: 11,
    pushedAt: '2026-10-02T10:00:00Z',
    primaryLanguage: { name: 'Go', color: LANG.Go },
    languages: [{ name: 'Go', color: LANG.Go, size: 188_000 }],
    owned: true,
  },
  {
    fullName: 'sample-dev/dotfiles',
    name: 'dotfiles',
    description: 'My shell, editor and window manager setup.',
    isFork: false,
    isArchived: false,
    stars: 23,
    forks: 4,
    pushedAt: '2026-12-01T10:00:00Z',
    primaryLanguage: { name: 'Shell', color: LANG.Shell },
    languages: [{ name: 'Shell', color: LANG.Shell, size: 40_000 }],
    owned: true,
  },
];

export const SAMPLE_REPO = 'sample-dev/aurora-cli';

export function createSampleApi(now = Date.now()): GitHubApi {
  const createdAt = '2019-04-02T10:00:00Z';
  // One history from the join date, so the heatmap, the yearly total and the
  // streak widget all show the same days.
  const history = sampleCalendar(Math.ceil((now - Date.parse(createdAt)) / 86_400_000), now);
  const calendar = history.slice(-371);
  const profile: Profile = {
    id: 1,
    login: 'sample-dev',
    name: 'Sample Developer',
    bio: 'Builds small, fast tools. Likes terminals, pixel art and long walks through other people’s code.',
    location: 'Somewhere on Earth',
    company: 'Open Source',
    websiteUrl: 'https://example.com',
    avatarUrl: '',
    createdAt,
    followers: 412,
    following: 87,
    publicRepos: REPOS.length,
    pullRequests: 318,
    issues: 142,
    year: { commits: 1534, pullRequests: 96, issues: 31, reviews: 74, contributedRepos: 18, restricted: 0 },
    calendar: { total: calendar.reduce((n, d) => n + d.count, 0), days: calendar },
  };
  const rnd = random(11);
  const weekStart = Math.floor(now / 1000 / 604800) * 604800 - 3 * 86400;
  const details = (fullName: string): RepoDetails => {
    const r = REPOS.find((x) => x.fullName === fullName) ?? REPOS[0]!;
    return {
      fullName: r.fullName,
      name: r.name,
      owner: 'sample-dev',
      description: r.description,
      homepageUrl: null,
      isFork: false,
      isArchived: false,
      createdAt: '2021-03-14T10:00:00Z',
      pushedAt: new Date(now - 2 * 86_400_000).toISOString(),
      stars: r.stars,
      forks: r.forks,
      watchers: 31,
      openIssues: 17,
      openPullRequests: 4,
      commits: 2210,
      license: 'MIT',
      topics: ['cli', 'terminal', 'dashboard', 'rust'],
      latestRelease: { tag: 'v2.4.0', publishedAt: new Date(now - 9 * 86_400_000).toISOString() },
      defaultBranch: 'main',
      headSha: 'sample',
      diskUsageKb: 4200,
      languages: r.languages,
    };
  };

  return {
    async viewer() {
      return { id: profile.id, login: profile.login, name: profile.name, avatarUrl: '' };
    },
    async profile() {
      return profile;
    },
    async contributionHistory() {
      return history;
    },
    async repos() {
      return REPOS;
    },
    async repo(fullName) {
      return details(fullName);
    },
    async contributors() {
      return [
        ['sample-dev', 1480],
        ['mira-k', 312],
        ['alexdev', 201],
        ['dependabot[bot]', 144],
        ['jo-ng', 88],
        ['pat-r', 41],
        ['lee-s', 17],
        ['quinn', 9],
        ['rosa-m', 4],
      ].map(([login, contributions]) => ({ login: String(login), avatarUrl: '', contributions: Number(contributions), isBot: String(login).endsWith('[bot]') }));
    },
    async commitActivity() {
      return Array.from({ length: 52 }, (_, i) => ({ week: weekStart - (51 - i) * 604800, total: Math.floor(rnd() * 30 + (i % 9 === 0 ? 25 : 4)) }));
    },
    async codeFrequency() {
      return Array.from({ length: 104 }, (_, i) => ({
        week: weekStart - (103 - i) * 604800,
        additions: Math.floor(rnd() * 2400 + 100),
        deletions: Math.floor(rnd() * 1300 + 50),
      }));
    },
    async starHistory(_fullName, total) {
      const start = Date.parse('2021-03-20T00:00:00Z');
      return Array.from({ length: 24 }, (_, i) => ({
        date: new Date(start + ((now - start) * i) / 23).toISOString(),
        count: Math.round(total * (i / 23) ** 1.6),
      }));
    },
    async actions() {
      const ago = (h: number) => new Date(now - h * 3_600_000).toISOString();
      return {
        workflows: [
          { name: 'CI', path: '.github/workflows/ci.yml', dynamic: false, lastConclusion: 'success', lastStatus: 'completed', lastRunAt: ago(3), successRate: 0.95, avgDurationSec: 252, runsCounted: 20, runners: ['ubuntu-latest', 'macos-14', 'windows-latest'] },
          { name: 'Release', path: '.github/workflows/release.yml', dynamic: false, lastConclusion: 'success', lastStatus: 'completed', lastRunAt: ago(50), successRate: 1, avgDurationSec: 1130, runsCounted: 8, runners: ['ubuntu-22.04'] },
          { name: 'Nightly benchmarks', path: '.github/workflows/bench.yml', dynamic: false, lastConclusion: 'failure', lastStatus: 'completed', lastRunAt: ago(14), successRate: 0.8, avgDurationSec: 1820, runsCounted: 20, runners: ['self-hosted', 'linux', 'x64'] },
          { name: 'Dependabot Updates', path: 'dynamic/dependabot/dependabot-updates', dynamic: true, lastConclusion: 'success', lastStatus: 'completed', lastRunAt: ago(30), successRate: 1, avgDurationSec: 64, runsCounted: 20, runners: ['ubuntu-latest'] },
        ],
      };
    },
    async loc(_fullName, opts) {
      return {
        sha: opts.sha,
        files: 312,
        lines: 61_870,
        code: 52_410,
        skippedFiles: 14,
        languages: [
          { name: 'Rust', color: LANG.Rust, files: 241, lines: 54_120, code: 46_015 },
          { name: 'Shell', color: LANG.Shell, files: 22, lines: 3_480, code: 2_901 },
          { name: 'Python', color: LANG.Python, files: 18, lines: 2_610, code: 2_204 },
          { name: 'Dockerfile', color: '#384d54', files: 31, lines: 1_660, code: 1_290 },
        ],
      };
    },
    async image() {
      // Sample people have no pictures; the widgets draw their initials instead.
      throw new Error('No images in sample data');
    },
  };
}
