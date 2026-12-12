import type { ApiError, CardRecord, LegalInfo, Me, RepoListItem, SiteStats } from '../shared/api.ts';
import type { CardConfig, RepoSettings } from '../shared/card.ts';

export class RequestError extends Error {
  readonly status: number;
  readonly details: string[];
  constructor(message: string, status: number, details: string[] = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  if (res.status === 204) return undefined as T;
  if (!res.ok) {
    const err = (await res.json().catch(() => ({ error: `Request failed (${res.status})` }))) as ApiError;
    throw new RequestError(err.error, res.status, err.details);
  }
  const type = res.headers.get('content-type') ?? '';
  return (type.includes('json') ? await res.json() : await res.text()) as T;
}

export const api = {
  me: () => request<Me | null>('GET', '/api/me'),
  legal: () => request<LegalInfo>('GET', '/api/legal'),
  stats: () => request<SiteStats>('GET', '/api/stats'),
  deleteAccount: () => request<void>('DELETE', '/api/me'),
  logout: () => request<void>('POST', '/auth/logout'),
  repos: () => request<RepoListItem[]>('GET', '/api/repos'),
  saveRepoSettings: (repo: string, settings: RepoSettings) => request<RepoSettings>('PUT', `/api/repos/${repo}/settings`, settings),
  cards: () => request<CardRecord[]>('GET', '/api/cards'),
  card: (id: string) => request<CardRecord>('GET', `/api/cards/${encodeURIComponent(id)}`),
  createCards: (configs: CardConfig[]) => request<CardRecord[]>('POST', '/api/cards', { configs }),
  saveCard: (id: string, config: CardConfig) => request<CardRecord>('PUT', `/api/cards/${encodeURIComponent(id)}`, config),
  deleteCard: (id: string) => request<void>('DELETE', `/api/cards/${encodeURIComponent(id)}`),
  preview: (config: CardConfig, signal: AbortSignal) => request<string>('POST', '/api/preview', { config }, signal),
};

// The repo list is needed on several pages and is slow to fetch for people with
// many repos, so it is loaded once per visit and shared.
let reposPromise: Promise<RepoListItem[]> | null = null;
export function loadRepos(refresh = false): Promise<RepoListItem[]> {
  if (!reposPromise || refresh) {
    reposPromise = api.repos().catch((err) => {
      reposPromise = null;
      throw err;
    });
  }
  return reposPromise;
}

export function updateCachedRepoSettings(fullName: string, settings: RepoSettings) {
  reposPromise = reposPromise?.then((list) => list.map((r) => (r.fullName === fullName ? { ...r, settings } : r))) ?? null;
}

export function cardUrl(baseUrl: string, id: string, theme?: string): string {
  return `${baseUrl}/c/${id}.svg${theme ? `?theme=${theme}` : ''}`;
}
