import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { createCache } from './cache.ts';
import { createBunnyPurger } from './cdn.ts';
import { ConfigError, loadConfig } from './config.ts';
import { createTokenCipher } from './crypto.ts';
import { createDataLoader } from './data.ts';
import { openDb } from './db.ts';
import { createGitHubApi } from './github/api.ts';
import { createSampleApi } from './github/sample.ts';
import { createOAuthClient } from './oauth.ts';

let config;
try {
  config = loadConfig();
} catch (err) {
  if (err instanceof ConfigError) {
    console.error(`Configuration error: ${err.message}\nSee .env.example and docs/reference/configuration.md.`);
    process.exit(1);
  }
  throw err;
}

const db = openDb(config.databasePath);
const options = { dataTtlMinutes: config.dataTtlMinutes, locMaxRepoMb: config.locMaxRepoMb };
const loader = createDataLoader(createCache(db), options);
// Sample previews get their own in-memory cache, so made-up data can never be
// mistaken for a real account's.
const sampleLoader = createDataLoader(createCache(openDb(':memory:')), options);

const app = createApp({
  config,
  db,
  cipher: createTokenCipher(config.secretKey),
  oauth: createOAuthClient(config),
  apiFor: (token) => createGitHubApi(token),
  loader,
  sampleLoader,
  sampleApi: createSampleApi(),
  cdn: createBunnyPurger({ apiKey: config.bunnyApiKey, baseUrl: config.baseUrl }),
});

db.prune();
const pruneTimer = setInterval(() => db.prune(), 60 * 60 * 1000);
pruneTimer.unref();

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  // Only BASE_URL is printed as a link: opened under any other address, the
  // sign-in cookie and the same-site check don't match, and signing in fails.
  console.log(`GitHub stats cards running at ${config.baseUrl} (listening on ${info.address}, port ${info.port})`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
  // Do not hang forever on open keep-alive connections.
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
