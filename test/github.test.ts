import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createGitHubApi } from '../src/server/github/api.ts';
import { GitHubError } from '../src/server/github/http.ts';

type Route = (url: URL, init: RequestInit) => { status?: number; body?: unknown; headers?: Record<string, string> } | undefined;

function fakeFetch(route: Route): { fetch: typeof fetch; calls: string[] } {
  const calls: string[] = [];
  const impl = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    calls.push(url.pathname + url.search);
    const r = route(url, init) ?? { status: 404, body: { message: 'Not Found' } };
    const status = r.status ?? 200;
    return new Response(status === 204 || status === 202 ? null : JSON.stringify(r.body), { status, headers: { 'content-type': 'application/json', ...r.headers } });
  }) as typeof fetch;
  return { fetch: impl, calls };
}

describe('GitHub API client', () => {
  it('sends the token and maps 401 to an auth error', async () => {
    let auth = '';
    const { fetch } = fakeFetch((_url, init) => {
      auth = String((init.headers as Record<string, string>).authorization);
      return { status: 401, body: { message: 'Bad credentials' } };
    });
    await assert.rejects(createGitHubApi('tok', fetch).contributors('a/b'), (err: GitHubError) => err.kind === 'auth');
    assert.equal(auth, 'Bearer tok');
  });

  it('maps an exhausted rate limit to rate_limit', async () => {
    const { fetch } = fakeFetch(() => ({ status: 403, body: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0' } }));
    await assert.rejects(createGitHubApi('t', fetch).contributors('a/b'), (err: GitHubError) => err.kind === 'rate_limit');
  });

  it('returns null while statistics are still being computed', async () => {
    const { fetch } = fakeFetch(() => ({ status: 202 }));
    assert.equal(await createGitHubApi('t', fetch).commitActivity('a/b'), null);
  });

  it('treats 204 from the contributors endpoint as no contributors', async () => {
    const { fetch } = fakeFetch(() => ({ status: 204 }));
    assert.deepEqual(await createGitHubApi('t', fetch).contributors('a/b'), []);
  });

  it('marks bots among contributors', async () => {
    const { fetch } = fakeFetch(() => ({
      body: [
        { login: 'me', avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4', contributions: 5, type: 'User' },
        { login: 'dependabot[bot]', avatar_url: '', contributions: 2, type: 'Bot' },
      ],
    }));
    const list = await createGitHubApi('t', fetch).contributors('a/b');
    assert.deepEqual(list.map((c) => c.isBot), [false, true]);
  });

  it('refuses private repositories even if GitHub returns one', async () => {
    const { fetch } = fakeFetch(() => ({ body: { data: { repository: { isPrivate: true } } } }));
    await assert.rejects(createGitHubApi('t', fetch).repo('a/b'), (err: GitHubError) => err.kind === 'not_found');
  });

  it('samples a dozen stargazer pages for big repos', async () => {
    const { fetch, calls } = fakeFetch((url) => {
      const page = Number(url.searchParams.get('page'));
      return { body: [{ starred_at: new Date(Date.UTC(2020, 0, page)).toISOString() }] };
    });
    const points = await createGitHubApi('t', fetch).starHistory('a/b', 50_000);
    assert.equal(calls.length, 12);
    assert.ok(calls.every((c) => Number(new URLSearchParams(c.split('?')[1]).get('page')) <= 400), 'never past page 400');
    assert.equal(points[points.length - 1]!.count, 50_000, 'ends at the current total');
    assert.equal(points[0]!.count, 0, 'starts at zero');
    assert.equal(points[1]!.count, 1);
  });

  it('summarises workflows: success rate, run time and runners', async () => {
    const { fetch } = fakeFetch((url) => {
      if (url.pathname.endsWith('/actions/workflows')) {
        return {
          body: {
            workflows: [
              { id: 1, name: 'CI', path: '.github/workflows/ci.yml', state: 'active' },
              { id: 2, name: 'Old', path: '.github/workflows/old.yml', state: 'disabled_manually' },
              { id: 3, name: 'CodeQL', path: 'dynamic/github-code-scanning/codeql', state: 'active' },
            ],
          },
        };
      }
      if (url.pathname.endsWith('/workflows/1/runs')) {
        const run = (id: number, conclusion: string | null, status = 'completed', minutes = 2) => ({
          id,
          status,
          conclusion,
          run_started_at: '2026-12-01T10:00:00Z',
          updated_at: new Date(Date.parse('2026-12-01T10:00:00Z') + minutes * 60_000).toISOString(),
        });
        return { body: { workflow_runs: [run(10, null, 'in_progress'), run(9, 'success', 'completed', 4), run(8, 'failure'), run(7, 'cancelled'), run(6, 'success')] } };
      }
      if (url.pathname.endsWith('/workflows/3/runs')) return { body: { workflow_runs: [] } };
      if (url.pathname.endsWith('/runs/9/jobs')) {
        return { body: { jobs: [{ labels: ['ubuntu-latest'], runner_name: 'GitHub Actions 1' }, { labels: ['windows-latest'], runner_name: 'GitHub Actions 2' }] } };
      }
      return undefined;
    });
    const { workflows } = await createGitHubApi('t', fetch).actions('a/b', 20);
    assert.equal(workflows.length, 2, 'disabled workflows are left out');
    const ci = workflows.find((w) => w.name === 'CI')!;
    assert.equal(ci.lastStatus, 'in_progress');
    assert.equal(ci.successRate, 2 / 3, 'cancelled runs do not count');
    assert.equal(ci.avgDurationSec, (4 + 2 + 2) * 60 / 3);
    assert.deepEqual(ci.runners, ['ubuntu-latest', 'windows-latest']);
    assert.equal(workflows.find((w) => w.name === 'CodeQL')!.dynamic, true);
  });
});
