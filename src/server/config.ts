import { createPrivateKey } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export interface Config {
  baseUrl: string;
  githubClientId: string;
  githubClientSecret: string;
  secretKey: string;
  port: number;
  host: string;
  databasePath: string;
  clientDir: string;
  cardCacheSeconds: number;
  dataTtlMinutes: number;
  locMaxRepoMb: number;
  secureCookies: boolean;
  // A bunny.net API key for clearing saved cards from the CDN. Empty: no clearing.
  bunnyApiKey: string;
  // The site's own GitHub App, used when GitHub refuses an owner's token. The
  // private key is in PEM form. null: no backup, cards then wait for a new sign-in.
  githubApp: { id: string; privateKey: string } | null;
  // Who runs the site, for the imprint and privacy pages. Empty when not set.
  operator: { name: string; address: string; email: string; hosting: string };
}

export class ConfigError extends Error {}

function required(env: NodeJS.ProcessEnv, key: string, hint: string): string {
  const value = env[key]?.trim();
  if (!value) throw new ConfigError(`${key} is not set. ${hint}`);
  return value;
}

function integer(env: NodeJS.ProcessEnv, key: string, fallback: number, min: number, max: number): number {
  const raw = env[key]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new ConfigError(`${key} must be a whole number from ${min} to ${max}, got "${raw}".`);
  }
  return value;
}

// Hosting panels often keep a value on one line, so the key may also come with
// its line breaks written as \n, or encoded as base64 as a whole.
function githubApp(env: NodeJS.ProcessEnv): Config['githubApp'] {
  const id = env.GITHUB_APP_ID?.trim() ?? '';
  const raw = env.GITHUB_APP_PRIVATE_KEY?.trim() ?? '';
  if (!id && !raw) return null;
  if (!id || !raw) throw new ConfigError('Set GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY together, or neither. See docs/guides/github-app.md.');
  const privateKey = raw.includes('-----BEGIN') ? raw.replace(/\\n/g, '\n') : Buffer.from(raw, 'base64').toString('utf8');
  let type: string | undefined;
  try {
    type = createPrivateKey(privateKey).asymmetricKeyType;
  } catch {
    type = undefined;
  }
  if (type !== 'rsa') throw new ConfigError('GITHUB_APP_PRIVATE_KEY is not the private key of a GitHub App. Use the .pem file GitHub gave you, or its base64 encoding.');
  return { id, privateKey };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const baseUrl = required(env, 'BASE_URL', 'Set it to the public address of the site, e.g. http://localhost:3000.').replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new ConfigError(`BASE_URL must be a full URL such as https://stats.example.com, got "${baseUrl}".`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new ConfigError('BASE_URL must start with http:// or https://.');

  const secretKey = required(env, 'SECRET_KEY', 'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
  if (secretKey.length < 32) throw new ConfigError('SECRET_KEY must be at least 32 characters long.');

  return {
    baseUrl,
    githubClientId: required(env, 'GITHUB_CLIENT_ID', 'Create a GitHub OAuth App; see docs/installation.md.'),
    githubClientSecret: required(env, 'GITHUB_CLIENT_SECRET', 'Create a GitHub OAuth App; see docs/installation.md.'),
    secretKey,
    port: integer(env, 'PORT', 3000, 1, 65535),
    host: env.HOST?.trim() || '127.0.0.1',
    databasePath: env.DATABASE_PATH?.trim() || './data/githubstats.db',
    clientDir: env.CLIENT_DIR?.trim() || fileURLToPath(new URL('../../dist/client', import.meta.url)),
    cardCacheSeconds: integer(env, 'CARD_CACHE_SECONDS', 1800, 0, 86400),
    dataTtlMinutes: integer(env, 'DATA_TTL_MINUTES', 60, 1, 10080),
    locMaxRepoMb: integer(env, 'LOC_MAX_REPO_MB', 300, 1, 10000),
    secureCookies: parsed.protocol === 'https:',
    bunnyApiKey: env.BUNNY_API_KEY?.trim() ?? '',
    githubApp: githubApp(env),
    operator: {
      name: env.OPERATOR_NAME?.trim() ?? '',
      address: env.OPERATOR_ADDRESS?.trim() ?? '',
      email: env.OPERATOR_EMAIL?.trim() ?? '',
      hosting: env.OPERATOR_HOSTING?.trim() ?? '',
    },
  };
}
