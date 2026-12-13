import { sign, type KeyObject } from 'node:crypto';
import { GitHubError } from './http.ts';

// Tokens of the site's own GitHub App. When GitHub refuses an owner's token,
// their cards are read with one of these instead, so they keep updating without
// the owner signing in again. The app asks for no permissions and is installed
// only on the operator's account, so its tokens read public data only. Each
// token lasts an hour and is made from the app's private key when needed; no
// long-lived token is stored anywhere.

export interface AppTokens {
  token(): Promise<string>;
}

const API = 'https://api.github.com';
// A token is renewed this long before it expires, so a slow request never runs
// on one that has just run out.
const RENEW_EARLY_MS = 5 * 60_000;

const base64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');

export function createAppTokens(appId: string, privateKey: KeyObject, fetchImpl: typeof fetch = fetch, now: () => number = Date.now): AppTokens {
  let current: { token: string; expiresAt: number } | null = null;
  let pending: Promise<string> | null = null;

  // The app proves who it is with a JSON Web Token signed by its private key.
  // It is dated a minute back against clock drift, and GitHub accepts at most
  // ten minutes of validity.
  function appJwt(): string {
    const seconds = Math.floor(now() / 1000);
    const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = base64url(JSON.stringify({ iat: seconds - 60, exp: seconds + 9 * 60, iss: appId }));
    const signature = sign('sha256', Buffer.from(`${header}.${payload}`), privateKey);
    return `${header}.${payload}.${base64url(signature)}`;
  }

  // Failures are reported as 'other', never 'auth': a problem with the app's
  // own setup must not be mistaken for an owner's refused token.
  async function call<T>(method: 'GET' | 'POST', path: string, jwt: string): Promise<T> {
    const res = await fetchImpl(API + path, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${jwt}`,
        'user-agent': 'readme-cards',
        'x-github-api-version': '2022-11-28',
      },
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    if (!res.ok) throw new GitHubError(`The site's GitHub App could not get a token: ${body.message ?? `GitHub answered ${res.status}`}`, res.status, 'other');
    return body as T;
  }

  async function renew(): Promise<string> {
    const jwt = appJwt();
    // The app can be installed only on the operator's own account, so there is
    // exactly one installation.
    const [installation] = await call<{ id: number }[]>('GET', '/app/installations', jwt);
    if (!installation) throw new GitHubError("The site's GitHub App is not installed. Install it on your own account; see docs/guides/github-app.md.", 404, 'other');
    const created = await call<{ token: string; expires_at: string }>('POST', `/app/installations/${installation.id}/access_tokens`, jwt);
    current = { token: created.token, expiresAt: Date.parse(created.expires_at) };
    return created.token;
  }

  return {
    token() {
      if (current && current.expiresAt - now() > RENEW_EARLY_MS) return Promise.resolve(current.token);
      // Cards loading at the same time share one renewal.
      pending ??= renew().finally(() => {
        pending = null;
      });
      return pending;
    },
  };
}
