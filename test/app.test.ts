import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';
import { newCard, newWidget } from '../src/shared/card.ts';
import { createApp, type AppDeps } from '../src/server/app.ts';
import { createCache } from '../src/server/cache.ts';
import type { Config } from '../src/server/config.ts';
import { createTokenCipher, sha256 } from '../src/server/crypto.ts';
import { createDataLoader } from '../src/server/data.ts';
import { openDb, type Db } from '../src/server/db.ts';
import type { GitHubApi } from '../src/server/github/api.ts';
import { GitHubError } from '../src/server/github/http.ts';
import { createSampleApi } from '../src/server/github/sample.ts';
import { assertWellFormedSvg } from './helpers.ts';

const BASE = 'http://stats.test';
const config: Config = {
  baseUrl: BASE,
  githubClientId: 'client',
  githubClientSecret: 'secret',
  secretKey: 's'.repeat(32),
  port: 0,
  host: '127.0.0.1',
  databasePath: ':memory:',
  clientDir: '/nonexistent',
  cardCacheSeconds: 1800,
  dataTtlMinutes: 60,
  locMaxRepoMb: 300,
  secureCookies: false,
  bunnyApiKey: '',
  githubApp: null,
  operator: { name: 'Erika Mustermann', address: 'Musterstraße 1, 12345 Berlin', email: 'hello@stats.test', hosting: '' },
};

let db: Db;
let app: ReturnType<typeof createApp>;
let revoked: string[];
let purged: string[][];

function buildApp(extra: Partial<AppDeps> = {}) {
  const loader = createDataLoader(createCache(db), { dataTtlMinutes: 60, locMaxRepoMb: 300 });
  app = createApp({
    config,
    db,
    cipher: createTokenCipher(config.secretKey),
    oauth: {
      authorizeUrl: (state) => `https://github.com/login/oauth/authorize?state=${state}`,
      exchange: async (code) => {
        if (code !== 'good-code') throw new Error('bad code');
        return 'gho_token';
      },
      revoke: async (token) => void revoked.push(token),
    },
    apiFor: () => createSampleApi(),
    loader,
    sampleLoader: loader,
    sampleApi: createSampleApi(),
    cdn: { purgeCards: (ids) => void purged.push(ids) },
    ...extra,
  });
}

beforeEach(() => {
  db = openDb(':memory:');
  revoked = [];
  purged = [];
  buildApp();
});

function request(path: string, init: RequestInit & { cookie?: string } = {}) {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set('cookie', init.cookie);
  if (init.method && init.method !== 'GET' && !headers.has('origin')) headers.set('origin', BASE);
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  return app.request(BASE + path, { ...init, headers });
}

async function signIn(): Promise<string> {
  const login = await request('/auth/login');
  assert.equal(login.status, 302);
  const state = new URL(login.headers.get('location')!).searchParams.get('state')!;
  const stateCookie = login.headers.get('set-cookie')!.split(';')[0]!;
  const callback = await request(`/auth/callback?code=good-code&state=${state}`, { cookie: stateCookie });
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get('location'), '/cards');
  const session = callback.headers.getSetCookie().find((c) => c.startsWith('gs_session='))!;
  assert.match(session, /HttpOnly/);
  assert.match(session, /SameSite=Lax/);
  return session.split(';')[0]!;
}

describe('sign-in', () => {
  it('signs in through GitHub and stores the token encrypted', async () => {
    const cookie = await signIn();
    const me = await (await request('/api/me', { cookie })).json();
    assert.equal(me.login, 'sample-dev');
    assert.equal(me.baseUrl, BASE);
    const row = db.getUser(1)!;
    assert.ok(row.token.startsWith('v1:'));
    assert.ok(!row.token.includes('gho_token'));
  });

  it('refuses a callback with the wrong state', async (t) => {
    const log = t.mock.method(console, 'error', () => {});
    const res = await request('/auth/callback?code=good-code&state=forged', { cookie: 'gs_oauth_state=real' });
    assert.equal(res.headers.get('location'), '/?error=signin');
    assert.match(String(log.mock.calls[0]?.arguments[0]), /state did not match/);
    assert.doesNotMatch(String(log.mock.calls[0]?.arguments[0]), /forged|real/);
  });

  it('logs why a callback without its cookie or code is refused', async (t) => {
    const log = t.mock.method(console, 'error', () => {});
    const noCookie = await request('/auth/callback?code=good-code&state=abc');
    assert.equal(noCookie.headers.get('location'), '/?error=signin');
    const denied = await request('/auth/callback?error=redirect_uri_mismatch&error_description=The+redirect_uri+MUST+match&state=abc', { cookie: 'gs_oauth_state=abc' });
    assert.equal(denied.headers.get('location'), '/?error=signin');
    const messages = log.mock.calls.map((call) => String(call.arguments[0]));
    assert.match(messages[0]!, /no sign-in cookie\. Open the site at http:\/\/stats\.test/);
    assert.match(messages[1]!, /GitHub answered "redirect_uri_mismatch": The redirect_uri MUST match/);
  });

  it('refuses a callback whose code GitHub rejects', async () => {
    const login = await request('/auth/login');
    const state = new URL(login.headers.get('location')!).searchParams.get('state')!;
    const res = await request(`/auth/callback?code=bad&state=${state}`, { cookie: login.headers.get('set-cookie')!.split(';')[0]! });
    assert.equal(res.headers.get('location'), '/?error=signin');
  });

  it('requires a session for the API', async () => {
    assert.equal(await (await request('/api/me')).json(), null, 'signed out is not an error');
    assert.equal((await request('/api/cards')).status, 401);
    assert.equal((await request('/api/cards', { cookie: 'gs_session=nope' })).status, 401);
  });

  it('keeps account answers out of shared caches', async () => {
    const cookie = await signIn();
    for (const path of ['/api/me', '/api/cards', '/api/repos', '/auth/login']) {
      assert.equal((await request(path, { cookie })).headers.get('cache-control'), 'no-store', path);
    }
    assert.equal((await request('/api/cards')).headers.get('cache-control'), 'no-store', 'errors too');
    assert.equal((await request('/api/samples/streak.svg')).headers.get('cache-control'), 'public, max-age=3600');
  });

  it('signs out', async () => {
    const cookie = await signIn();
    assert.equal((await request('/auth/logout', { method: 'POST', cookie })).status, 204);
    assert.equal(await (await request('/api/me', { cookie })).json(), null);
  });
});

describe('cards', () => {
  const card = () => newCard([newWidget('profile-stats', undefined, 'a'), newWidget('repo-overview', 'sample-dev/aurora-cli', 'b')], { name: 'Mine' });

  it('creates, lists, updates and deletes cards', async () => {
    const cookie = await signIn();
    const created = await request('/api/cards', { method: 'POST', cookie, body: JSON.stringify({ configs: [card(), card()] }) });
    assert.equal(created.status, 201);
    const [first] = await created.json();
    assert.equal((await (await request('/api/cards', { cookie })).json()).length, 2);

    const updated = await request(`/api/cards/${first.id}`, { method: 'PUT', cookie, body: JSON.stringify({ ...card(), name: 'Renamed' }) });
    assert.equal((await updated.json()).config.name, 'Renamed');

    assert.equal((await request(`/api/cards/${first.id}`, { method: 'DELETE', cookie })).status, 204);
    assert.equal((await request(`/api/cards/${first.id}`, { cookie })).status, 404);
  });

  it('clears saved, deleted and affected cards from the CDN', async () => {
    const cookie = await signIn();
    const [a, b] = await (await request('/api/cards', { method: 'POST', cookie, body: JSON.stringify({ configs: [card(), card()] }) })).json();
    assert.equal(purged.length, 0, 'new cards are not in the CDN yet');
    await request(`/api/cards/${a.id}`, { method: 'PUT', cookie, body: JSON.stringify({ ...card(), name: 'Renamed' }) });
    assert.deepEqual(purged.pop(), [a.id]);
    await request('/api/repos/sample-dev/aurora-cli/settings', { method: 'PUT', cookie, body: JSON.stringify({ hiddenLanguages: ['Shell'] }) });
    assert.deepEqual(purged.pop()?.sort(), [a.id, b.id].sort());
    await request(`/api/cards/${a.id}`, { method: 'DELETE', cookie });
    assert.deepEqual(purged.pop(), [a.id]);
    // A refused change clears nothing.
    await request(`/api/cards/${b.id}`, { method: 'PUT', cookie, body: JSON.stringify({ widgets: 'nope' }) });
    assert.equal(purged.length, 0);
    await request('/api/me', { method: 'DELETE', cookie });
    assert.deepEqual(purged.pop(), [b.id]);
  });

  it('rejects invalid cards with details', async () => {
    const cookie = await signIn();
    const res = await request('/api/cards', { method: 'POST', cookie, body: JSON.stringify({ configs: [newCard([newWidget('repo-loc')])] }) });
    assert.equal(res.status, 400);
    assert.match((await res.json()).details.join(), /repo/);
  });

  it('keeps other people out of your cards', async () => {
    const cookie = await signIn();
    const [created] = await (await request('/api/cards', { method: 'POST', cookie, body: JSON.stringify({ configs: [card()] }) })).json();
    db.upsertUser({ id: 2, login: 'other', name: null, avatarUrl: '', token: createTokenCipher(config.secretKey).encrypt('t') });
    // Sessions are stored by the SHA-256 of the cookie value.
    db.createSession(sha256('other-session'), 2, 60_000);
    const otherCookie = 'gs_session=other-session';
    assert.equal((await request(`/api/cards/${created.id}`, { cookie: otherCookie })).status, 404);
    assert.equal((await request(`/api/cards/${created.id}`, { method: 'PUT', cookie: otherCookie, body: JSON.stringify(card()) })).status, 404);
    assert.equal((await request(`/api/cards/${created.id}`, { method: 'DELETE', cookie: otherCookie })).status, 404);
  });

  it('refuses changes from other sites', async () => {
    const cookie = await signIn();
    const res = await request('/api/cards', { method: 'POST', cookie, headers: { origin: 'https://evil.example' }, body: JSON.stringify({ configs: [card()] }) });
    assert.equal(res.status, 403);
  });

  it('renders a preview of unsaved changes', async () => {
    const cookie = await signIn();
    const res = await request('/api/preview', { method: 'POST', cookie, body: JSON.stringify({ config: card() }) });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assertWellFormedSvg(await res.text());
  });

  it('serves the live card as a cacheable SVG with a strict CSP', async () => {
    const cookie = await signIn();
    const [created] = await (await request('/api/cards', { method: 'POST', cookie, body: JSON.stringify({ configs: [card()] }) })).json();
    const res = await request(`/c/${created.id}.svg`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
    assert.match(res.headers.get('cache-control')!, /public, max-age=1800/);
    assert.doesNotMatch(res.headers.get('cache-control')!, /stale-while-revalidate/, 'proxies must not show old cards to the next viewer');
    assert.match(res.headers.get('content-security-policy')!, /default-src 'none'/);
    const svg = await res.text();
    assertWellFormedSvg(svg);
    assert.match(svg, /Sample Developer/);

    const again = await request(`/c/${created.id}.svg`, { headers: { 'if-none-match': res.headers.get('etag')! } });
    assert.equal(again.status, 304);

    const light = await (await request(`/c/${created.id}.svg?theme=github-light`)).text();
    assert.match(light, /fill="#ffffff"/);
  });

  it('answers unknown cards with a 404 image', async () => {
    const res = await request('/c/doesnotexist.svg');
    assert.equal(res.status, 404);
    assert.match(await res.text(), /does not exist/);
  });
});

describe('repos and account', () => {
  it('lists repos and saves per-repo settings', async () => {
    const cookie = await signIn();
    const repos = await (await request('/api/repos', { cookie })).json();
    assert.ok(repos.some((r: { fullName: string }) => r.fullName === 'sample-dev/aurora-cli'));
    const saved = await request('/api/repos/sample-dev/aurora-cli/settings', { method: 'PUT', cookie, body: JSON.stringify({ displayName: 'Aurora', hiddenLanguages: ['Shell'] }) });
    assert.equal(saved.status, 200);
    const again = await (await request('/api/repos', { cookie })).json();
    assert.equal(again.find((r: { fullName: string }) => r.fullName === 'sample-dev/aurora-cli').settings.displayName, 'Aurora');
    const bad = await request('/api/repos/sample-dev/aurora-cli/settings', { method: 'PUT', cookie, body: JSON.stringify({ displayName: 5 }) });
    assert.equal(bad.status, 400);
  });

  it('deletes the account, its cards and revokes the GitHub grant', async () => {
    const cookie = await signIn();
    const [created] = await (await request('/api/cards', { method: 'POST', cookie, body: JSON.stringify({ configs: [newCard([newWidget('text')])] }) })).json();
    assert.equal((await request('/api/me', { method: 'DELETE', cookie })).status, 204);
    assert.deepEqual(revoked, ['gho_token']);
    assert.equal(db.getUser(1), undefined);
    assert.equal((await request(`/c/${created.id}.svg`)).status, 404);
  });

  it('asks for a new sign-in when the stored token no longer decrypts', async () => {
    const cookie = await signIn();
    const [created] = await (await request('/api/cards', { method: 'POST', cookie, body: JSON.stringify({ configs: [newCard([newWidget('profile-stats')])] }) })).json();
    // What a changed SECRET_KEY looks like to the server.
    db.upsertUser({ id: 1, login: 'sample-dev', name: null, avatarUrl: '', token: createTokenCipher('another key that is 32 chars long').encrypt('gho_token') });
    const card = await request(`/c/${created.id}.svg`);
    assert.equal(card.status, 200);
    assertWellFormedSvg(await card.text());
    assert.equal((await (await request('/api/me', { cookie })).json()).tokenValid, false);
  });

  it('keeps cards updating with the site\'s GitHub App when GitHub refuses the token', async () => {
    let refuse = false;
    let tokenCalls = 0;
    let backupCalls = 0;
    // Every call with the owner's token fails once `refuse` is set, as after GitHub stops accepting it.
    const ownerApi = new Proxy(createSampleApi(), {
      get: (target, name: keyof GitHubApi) => (...args: unknown[]) => {
        if (!refuse) return (target[name] as (...a: unknown[]) => unknown)(...args);
        tokenCalls++;
        return Promise.reject(new GitHubError('Bad credentials', 401, 'auth'));
      },
    });
    const backupApi = new Proxy(createSampleApi(), {
      get: (target, name: keyof GitHubApi) => (...args: unknown[]) => (backupCalls++, (target[name] as (...a: unknown[]) => unknown)(...args)),
    });
    buildApp({ apiFor: () => ownerApi, appApiFor: (userId) => (assert.equal(userId, 1), backupApi) });
    const cookie = await signIn();
    const [created] = await (await request('/api/cards', { method: 'POST', cookie, body: JSON.stringify({ configs: [newCard([newWidget('profile-stats')])] }) })).json();
    refuse = true;
    const card = await request(`/c/${created.id}.svg`);
    assert.equal(card.status, 200);
    const svg = await card.text();
    assertWellFormedSvg(svg);
    assert.doesNotMatch(svg, /sign in again/);
    assert.ok(tokenCalls > 0 && backupCalls > 0, 'the token was tried, then the app read the data');
    const me = await (await request('/api/me', { cookie })).json();
    assert.equal(me.tokenValid, false);
    assert.equal(me.backupAccess, true);

    // A refused token is not tried again: the next card reads with the app straight away.
    const before = { tokenCalls, backupCalls };
    const [streak] = await (await request('/api/cards', { method: 'POST', cookie, body: JSON.stringify({ configs: [newCard([newWidget('streak')])] }) })).json();
    assert.doesNotMatch(await (await request(`/c/${streak.id}.svg`)).text(), /sign in again/);
    assert.equal(tokenCalls, before.tokenCalls);
    assert.ok(backupCalls > before.backupCalls);
  });

  it('reads with the site\'s GitHub App when the stored token no longer decrypts', async () => {
    let backupUsed = 0;
    buildApp({ appApiFor: () => (backupUsed++, createSampleApi()) });
    const cookie = await signIn();
    const [created] = await (await request('/api/cards', { method: 'POST', cookie, body: JSON.stringify({ configs: [newCard([newWidget('profile-stats')])] }) })).json();
    db.upsertUser({ id: 1, login: 'sample-dev', name: null, avatarUrl: '', token: createTokenCipher('another key that is 32 chars long').encrypt('gho_token') });
    db.deleteCache('profile:1');
    const card = await request(`/c/${created.id}.svg`);
    assert.doesNotMatch(await card.text(), /sign in again/);
    assert.ok(backupUsed > 0);
    assert.equal((await (await request('/api/me', { cookie })).json()).tokenValid, false);
  });

  it('tells the pages whether the site has backup access', async () => {
    assert.equal((await (await request('/api/legal')).json()).backupAccess, false);
    const cookie = await signIn();
    assert.equal((await (await request('/api/me', { cookie })).json()).backupAccess, false);
    buildApp({ appApiFor: () => createSampleApi() });
    assert.equal((await (await request('/api/legal')).json()).backupAccess, true);
  });

  it('forgets the GitHub data cached for a deleted account', async () => {
    const cookie = await signIn();
    const card = newCard([newWidget('profile-header'), newWidget('streak')]);
    assert.equal((await request('/api/preview', { method: 'POST', cookie, body: JSON.stringify({ config: card }) })).status, 200);
    assert.ok(db.getCache('profile:1') && db.getCache('history:1'));
    assert.equal((await request('/api/me', { method: 'DELETE', cookie })).status, 204);
    assert.equal(db.getCache('profile:1'), undefined);
    assert.equal(db.getCache('history:1'), undefined);
  });
});

describe('samples and pages', () => {
  it('serves sample widgets without signing in', async () => {
    const res = await request('/api/samples/repo-loc.svg?theme=nord');
    assert.equal(res.status, 200);
    assertWellFormedSvg(await res.text());
    assert.equal((await request('/api/samples/showcase.svg')).status, 200);
    assert.equal((await request('/api/samples/nope.svg')).status, 404);
  });

  it('explains when the editor has not been built', async () => {
    const res = await request('/cards');
    assert.equal(res.status, 503);
    assert.equal((await request('/definitely-not-a-page')).status, 404);
  });

  it('serves the site stats, the stats card and the stats page without signing in', async () => {
    const stats = await request('/api/stats');
    assert.equal(stats.status, 200);
    assert.equal((await stats.json()).totals.users, 0);
    const card = await request('/stats.svg?theme=nord');
    assert.equal(card.status, 200);
    assert.match(card.headers.get('content-type') ?? '', /image\/svg\+xml/);
    assertWellFormedSvg(await card.text());
    assert.equal((await request('/stats')).status, 503, 'the page belongs to the app, which is not built here');
  });

  it('serves the operator details and the legal pages without signing in', async () => {
    const res = await request('/api/legal');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { name: 'Erika Mustermann', address: 'Musterstraße 1, 12345 Berlin', email: 'hello@stats.test', hosting: '', backupAccess: false });
    // 503 means "the page belongs to the app, which is not built here", not 404.
    for (const page of ['/imprint', '/privacy', '/terms']) assert.equal((await request(page)).status, 503, page);
  });
});

describe('search engines and link previews', () => {
  // A stand-in for the built app: the real index.html, so these tests notice
  // when its title or description no longer look the way the server expects.
  const clientDir = mkdtempSync(join(tmpdir(), 'readme-cards-client-'));
  copyFileSync(new URL('../src/client/index.html', import.meta.url), join(clientDir, 'index.html'));
  const shell = readFileSync(join(clientDir, 'index.html'), 'utf8');
  writeFileSync(join(clientDir, 'landing.html'), shell.replace('<div id="app"></div>', '<div id="app"><h1>Pre-rendered</h1></div>'));
  writeFileSync(join(clientDir, 'og.png'), 'not really a png');
  after(() => rmSync(clientDir, { recursive: true, force: true }));
  const page = async (path: string) => {
    buildApp({ config: { ...config, clientDir } });
    const res = await request(path);
    assert.equal(res.status, 200, path);
    return res.text();
  };
  const count = (html: string, pattern: RegExp) => html.match(new RegExp(pattern, 'g'))?.length ?? 0;

  it('lets crawlers in, except into the API and sign-in, and names the sitemap', async () => {
    const res = await request('/robots.txt');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /text\/plain/);
    const robots = await res.text();
    for (const line of ['User-agent: *', 'Disallow: /api/', 'Allow: /api/samples/', 'Disallow: /auth/', `Sitemap: ${BASE}/sitemap.xml`]) {
      assert.ok(robots.split('\n').includes(line), line);
    }
    // App pages must stay crawlable, or their noindex is never seen.
    assert.doesNotMatch(robots, /Disallow: \/(cards|repos|account|imprint)/);
  });

  it('lists only the pages search engines may show in the sitemap', async () => {
    const res = await request('/sitemap.xml');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /application\/xml/);
    const locs = [...(await res.text()).matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    assert.deepEqual(locs, [`${BASE}/`, `${BASE}/stats`]);
  });

  it('gives the landing page its title, canonical link, link preview and structured data', async () => {
    const html = await page('/?error=signin');
    assert.equal(count(html, /<title>/), 1);
    assert.equal(count(html, /<meta name="description"/), 1);
    assert.match(html, /<title>README\.cards: GitHub stats cards for your profile and repos<\/title>/);
    // The query is left out, so every variant of the address counts as one page.
    assert.match(html, new RegExp(`<link rel="canonical" href="${BASE}/" />`));
    assert.doesNotMatch(html, /name="robots"/);
    assert.match(html, new RegExp(`<meta property="og:image" content="${BASE}/og.png" />`));
    assert.match(html, /<meta name="twitter:card" content="summary_large_image" \/>/);
    assert.match(html, /<script type="module" src="\/main.tsx"><\/script>/, 'the app is still loaded');
    const json = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1];
    assert.ok(json, 'structured data');
    const website = JSON.parse(json)['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebSite');
    assert.deepEqual(website, { '@type': 'WebSite', '@id': `${BASE}/#website`, name: 'README.cards', alternateName: 'stats.test', url: `${BASE}/` });
  });

  it('gives the stats page its own title and canonical link', async () => {
    const html = await page('/stats');
    assert.match(html, /<title>Stats · README\.cards<\/title>/);
    assert.match(html, new RegExp(`<link rel="canonical" href="${BASE}/stats" />`));
    assert.doesNotMatch(html, /application\/ld\+json/, 'structured data only on the home page');
  });

  it('keeps app pages and legal pages out of search results', async () => {
    for (const path of ['/cards', '/cards/new', '/cards/Ab3dE5fG7hJ', '/repos', '/account', '/imprint', '/privacy', '/terms']) {
      const html = await page(path);
      assert.match(html, /<meta name="robots" content="noindex" \/>/, path);
      assert.doesNotMatch(html, /rel="canonical"/, path);
    }
    assert.match(await page('/imprint'), /<title>Imprint · README\.cards<\/title>/);
  });

  it('escapes the address it writes into the page', async () => {
    const html = await page('/cards/%22%3E%3Cimg%20src=x%3E');
    assert.doesNotMatch(html, /"><img src=x>/);
  });

  it('sends the pre-rendered landing page for the home page only', async () => {
    const home = await page('/');
    assert.match(home, /<div id="app"><h1>Pre-rendered<\/h1><\/div>/);
    assert.match(home, /<link rel="canonical"/, 'with its head tags');
    // Signed-out visitors see the landing page on app pages too, but those must
    // not show it before the app knows who is signed in.
    for (const path of ['/stats', '/cards']) assert.match(await page(path), /<div id="app"><\/div>/, path);
  });

  it('serves the link preview image', async () => {
    buildApp({ config: { ...config, clientDir } });
    const res = await request('/og.png');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.equal(res.headers.get('cache-control'), 'public, max-age=86400');
  });
});
