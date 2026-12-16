import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { CardRecord, LegalInfo, Me, RepoListItem, SiteStats } from '../shared/api.ts';
import {
  DEFAULT_REPO_SETTINGS,
  isRepoName,
  MAX_CARDS_PER_USER,
  newCard,
  newWidget,
  sanitizeCard,
  sanitizeRepoSettings,
  type CardConfig,
} from '../shared/card.ts';
import { THEMES } from '../shared/themes.ts';
import { isWidgetType, widgetSpec } from '../shared/widgets.ts';
import type { Config } from './config.ts';
import { noPurge, type CdnPurger } from './cdn.ts';
import { renderSiteCard } from './render/site.ts';
import { pageHead, robotsTxt, sitemapXml, withHead } from './seo.ts';
import { createSiteStats } from './stats.ts';
import { cardId, randomToken, safeEqual, sha256, type TokenCipher } from './crypto.ts';
import type { DataLoader, Owner } from './data.ts';
import type { CardRow, Db, UserRow } from './db.ts';
import { withFallback, type GitHubApi } from './github/api.ts';
import { GitHubError } from './github/http.ts';
import { SAMPLE_REPO } from './github/sample.ts';
import type { OAuthClient } from './oauth.ts';
import { renderCard, type CardNames } from './render/card.ts';

export interface AppDeps {
  config: Config;
  db: Db;
  cipher: TokenCipher;
  oauth: OAuthClient;
  apiFor(token: string): GitHubApi;
  // Reads an owner's public data with the site's GitHub App instead of their
  // token. Absent when no app is set up.
  appApiFor?(userId: number): GitHubApi;
  loader: DataLoader;
  // The loader used for sample previews; it reads made-up data only.
  sampleLoader: DataLoader;
  sampleApi: GitHubApi;
  // Clears changed cards from the CDN; none by default.
  cdn?: CdnPurger;
}

type Env = { Variables: { user: UserRow | undefined } };

const SESSION_COOKIE = 'gs_session';
const STATE_COOKIE = 'gs_oauth_state';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CARD_ID = /^[A-Za-z0-9_-]{6,32}$/;
// Cards are fetched by GitHub's image proxy, which gives up after a few
// seconds; slower data shows as "still loading" and is ready next time.
const LIVE_WAIT_MS = 8000;
const PREVIEW_WAIT_MS = 25_000;

const HTML_CSP = [
  "default-src 'self'",
  "img-src 'self' data: blob: https://avatars.githubusercontent.com",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

// SVGs may be opened directly in a browser tab; this stops anything in them
// from running even if a value slipped past escaping.
const SVG_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'";

const APP_ROUTES = /^\/(cards(\/.*)?|repos|account|imprint|privacy|terms|stats)?$/;

export function createApp(deps: AppDeps) {
  const { config, db, cipher, oauth } = deps;
  const app = new Hono<Env>();
  const origin = new URL(config.baseUrl).origin;
  // Shown in the credit line of every card, e.g. "readme.cards".
  const siteHost = new URL(config.baseUrl).host;
  const cdn = deps.cdn ?? noPurge;
  const siteStats = createSiteStats(db);

  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  });

  // Answers about an account must never be kept by a shared cache, such as a
  // CDN in front of the site, or one person's data could reach another. Routes
  // that are safe to cache, like the sample previews, set their own header.
  for (const path of ['/api/*', '/auth/*']) {
    app.use(path, async (c, next) => {
      await next();
      if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
    });
  }

  // Session lookup. The cookie holds a random token; only its hash is stored.
  app.use('*', async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE);
    c.set('user', token ? db.sessionUser(sha256(token)) : undefined);
    await next();
  });

  // Requests that change something must come from this site. Session cookies
  // are SameSite=Lax already; checking Origin as well covers older browsers.
  app.use('*', async (c, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) && c.req.header('origin') !== origin) {
      return c.json({ error: 'Request from another site refused.' }, 403);
    }
    await next();
  });

  app.use('/api/*', bodyLimit({ maxSize: 512 * 1024, onError: (c) => c.json({ error: 'Request is too large.' }, 413) }));

  const sessionCookie = (c: Context<Env>, value: string, maxAge: number) =>
    setCookie(c, SESSION_COOKIE, value, { httpOnly: true, secure: config.secureCookies, sameSite: 'Lax', path: '/', maxAge });

  // A stored token that no longer decrypts, because SECRET_KEY was changed, is
  // handled like one GitHub refused: the owner is asked to sign in again, and
  // until then the site's GitHub App reads their data, or without an app,
  // cached data is shown and nothing new is fetched.
  const locked = () => Promise.reject(new GitHubError('The stored GitHub token cannot be decrypted.', 401, 'auth'));
  const lockedApi: GitHubApi = {
    viewer: locked,
    profile: locked,
    contributionHistory: locked,
    repos: locked,
    repo: locked,
    contributors: locked,
    commitActivity: locked,
    codeFrequency: locked,
    starHistory: locked,
    actions: locked,
    loc: locked,
    image: locked,
  };

  function apiForUser(user: UserRow): GitHubApi {
    const backup = deps.appApiFor?.(user.id);
    let token: string;
    try {
      token = cipher.decrypt(user.token);
    } catch {
      if (user.token_valid === 1) db.markTokenInvalid(user.id);
      return backup ?? lockedApi;
    }
    if (!backup) return deps.apiFor(token);
    // A token GitHub has refused once is not tried again until the owner signs in.
    if (user.token_valid === 0) return backup;
    return withFallback(deps.apiFor(token), backup, () => db.markTokenInvalid(user.id));
  }

  function ownerFor(user: UserRow, api?: GitHubApi): Owner {
    const settings = db.listRepoSettings(user.id);
    return {
      userId: user.id,
      login: user.login,
      name: user.name,
      api: api ?? apiForUser(user),
      repoSettings: (repo) => settings.get(repo.toLowerCase()) ?? DEFAULT_REPO_SETTINGS,
      onAuthFailure: () => db.markTokenInvalid(user.id),
    };
  }

  function namesFor(owner: Owner): CardNames {
    return {
      user: owner.name || owner.login,
      repo: (fullName) => owner.repoSettings(fullName).displayName || fullName.split('/')[1] || fullName,
    };
  }

  const toRecord = (row: CardRow): CardRecord => ({ id: row.id, config: row.config, createdAt: row.created_at, updatedAt: row.updated_at });

  function svgResponse(c: Context, svg: string, cacheControl: string, status: 200 | 404 = 200) {
    const etag = `W/"${sha256(svg).slice(0, 24)}"`;
    c.header('Content-Type', 'image/svg+xml; charset=utf-8');
    c.header('Cache-Control', cacheControl);
    c.header('Content-Security-Policy', SVG_CSP);
    c.header('ETag', etag);
    if (status === 200 && c.req.header('if-none-match') === etag) return c.body(null, 304);
    return c.body(svg, status);
  }

  function messageSvg(message: string) {
    const card = newCard([newWidget('text', undefined, 'msg')], { name: message });
    card.widgets[0]!.options.text = message;
    return renderCard(card, new Map([['msg', { ok: true, data: {} }]]), { names: { user: '', repo: () => '' } });
  }

  app.get('/healthz', (c) => c.text('ok'));

  // --- For search engines ----------------------------------------------------

  app.get('/robots.txt', (c) => {
    c.header('Cache-Control', 'public, max-age=3600');
    return c.text(robotsTxt(config.baseUrl));
  });

  app.get('/sitemap.xml', (c) => {
    c.header('Content-Type', 'application/xml; charset=utf-8');
    c.header('Cache-Control', 'public, max-age=3600');
    return c.body(sitemapXml(config.baseUrl));
  });

  // --- Sign-in ---------------------------------------------------------------

  app.get('/auth/login', (c) => {
    const state = randomToken(16);
    setCookie(c, STATE_COOKIE, state, { httpOnly: true, secure: config.secureCookies, sameSite: 'Lax', path: '/auth', maxAge: 600 });
    return c.redirect(oauth.authorizeUrl(state));
  });

  app.get('/auth/callback', async (c) => {
    const state = c.req.query('state') ?? '';
    const expected = getCookie(c, STATE_COOKIE) ?? '';
    deleteCookie(c, STATE_COOKIE, { path: '/auth' });
    const code = c.req.query('code');
    // The log says why, so whoever runs the server can tell a cancelled sign-in
    // from a misconfigured OAuth App or a wrong address. Codes and states are
    // secrets and never logged; GitHub's error text is cut down to plain text.
    const fromGitHub = (key: string) => (c.req.query(key) ?? '').replace(/[^\x20-\x7e]/g, '').slice(0, 200);
    const problem = c.req.query('error')
      ? `GitHub answered "${fromGitHub('error')}": ${fromGitHub('error_description') || 'no description'}`
      : !code
        ? 'GitHub sent no code.'
        : !expected
          ? `the browser sent no sign-in cookie. Open the site at ${config.baseUrl} (BASE_URL), not under another address, and try again.`
          : !safeEqual(state, expected)
            ? 'the sign-in state did not match. Sign-in may have been started twice, for example in two tabs.'
            : null;
    if (problem || !code) {
      console.error(`Sign-in failed: ${problem}`);
      return c.redirect('/?error=signin');
    }
    try {
      const token = await oauth.exchange(code);
      const viewer = await deps.apiFor(token).viewer();
      db.upsertUser({ id: viewer.id, login: viewer.login, name: viewer.name, avatarUrl: viewer.avatarUrl, token: cipher.encrypt(token) });
      const session = randomToken();
      db.createSession(sha256(session), viewer.id, SESSION_TTL_MS);
      sessionCookie(c, session, SESSION_TTL_MS / 1000);
      return c.redirect('/cards');
    } catch (err) {
      console.error('Sign-in failed:', err);
      return c.redirect('/?error=signin');
    }
  });

  app.post('/auth/logout', (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) db.deleteSession(sha256(token));
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.body(null, 204);
  });

  // --- Sample previews (no sign-in needed) -------------------------------------

  app.get('/api/samples/:file', async (c) => {
    const name = c.req.param('file').replace(/\.svg$/, '');
    const theme = THEMES.some((t) => t.id === c.req.query('theme')) ? c.req.query('theme')! : undefined;
    let card: CardConfig;
    if (name === 'showcase') {
      card = newCard(
        [
          { ...newWidget('profile-header', undefined, 'a'), span: 2 },
          newWidget('profile-stats', undefined, 'b'),
          { ...newWidget('top-languages', undefined, 'c'), options: { ...newWidget('top-languages').options, layout: 'donut', max: 5 } },
          { ...newWidget('heatmap', undefined, 'd'), span: 2 },
        ],
        { name: 'Sample card', width: 900, columns: 2, theme: theme ?? 'github-dark' },
      );
    } else if (isWidgetType(name)) {
      const spec = widgetSpec(name)!;
      card = newCard([newWidget(name, SAMPLE_REPO, 'w')], { name: spec.label, width: 495, theme: theme ?? 'github-dark' });
    } else {
      return c.json({ error: 'Unknown sample.' }, 404);
    }
    const owner = ownerFor({ id: 0, login: 'sample-dev', name: 'Sample Developer', avatar_url: '', token: '', token_valid: 1 }, deps.sampleApi);
    owner.repoSettings = () => DEFAULT_REPO_SETTINGS;
    const data = await deps.sampleLoader.loadCard(owner, card, PREVIEW_WAIT_MS);
    return svgResponse(c, renderCard(card, data, { names: namesFor(owner), credit: siteHost }), 'public, max-age=3600');
  });

  // --- Signed-in API -----------------------------------------------------------

  // Answers null rather than 401 when nobody is signed in: the editor asks on
  // every page load, and a signed-out visitor is not an error.
  app.get('/api/me', (c) => {
    const u = c.get('user');
    if (!u) return c.json(null);
    const me: Me = {
      id: u.id,
      login: u.login,
      name: u.name,
      avatarUrl: u.avatar_url,
      tokenValid: u.token_valid === 1,
      backupAccess: Boolean(deps.appApiFor),
      baseUrl: config.baseUrl,
    };
    return c.json(me);
  });

  // Public: the legal pages must be readable without signing in.
  app.get('/api/legal', (c) => c.json({ ...config.operator, backupAccess: Boolean(deps.appApiFor) } satisfies LegalInfo));
  // Public totals for the stats page; only counts, never single accounts.
  app.get('/api/stats', (c) => c.json(siteStats() satisfies SiteStats));

  app.use('/api/*', async (c, next) => {
    if (c.req.path.startsWith('/api/samples/')) return next();
    if (!c.get('user')) return c.json({ error: 'Please sign in.' }, 401);
    await next();
  });

  const user = (c: Context<Env>) => c.get('user')!;

  app.delete('/api/me', async (c) => {
    const u = user(c);
    const cardIds = db.listCards(u.id).map((row) => row.id);
    try {
      await oauth.revoke(cipher.decrypt(u.token));
    } catch (err) {
      // The account is deleted either way; the user can still remove the app
      // under GitHub → Settings → Applications.
      console.error('Revoking the GitHub grant failed:', err);
    }
    db.deleteUser(u.id);
    deps.loader.forgetUser(u.id);
    cdn.purgeCards(cardIds);
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.body(null, 204);
  });

  app.get('/api/repos', async (c) => {
    const owner = ownerFor(user(c));
    try {
      const repos = await deps.loader.listRepos(owner);
      const items: RepoListItem[] = repos.map((r) => ({
        fullName: r.fullName,
        description: r.description,
        isFork: r.isFork,
        isArchived: r.isArchived,
        stars: r.stars,
        pushedAt: r.pushedAt,
        primaryLanguage: r.primaryLanguage,
        languages: r.languages.map((l) => l.name),
        owned: r.owned,
        settings: owner.repoSettings(r.fullName),
      }));
      return c.json(items);
    } catch (err) {
      console.error('Listing repos failed:', err);
      return c.json({ error: 'Could not load your repositories from GitHub.' }, 502);
    }
  });

  app.put('/api/repos/:owner/:name/settings', async (c) => {
    const repo = `${c.req.param('owner')}/${c.req.param('name')}`;
    if (!isRepoName(repo)) return c.json({ error: 'Not a repository name.' }, 400);
    const body = await c.req.json().catch(() => null);
    const result = sanitizeRepoSettings(body);
    if (result.errors.length) return c.json({ error: 'Invalid settings.', details: result.errors }, 400);
    db.putRepoSettings(user(c).id, repo, result.value);
    // Hidden languages and "leave out of profile widgets" also change profile
    // widgets, so every card of the account may look different now.
    cdn.purgeCards(db.listCards(user(c).id).map((row) => row.id));
    return c.json(result.value);
  });

  app.get('/api/cards', (c) => c.json(db.listCards(user(c).id).map(toRecord)));

  app.post('/api/cards', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { configs?: unknown } | null;
    const configs = Array.isArray(body?.configs) ? body.configs : null;
    if (!configs?.length) return c.json({ error: 'Send at least one card in "configs".' }, 400);
    const u = user(c);
    if (db.countCards(u.id) + configs.length > MAX_CARDS_PER_USER) {
      return c.json({ error: `You can have at most ${MAX_CARDS_PER_USER} cards.` }, 400);
    }
    const cards: { id: string; config: CardConfig }[] = [];
    for (const [i, raw] of configs.entries()) {
      const result = sanitizeCard(raw);
      if (result.errors.length) return c.json({ error: `Card ${i + 1} is not valid.`, details: result.errors }, 400);
      cards.push({ id: cardId(), config: result.value });
    }
    const t = db.insertCards(u.id, cards);
    return c.json(cards.map((card) => ({ ...card, createdAt: t, updatedAt: t })), 201);
  });

  app.get('/api/cards/:id', (c) => {
    const row = db.getCard(c.req.param('id'));
    if (!row || row.user_id !== user(c).id) return c.json({ error: 'Card not found.' }, 404);
    return c.json(toRecord(row));
  });

  app.put('/api/cards/:id', async (c) => {
    const result = sanitizeCard(await c.req.json().catch(() => null));
    if (result.errors.length) return c.json({ error: 'The card is not valid.', details: result.errors }, 400);
    const updatedAt = db.updateCard(c.req.param('id'), user(c).id, result.value);
    if (updatedAt === null) return c.json({ error: 'Card not found.' }, 404);
    cdn.purgeCards([c.req.param('id')]);
    return c.json({ id: c.req.param('id'), config: result.value, updatedAt });
  });

  app.delete('/api/cards/:id', (c) => {
    if (!db.deleteCard(c.req.param('id'), user(c).id)) return c.json({ error: 'Card not found.' }, 404);
    cdn.purgeCards([c.req.param('id')]);
    return c.body(null, 204);
  });

  app.post('/api/preview', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { config?: unknown } | null;
    const result = sanitizeCard(body?.config);
    if (result.errors.length) return c.json({ error: 'The card is not valid.', details: result.errors }, 400);
    const owner = ownerFor(user(c));
    const data = await deps.loader.loadCard(owner, result.value, PREVIEW_WAIT_MS);
    return svgResponse(c, renderCard(result.value, data, { names: namesFor(owner), credit: siteHost }), 'no-store');
  });

  app.all('/api/*', (c) => c.json({ error: 'Not found.' }, 404));

  // --- Public card images ------------------------------------------------------

  // The site's own stats card, e.g. for the project's README.
  app.get('/stats.svg', (c) => {
    const themeParam = c.req.query('theme');
    const themeOverride = THEMES.some((t) => t.id === themeParam) ? themeParam : undefined;
    return svgResponse(c, renderSiteCard(siteStats(), { themeOverride, credit: siteHost }), 'public, max-age=1800, s-maxage=1800');
  });

  app.get('/c/:file', async (c) => {
    const id = c.req.param('file').replace(/\.svg$/, '');
    const row = CARD_ID.test(id) ? db.getCard(id) : undefined;
    const owner = row && db.getUser(row.user_id);
    if (!row || !owner) return svgResponse(c, messageSvg('This card does not exist (any more).'), 'public, max-age=300', 404);
    const themeParam = c.req.query('theme');
    const themeOverride = THEMES.some((t) => t.id === themeParam) ? themeParam : undefined;
    const o = ownerFor(owner);
    const data = await deps.loader.loadCard(o, row.config, LIVE_WAIT_MS);
    const svg = renderCard(row.config, data, { names: namesFor(o), themeOverride, credit: siteHost });
    // Cards with missing pieces are cached briefly, so the finished card
    // replaces them soon. An expired copy may only stand in while this server
    // can't be reached, such as during a deploy. stale-while-revalidate would
    // let GitHub's image proxy show a rarely seen card as it was when it was
    // last seen, which can be days ago.
    const complete = [...data.values()].every((d) => d.ok);
    const maxAge = complete ? config.cardCacheSeconds : Math.min(60, config.cardCacheSeconds);
    return svgResponse(c, svg, `public, max-age=${maxAge}, s-maxage=${maxAge}, stale-if-error=86400`);
  });

  // --- The editor (built single-page app) -----------------------------------------

  const indexPath = join(config.clientDir, 'index.html');
  // The landing page drawn at build time (see scripts/prerender.ts).
  const landingPath = join(config.clientDir, 'landing.html');
  app.use(
    '/assets/*',
    serveStatic({
      root: config.clientDir,
      onFound: (_path, c) => {
        // Vite puts a content hash in every asset name, so they never change.
        c.header('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );
  app.get('/favicon.svg', serveStatic({ root: config.clientDir }));
  // The picture link previews show. Its name has no hash, so it is kept for a
  // day only; sites that show previews keep their own copy anyway. The header
  // is set once the file is sent: a header set in onFound only gets through
  // with the Node server's own Response, which tests don't use.
  app.get(
    '/og.png',
    async (c, next) => {
      await next();
      if (c.res.ok) c.header('Cache-Control', 'public, max-age=86400');
    },
    serveStatic({ root: config.clientDir }),
  );

  app.get('*', (c) => {
    if (!APP_ROUTES.test(c.req.path)) return c.text('Not found', 404);
    if (!existsSync(indexPath)) {
      return c.text('The editor has not been built yet. Run "npm run build", or use "npm run dev" while developing.', 503);
    }
    c.header('Content-Security-Policy', HTML_CSP);
    c.header('Cache-Control', 'no-cache');
    const file = c.req.path === '/' && existsSync(landingPath) ? landingPath : indexPath;
    return c.html(withHead(readFileSync(file, 'utf8'), pageHead(c.req.path, config.baseUrl)));
  });

  return app;
}
