import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_REPO_SETTINGS, newWidget } from '../src/shared/card.ts';
import { createCache } from '../src/server/cache.ts';
import { createTokenCipher } from '../src/server/crypto.ts';
import { createDataLoader, type Owner } from '../src/server/data.ts';
import { openDb } from '../src/server/db.ts';
import type { GitHubApi } from '../src/server/github/api.ts';
import { GitHubError } from '../src/server/github/http.ts';
import { createSampleApi } from '../src/server/github/sample.ts';

describe('token cipher', () => {
  it('round-trips and uses a fresh IV each time', () => {
    const cipher = createTokenCipher('x'.repeat(32));
    const a = cipher.encrypt('gho_secret');
    const b = cipher.encrypt('gho_secret');
    assert.notEqual(a, b);
    assert.ok(!a.includes('gho_secret'));
    assert.equal(cipher.decrypt(a), 'gho_secret');
  });

  it('fails with a different key', () => {
    const sealed = createTokenCipher('x'.repeat(32)).encrypt('t');
    assert.throws(() => createTokenCipher('y'.repeat(32)).decrypt(sealed));
  });
});

describe('cache', () => {
  it('serves fresh values, and refreshes stale ones before answering', async () => {
    let now = 0;
    const cache = createCache(openDb(':memory:'), () => now);
    let calls = 0;
    const load = async () => ++calls;
    assert.equal(await cache.get('k', { freshMs: 100 }, load), 1);
    assert.equal(await cache.get('k', { freshMs: 100 }, load), 1);
    now = 200;
    assert.equal(await cache.get('k', { freshMs: 100 }, load), 2, 'refreshed value at once');
    assert.equal(calls, 2);
  });

  it('answers with the stale value when a refresh is slow, and keeps refreshing', async () => {
    let now = 0;
    const cache = createCache(openDb(':memory:'), () => now, 10);
    await cache.get('k', { freshMs: 100 }, async () => 'old');
    now = 200;
    const slow = () => new Promise<string>((resolve) => setTimeout(() => resolve('new'), 50));
    assert.equal(await cache.get('k', { freshMs: 100 }, slow), 'old');
    await cache.idle();
    assert.equal(await cache.get('k', { freshMs: 100 }, slow), 'new', 'the refresh finished in the background');
  });

  it('runs one load for concurrent requests', async () => {
    const cache = createCache(openDb(':memory:'));
    let calls = 0;
    const load = () => new Promise<number>((resolve) => setTimeout(() => resolve(++calls), 10));
    const [a, b] = await Promise.all([cache.get('k', { freshMs: 1000 }, load), cache.get('k', { freshMs: 1000 }, load)]);
    assert.equal(a, 1);
    assert.equal(b, 1);
    assert.equal(calls, 1);
  });

  it('keeps the stale value when a refresh fails, and logs the failure', async (t) => {
    const log = t.mock.method(console, 'error', () => {});
    let now = 0;
    const cache = createCache(openDb(':memory:'), () => now);
    await cache.get('k', { freshMs: 10 }, async () => 'old');
    now = 100;
    assert.equal(await cache.get('k', { freshMs: 10 }, async () => Promise.reject(new Error('down'))), 'old');
    await cache.idle();
    assert.equal(await cache.get('k', { freshMs: 10 }, async () => Promise.reject(new Error('down'))), 'old');
    assert.equal(log.mock.callCount(), 2, 'once per failed refresh');
    assert.match(String(log.mock.calls[0]!.arguments[0]), /Refreshing k failed.*down/);
  });
});

describe('data loader', () => {
  const loader = () => createDataLoader(createCache(openDb(':memory:')), { dataTtlMinutes: 60, locMaxRepoMb: 1 });
  const owner = (api: GitHubApi, extra: Partial<Owner> = {}): Owner => ({
    userId: 1,
    login: 'me',
    name: null,
    api,
    repoSettings: () => DEFAULT_REPO_SETTINGS,
    onAuthFailure() {},
    ...extra,
  });

  it('marks the token invalid when GitHub rejects it', async () => {
    let marked = false;
    const api = { ...createSampleApi(), profile: () => Promise.reject(new GitHubError('Bad credentials', 401, 'auth')) };
    const result = await loader().loadWidget(owner(api, { onAuthFailure: () => (marked = true) }), newWidget('profile-stats'));
    assert.equal(result.ok, false);
    assert.ok(marked);
    assert.match(!result.ok ? result.message : '', /sign in again/);
  });

  it('marks the token invalid when GitHub rejects it while older data is cached', async (t) => {
    t.mock.method(console, 'error', () => {});
    let now = 0;
    const l = createDataLoader(createCache(openDb(':memory:'), () => now), { dataTtlMinutes: 60, locMaxRepoMb: 1 });
    assert.ok((await l.loadWidget(owner(createSampleApi()), newWidget('profile-stats'))).ok);
    now = 2 * 60 * 60 * 1000;
    let marked = false;
    const api = { ...createSampleApi(), profile: () => Promise.reject(new GitHubError('Bad credentials', 401, 'auth')) };
    const result = await l.loadWidget(owner(api, { onAuthFailure: () => (marked = true) }), newWidget('profile-stats'));
    assert.ok(result.ok, 'the card still shows the older data');
    assert.ok(marked);
  });

  it('never shows raw GitHub error messages on a card', async () => {
    const api = { ...createSampleApi(), repo: () => Promise.reject(new GitHubError('internal detail xyz', 500, 'other')) };
    const result = await loader().loadWidget(owner(api), newWidget('repo-overview', 'a/b'));
    assert.ok(!result.ok && !result.message.includes('xyz'));
  });

  it('refuses to count lines in repositories over the size limit', async () => {
    const api = createSampleApi();
    const big = { ...api, repo: async (n: string) => ({ ...(await api.repo(n)), diskUsageKb: 5000 }) };
    const result = await loader().loadWidget(owner(big), newWidget('repo-loc', 'a/b'));
    assert.ok(!result.ok && /Too large to count/.test(result.message));
  });

  it('leaves repos and languages out of profile widgets as configured', async () => {
    const settings = new Map([
      ['sample-dev/aurora-cli', { ...DEFAULT_REPO_SETTINGS, hideFromProfile: true }],
      ['sample-dev/pixel-garden', { ...DEFAULT_REPO_SETTINGS, hiddenLanguages: ['CSS'] }],
    ]);
    const o = owner(createSampleApi(), { repoSettings: (r) => settings.get(r.toLowerCase()) ?? DEFAULT_REPO_SETTINGS });
    const widget = newWidget('top-languages');
    widget.options.hide = ['HTML'];
    const result = await loader().loadWidget(o, widget);
    assert.ok(result.ok);
    const names = (result.data as { languages: { name: string }[] }).languages.map((l) => l.name);
    assert.ok(!names.includes('Rust'), 'aurora-cli is the only Rust repo and is hidden');
    assert.ok(!names.includes('CSS'));
    assert.ok(!names.includes('HTML'));
    assert.ok(names.includes('TypeScript'));
  });

  it('leaves bots out of contributors when asked', async () => {
    const result = await loader().loadWidget(owner(createSampleApi()), newWidget('repo-contributors', 'sample-dev/aurora-cli'));
    assert.ok(result.ok);
    const logins = (result.data as { contributors: { login: string }[] }).contributors.map((c) => c.login);
    assert.ok(!logins.some((l) => l.endsWith('[bot]')));
  });

  it('shows a slow widget as still loading instead of waiting forever', async () => {
    const api = { ...createSampleApi(), contributors: () => new Promise<never>(() => {}) };
    const card = { widgets: [newWidget('repo-contributors', 'a/b', 'w')] } as never;
    const data = await loader().loadCard(owner(api), card, 20);
    const w = data.get('w')!;
    assert.ok(!w.ok && w.state === 'pending');
  });
});
