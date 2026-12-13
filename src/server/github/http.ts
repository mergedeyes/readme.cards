// Thin wrapper over GitHub's REST and GraphQL APIs that turns failures into
// GitHubError values the rest of the server can act on.

export type GitHubErrorKind = 'auth' | 'not_found' | 'rate_limit' | 'too_large' | 'other';

export class GitHubError extends Error {
  readonly status: number;
  readonly kind: GitHubErrorKind;
  constructor(message: string, status: number, kind: GitHubErrorKind) {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
    this.kind = kind;
  }
}

export interface RestResponse<T> {
  status: number;
  data: T;
  headers: Headers;
}

export interface GitHubHttp {
  rest<T>(path: string, opts?: { accept?: string }): Promise<RestResponse<T>>;
  graphql<T>(query: string, variables: Record<string, unknown>): Promise<T>;
  // Raw response for large downloads (repository tarballs); the caller streams it.
  download(path: string, signal: AbortSignal): Promise<Response>;
  // Avatars live on avatars.githubusercontent.com, not the API host.
  image(url: string): Promise<{ type: string; bytes: Uint8Array }>;
}

const API = 'https://api.github.com';
const TIMEOUT_MS = 15_000;

// A fixed token, or a function for tokens that expire and are renewed, such as
// those of the site's GitHub App.
export type TokenSource = string | (() => Promise<string>);

export function createHttp(token: TokenSource | null, fetchImpl: typeof fetch = fetch): GitHubHttp {
  const headers = async (accept = 'application/vnd.github+json'): Promise<Record<string, string>> => {
    const value = typeof token === 'function' ? await token() : token;
    return {
      accept,
      'user-agent': 'readme-cards',
      'x-github-api-version': '2022-11-28',
      ...(value ? { authorization: `Bearer ${value}` } : {}),
    };
  };

  async function fail(res: Response): Promise<never> {
    let message = `GitHub answered ${res.status}`;
    try {
      const body = (await res.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      // Not JSON; keep the status message.
    }
    if (res.status === 401) throw new GitHubError(message, 401, 'auth');
    if (res.status === 404) throw new GitHubError(message, 404, 'not_found');
    if (res.status === 429 || (res.status === 403 && (res.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(message)))) {
      throw new GitHubError(message, res.status, 'rate_limit');
    }
    if (res.status === 422 || (res.status === 403 && /too large/i.test(message))) throw new GitHubError(message, res.status, 'too_large');
    throw new GitHubError(message, res.status, 'other');
  }

  return {
    async rest<T>(path: string, opts: { accept?: string } = {}) {
      const res = await fetchImpl(path.startsWith('https://') ? path : API + path, {
        headers: await headers(opts.accept),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) return fail(res);
      // 202 means GitHub is still computing a statistic; 204 means "no content",
      // e.g. contributors of an empty repo. Callers decide what that means.
      const data = res.status === 202 || res.status === 204 ? (null as T) : ((await res.json()) as T);
      return { status: res.status, data, headers: res.headers };
    },

    async graphql<T>(query: string, variables: Record<string, unknown>) {
      const res = await fetchImpl(`${API}/graphql`, {
        method: 'POST',
        headers: { ...(await headers('application/json')), 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) return fail(res);
      const body = (await res.json()) as { data?: T; errors?: { type?: string; message: string }[] };
      if (body.errors?.length) {
        const first = body.errors[0]!;
        const kind: GitHubErrorKind = first.type === 'NOT_FOUND' ? 'not_found' : first.type === 'RATE_LIMITED' ? 'rate_limit' : 'other';
        throw new GitHubError(first.message, 200, kind);
      }
      if (!body.data) throw new GitHubError('GitHub returned no data', 200, 'other');
      return body.data;
    },

    async download(path: string, signal: AbortSignal) {
      const res = await fetchImpl(API + path, { headers: await headers(), signal, redirect: 'follow' });
      if (!res.ok) return fail(res);
      return res;
    },

    async image(url: string) {
      const res = await fetchImpl(url, { headers: { 'user-agent': 'readme-cards' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) return fail(res);
      const type = res.headers.get('content-type')?.split(';')[0]?.trim() ?? 'image/png';
      return { type, bytes: new Uint8Array(await res.arrayBuffer()) };
    },
  };
}
