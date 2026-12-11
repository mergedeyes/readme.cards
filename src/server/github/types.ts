// Normalised GitHub data, as the widgets use it. Everything here is public data:
// the OAuth app asks for no scopes, so tokens cannot read anything private.

export interface CalendarDay {
  date: string; // YYYY-MM-DD
  count: number;
}

export interface Profile {
  id: number;
  login: string;
  name: string | null;
  bio: string | null;
  location: string | null;
  company: string | null;
  websiteUrl: string | null;
  avatarUrl: string;
  createdAt: string;
  followers: number;
  following: number;
  publicRepos: number;
  pullRequests: number;
  issues: number;
  year: {
    commits: number;
    pullRequests: number;
    issues: number;
    reviews: number;
    contributedRepos: number;
    // Contributions to private repos the owner chose to show as anonymous counts.
    restricted: number;
  };
  calendar: { total: number; days: CalendarDay[] };
}

export interface LanguageSize {
  name: string;
  color: string | null;
  size: number;
}

export interface RepoSummary {
  fullName: string;
  name: string;
  description: string | null;
  isFork: boolean;
  isArchived: boolean;
  stars: number;
  forks: number;
  pushedAt: string;
  primaryLanguage: { name: string; color: string | null } | null;
  languages: LanguageSize[];
  owned: boolean;
}

export interface RepoDetails {
  fullName: string;
  name: string;
  owner: string;
  description: string | null;
  homepageUrl: string | null;
  isFork: boolean;
  isArchived: boolean;
  createdAt: string;
  pushedAt: string | null;
  stars: number;
  forks: number;
  watchers: number;
  openIssues: number;
  openPullRequests: number;
  commits: number | null;
  license: string | null;
  topics: string[];
  latestRelease: { tag: string; publishedAt: string } | null;
  defaultBranch: string | null;
  headSha: string | null;
  diskUsageKb: number | null;
  languages: LanguageSize[];
}

export interface Contributor {
  login: string;
  avatarUrl: string;
  contributions: number;
  isBot: boolean;
}

export interface WeekCount {
  week: number; // Unix seconds, start of the week
  total: number;
}

export interface CodeFrequencyWeek {
  week: number;
  additions: number;
  deletions: number;
}

export interface StarPoint {
  date: string; // ISO timestamp
  count: number;
}

export interface WorkflowSummary {
  name: string;
  path: string;
  dynamic: boolean;
  lastConclusion: string | null; // success, failure, cancelled, … or null while running
  lastStatus: string | null; // completed, in_progress, queued, …
  lastRunAt: string | null;
  successRate: number | null; // 0..1 over completed runs
  avgDurationSec: number | null;
  runsCounted: number;
  runners: string[];
}

export interface ActionsSummary {
  workflows: WorkflowSummary[];
}

export interface LocLanguage {
  name: string;
  color: string | null;
  files: number;
  lines: number;
  code: number; // non-blank lines
}

export interface LocResult {
  sha: string;
  files: number;
  lines: number;
  code: number;
  skippedFiles: number;
  languages: LocLanguage[];
}
