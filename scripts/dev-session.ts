import { createTokenCipher, randomToken, sha256 } from '../src/server/crypto.ts';
import { openDb } from '../src/server/db.ts';
import { createGitHubApi } from '../src/server/github/api.ts';

// Signs you in on a local copy without a GitHub OAuth App, for development.
// It stores the token from GITHUB_TOKEN like a normal sign-in would and prints a
// session cookie to paste into the browser.
//
//   GITHUB_TOKEN=<token> node --env-file-if-exists=.env scripts/dev-session.ts
//
// Use a token without scopes (or a fine-grained token with public access only)
// to see exactly what the real sign-in sees.

const token = process.env.GITHUB_TOKEN?.trim();
const secretKey = process.env.SECRET_KEY?.trim();
if (!token || !secretKey) {
  console.error('Set GITHUB_TOKEN and SECRET_KEY (SECRET_KEY can come from .env).');
  process.exit(1);
}

const db = openDb(process.env.DATABASE_PATH?.trim() || './data/githubstats.db');
const viewer = await createGitHubApi(token).viewer();
db.upsertUser({ id: viewer.id, login: viewer.login, name: viewer.name, avatarUrl: viewer.avatarUrl, token: createTokenCipher(secretKey).encrypt(token) });
const session = randomToken();
db.createSession(sha256(session), viewer.id, 7 * 24 * 60 * 60 * 1000);
db.close();

console.log(`Signed in as ${viewer.login} for 7 days. In the browser console of the site, run:\n`);
console.log(`  document.cookie = "gs_session=${session}; path=/"\n`);
console.log('then reload the page.');
