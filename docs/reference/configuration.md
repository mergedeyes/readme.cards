# Configuration

The server is configured with environment variables. `npm start` and `npm run dev` read them
from a `.env` file in the project folder if there is one; variables set in the environment win
over the file. `.env.example` is a starting point.

When a value is missing or wrong, the server stops at start with a message that names the
variable.

## Required

| Variable | Description | Example |
| --- | --- | --- |
| `BASE_URL` | The public address of the site, with `http://` or `https://` and without a trailing slash. GitHub sends people back to `BASE_URL/auth/callback` after sign-in, card links and the addresses in the sitemap, canonical links and link previews start with it, and requests that change data must come from it. With `https://`, cookies are only sent over HTTPS. | `https://stats.example.com` |
| `GITHUB_CLIENT_ID` | The Client ID of your GitHub OAuth App. | |
| `GITHUB_CLIENT_SECRET` | A client secret of your GitHub OAuth App. | |
| `SECRET_KEY` | At least 32 characters. Encrypts the stored GitHub tokens. If you change it, the stored tokens can't be read any more, and everyone is asked to sign in again. Until they do, cards keep showing their last data, or keep updating if [backup access](#backup-access) is set up. | Output of `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

## Optional

| Variable | Default | Allowed | Description |
| --- | --- | --- | --- |
| `PORT` | `3000` | 1–65535 | The port the server listens on. In development, the editor's server forwards to this port. |
| `HOST` | `127.0.0.1` | an address | The address the server listens on. `127.0.0.1` only accepts connections from the same machine; use `0.0.0.0` to accept them from everywhere. |
| `DATABASE_PATH` | `./data/githubstats.db` | a file path | The SQLite database file. Its folder is created if needed. |
| `CLIENT_DIR` | `dist/client` in the project folder | a folder path | Where the built editor is. Only needed if you move the build output. |
| `CARD_CACHE_SECONDS` | `1800` | 0–86400 | How long browsers and GitHub's image proxy may keep a card image. Cards with a widget that is still loading use at most 60 seconds. |
| `DATA_TTL_MINUTES` | `60` | 1–10080 | How long data fetched from GitHub counts as fresh. Older data is fetched again before a card shows it; it is only shown when GitHub fails or takes more than a few seconds. Commits per week and code frequency stay fresh three times as long; GitHub Actions at most 15 minutes; star history at least 12 hours. |
| `BUNNY_API_KEY` | (empty) | a bunny.net API key | Clears a card from the bunny.net CDN when it is saved or deleted, when repo settings change (all your cards) and when an account is deleted. A scoped key needs the permission `PullZone.Purge`. Without a key, the CDN's copy expires after `CARD_CACHE_SECONDS`. GitHub's image proxy keeps its own copy for that long either way. |
| `LOC_MAX_REPO_MB` | `300` | 1–10000 | The largest repository, in megabytes, whose lines of code are counted. Larger repositories show a message instead. |

## Backup access

A GitHub App that belongs to the site. When GitHub refuses someone's token, the site reads their
public data with the app instead, so their cards keep updating without a new sign-in. Set both
variables or neither; [Keep cards updating with a GitHub App](../guides/github-app.md) shows how
to create the app.

| Variable | Default | Description | Example |
| --- | --- | --- | --- |
| `GITHUB_APP_ID` | (empty) | The App ID of the site's GitHub App, shown on the app's settings page. | `123456` |
| `GITHUB_APP_PRIVATE_KEY` | (empty) | A private key of that app: the `.pem` file GitHub gives you, either as it is, with its line breaks written as `\n`, or encoded as base64 on one line. The server checks it at start. | Output of `base64 -w0 your-app.private-key.pem` |

## Legal pages

The site has an imprint (`/imprint`), a privacy policy (`/privacy`) and terms of service
(`/terms`), linked at the bottom of every page except the editor. The texts describe what the
app does; these variables fill in who runs the site. They are optional, but a public site in
Germany needs at least the name, address and email. Without a name, the pages say that the
details have not been filled in yet.

| Variable | Default | Description | Example |
| --- | --- | --- | --- |
| `OPERATOR_NAME` | (empty) | Your full name, or the name of your company. | `Erika Mustermann` |
| `OPERATOR_ADDRESS` | (empty) | A postal address where you can be reached, on one line. | `Musterstraße 1, 12345 Berlin, Germany` |
| `OPERATOR_EMAIL` | (empty) | An email address for questions and data protection requests. | `hello@example.com` |
| `OPERATOR_HOSTING` | (empty) | Name and address of the hosting provider, for the privacy policy. Left empty, the policy mentions a hosting provider without naming it. | `Example Hosting GmbH, Beispielweg 2, 54321 Hamburg, Germany` |

The texts are a starting point, not legal advice. Check them against your setup, for example
that you have a data processing agreement with your hosting provider, as the privacy policy
says.

## Fixed values

These are set in the code, not by configuration.

| What | Value |
| --- | --- |
| Session length after sign-in | 30 days |
| How often the numbers on the stats page (`/stats`, `/stats.svg`) are worked out | every 5 minutes at most |
| Cards per account | 200 |
| Widgets per card | 16 |
| How long a card link waits for GitHub data before it shows *Still loading* | 8 seconds |
| How long the editor preview waits for GitHub data | 25 seconds |
| Largest request body to the API | 512 KB |
| Line counts running at the same time | 2 |
| How long a line count stays fresh | 30 days, or until the next commit or settings change |
| Files skipped in the line count | larger than 1 MB, or binary |
| How long cached data is kept as a fallback | 30 days (60 days for line counts) |
