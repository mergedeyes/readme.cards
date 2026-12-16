# Commands

Run these from the project folder.

## npm scripts

| Command | What it does |
| --- | --- |
| `npm start` | Starts the server. Reads `.env` if there is one. Needs `npm run build` first, or the pages answer *503* with a hint. |
| `npm run build` | Builds the editor into `dist/client`, then renders the landing page into `dist/client/landing.html` for crawlers (see [HTTP API](http-api.md#search-engines-and-link-previews)). |
| `npm run dev` | Starts the server (restarting it when a server file changes) and the editor's development server on port 5173, which reloads the page on changes. Open <http://localhost:5173>. Both read `.env`. |
| `npm test` | Runs all tests in `test/` with Node's built-in test runner. The tests use a fake GitHub and need no network. |
| `npm run typecheck` | Checks all TypeScript files with the type checker, without writing any files. |
| `npm run check` | Runs `typecheck`, `test` and `build` one after another, and stops at the first failure. Run it before you commit. |

## Helper scripts

### `scripts/dev-session.ts`

Signs you in on a local copy without a GitHub OAuth App, for development. It stores a GitHub
token like a real sign-in would and prints a session cookie to paste into the browser.

```sh
GITHUB_TOKEN=<token> node --env-file-if-exists=.env scripts/dev-session.ts
```

| Variable | Required | Description |
| --- | --- | --- |
| `GITHUB_TOKEN` | yes | A GitHub token. Use a classic token without scopes, or a fine-grained token with public read-only access, to see what the real sign-in sees. |
| `SECRET_KEY` | yes | The same key the server uses, usually from `.env`. |
| `DATABASE_PATH` | no | The database to write to. Defaults to `./data/githubstats.db`, like the server. |

The session lasts 7 days. The [local development guide](../guides/local-development.md) shows
the whole flow.

### `scripts/smoke-container.sh`

Starts a Docker image the way Magic Containers would and checks that it works. CI runs it on
every pull request and before every release.

```sh
docker build -t readme-cards:test .
scripts/smoke-container.sh readme-cards:test
```

It checks that the container refuses to start without its required settings, then starts it
with test settings and a volume. Then it checks:

- the health check and the editor answer;
- a sample card is served, and the sign-in redirects to GitHub;
- an unknown card answers `404`;
- it runs as the `node` user, keeps its database in `/data`, and Docker reports it healthy.

It uses port 3199; set `SMOKE_PORT` to use another one. It needs Docker and `curl`, and takes
about 30 seconds.

### `scripts/dev.ts`

What `npm run dev` runs. It starts `node --watch src/server/main.ts` and Vite side by side, and
stops both when one of them stops or you press Ctrl+C.
