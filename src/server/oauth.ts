import type { Config } from './config.ts';

// Sign-in through a GitHub OAuth App. No scopes are requested, so the token can
// only read public data, which is all the cards need.

export interface OAuthClient {
  authorizeUrl(state: string): string;
  exchange(code: string): Promise<string>;
  // Removes the app's authorisation from the user's GitHub account.
  revoke(token: string): Promise<void>;
}

export function createOAuthClient(config: Config, fetchImpl: typeof fetch = fetch): OAuthClient {
  const redirectUri = `${config.baseUrl}/auth/callback`;
  return {
    authorizeUrl(state) {
      const url = new URL('https://github.com/login/oauth/authorize');
      url.searchParams.set('client_id', config.githubClientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('state', state);
      url.searchParams.set('allow_signup', 'true');
      return url.toString();
    },

    async exchange(code) {
      const res = await fetchImpl('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'githubstats-cards' },
        body: JSON.stringify({ client_id: config.githubClientId, client_secret: config.githubClientSecret, code, redirect_uri: redirectUri }),
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string; error_description?: string };
      if (!res.ok || !body.access_token) throw new Error(`GitHub sign-in failed: ${body.error_description ?? body.error ?? res.status}`);
      return body.access_token;
    },

    async revoke(token) {
      const basic = Buffer.from(`${config.githubClientId}:${config.githubClientSecret}`).toString('base64');
      const res = await fetchImpl(`https://api.github.com/applications/${encodeURIComponent(config.githubClientId)}/grant`, {
        method: 'DELETE',
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Basic ${basic}`,
          'content-type': 'application/json',
          'user-agent': 'githubstats-cards',
        },
        body: JSON.stringify({ access_token: token }),
        signal: AbortSignal.timeout(15_000),
      });
      // 404 means the grant is already gone, which is what we want.
      if (!res.ok && res.status !== 404) throw new Error(`Revoking the GitHub authorisation failed with ${res.status}`);
    },
  };
}
