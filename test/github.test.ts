import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { describe, it } from 'node:test';
import { createGitHubApi, withFallback, type GitHubApi } from '../src/server/github/api.ts';
import { createAppTokens } from '../src/server/github/app-auth.ts';
import { GitHubError } from '../src/server/github/http.ts';
import { createSampleApi } from '../src/server/github/sample.ts';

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

describe('reading another account', () => {
  it('looks up the login from the id once and queries that user', async () => {
    const queries: { query: string; variables: Record<string, unknown> }[] = [];
    let auth = '';
    const { fetch, calls } = fakeFetch((url, init) => {
      auth = String((init.headers as Record<string, string>).authorization);
      if (url.pathname === '/user/42') return { body: { login: 'octo' } };
      if (url.pathname === '/graphql') {
        queries.push(JSON.parse(String(init.body)));
        return { body: { data: { account: { databaseId: 42, login: 'octo', name: null, avatarUrl: '' } } } };
      }
      return undefined;
    });
    const api = createGitHubApi(async () => 'ghs_app', fetch, { userId: 42 });
    assert.equal((await api.viewer()).login, 'octo');
    await api.viewer();
    assert.equal(calls.filter((c) => c === '/user/42').length, 1, 'the login is looked up once');
    assert.match(queries[0]!.query, /query\(\$login: String!\) \{ account: user\(login: \$login\)/);
    assert.deepEqual(queries[0]!.variables, { login: 'octo' });
    assert.equal(auth, 'Bearer ghs_app', 'the token comes from the function');
  });

  it('reads the token owner without a user id', async () => {
    let query = '';
    const { fetch, calls } = fakeFetch((_url, init) => {
      query = JSON.parse(String(init.body)).query;
      return { body: { data: { account: { databaseId: 1, login: 'me', name: null, avatarUrl: '' } } } };
    });
    await createGitHubApi('t', fetch).viewer();
    assert.match(query, /^query \{ account: viewer \{/);
    assert.deepEqual(calls, ['/graphql']);
  });

  it('tries the login lookup again after it failed', async () => {
    let fail = true;
    const { fetch, calls } = fakeFetch((url) => {
      if (url.pathname === '/user/42') return fail ? { status: 500, body: { message: 'oops' } } : { body: { login: 'octo' } };
      return { body: { data: { account: { databaseId: 42, login: 'octo', name: null, avatarUrl: '' } } } };
    });
    const api = createGitHubApi('t', fetch, { userId: 42 });
    await assert.rejects(api.viewer());
    fail = false;
    assert.equal((await api.viewer()).login, 'octo');
    assert.equal(calls.filter((c) => c === '/user/42').length, 2);
  });
});

describe('backup access', () => {
  const refusing = (kind: 'auth' | 'not_found'): GitHubApi => {
    const reject = () => Promise.reject(new GitHubError('no', kind === 'auth' ? 401 : 404, kind));
    return new Proxy(createSampleApi(), { get: () => reject });
  };

  it('reads with the backup when GitHub refuses the token', async () => {
    let refused = 0;
    const api = withFallback(refusing('auth'), createSampleApi(), () => refused++);
    assert.equal((await api.profile()).login, (await createSampleApi().profile()).login);
    assert.equal(refused, 1);
  });

  it('passes other errors through without the backup', async () => {
    let backupUsed = false;
    const backup = new Proxy(createSampleApi(), { get: () => () => ((backupUsed = true), Promise.resolve(null)) });
    const api = withFallback(refusing('not_found'), backup, () => assert.fail('not a refused token'));
    await assert.rejects(api.repo('a/b'), (err: GitHubError) => err.kind === 'not_found');
    assert.equal(backupUsed, false);
  });
});

describe('GitHub App tokens', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const HOUR = 60 * 60_000;

  function fakeGitHub(installations: { id: number }[] = [{ id: 7 }], clock = { now: Date.parse('2026-12-13T12:00:00Z') }) {
    let issued = 0;
    const jwts: string[] = [];
    const { fetch, calls } = fakeFetch((url, init) => {
      jwts.push(String((init.headers as Record<string, string>).authorization).replace('Bearer ', ''));
      if (url.pathname === '/app/installations' && init.method === 'GET') return { body: installations };
      if (url.pathname === '/app/installations/7/access_tokens' && init.method === 'POST') {
        return { status: 201, body: { token: `ghs_${++issued}`, expires_at: new Date(clock.now + HOUR).toISOString() } };
      }
      return undefined;
    });
    return { fetch, calls, jwts, clock };
  }

  it('signs in as the app with a JWT made from its private key', async () => {
    const gh = fakeGitHub();
    const tokens = createAppTokens('123', privateKey, gh.fetch, () => gh.clock.now);
    assert.equal(await tokens.token(), 'ghs_1');
    assert.deepEqual(gh.calls, ['/app/installations', '/app/installations/7/access_tokens']);
    const [header, payload, signature] = gh.jwts[0]!.split('.');
    assert.ok(verify('sha256', Buffer.from(`${header}.${payload}`), publicKey, Buffer.from(signature!, 'base64url')));
    const claims = JSON.parse(Buffer.from(payload!, 'base64url').toString());
    const seconds = gh.clock.now / 1000;
    assert.deepEqual(claims, { iat: seconds - 60, exp: seconds + 9 * 60, iss: '123' });
  });

  it('keeps a token until shortly before it runs out', async () => {
    const gh = fakeGitHub();
    const tokens = createAppTokens('123', privateKey, gh.fetch, () => gh.clock.now);
    assert.deepEqual(await Promise.all([tokens.token(), tokens.token()]), ['ghs_1', 'ghs_1'], 'callers at the same time share one renewal');
    gh.clock.now += 50 * 60_000;
    assert.equal(await tokens.token(), 'ghs_1');
    gh.clock.now += 6 * 60_000;
    assert.equal(await tokens.token(), 'ghs_2', 'renewed five minutes before it expires');
  });

  it('says so when the app is not installed', async () => {
    const gh = fakeGitHub([]);
    const tokens = createAppTokens('123', privateKey, gh.fetch, () => gh.clock.now);
    await assert.rejects(tokens.token(), (err: GitHubError) => err.kind === 'other' && /not installed/.test(err.message));
  });

  it('never reports its own failures as a refused owner token', async () => {
    const { fetch } = fakeFetch(() => ({ status: 401, body: { message: 'A JSON web token could not be decoded' } }));
    const tokens = createAppTokens('123', privateKey, fetch);
    await assert.rejects(tokens.token(), (err: GitHubError) => err.kind === 'other' && /could not get a token: A JSON web token/.test(err.message));
  });
});
