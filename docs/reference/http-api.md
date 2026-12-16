# HTTP API

The server answers the routes below. The editor uses the same API, so anything the editor can
do, a script can do too.

## Rules for all routes

- **Signing in.** Routes marked *signed in* need the session cookie `gs_session`, which the
  server sets after you sign in with GitHub. Without it, they answer `401`.
- **Same site only.** `POST`, `PUT` and `DELETE` requests must send an `Origin` header that
  matches `BASE_URL`. Browsers do this on their own; for scripts, add
  `Origin: <BASE_URL>`. Other requests are refused with `403`.
- **JSON.** Request bodies are JSON with `Content-Type: application/json`, at most 512 KB.
- **Errors** come as JSON: `{ "error": "<message>" }`. When a card or settings are not valid,
  `details` lists every problem, such as `"width: must be between 300 and 1400"`.
- **Times** are milliseconds since 1 January 1970 (UTC).
- **Caching.** Answers under `/api` and `/auth` carry `Cache-Control: no-store`, so neither
  browsers nor a CDN in front of the site keep them. Only card links and sample previews may be
  cached.

## Overview

| Method and path | Signed in | What it does |
| --- | --- | --- |
| `GET /healthz` | no | Answers `ok`. |
| `GET /c/<card id>.svg` | no | A card as an SVG image. See [Card links](cards.md#card-links). |
| `GET /api/samples/<name>.svg` | no | A preview with made-up sample data. |
| `GET /auth/login` | no | Starts the sign-in with GitHub. |
| `GET /auth/callback` | no | Where GitHub sends you back after sign-in. |
| `POST /auth/logout` | no | Signs out. |
| `GET /api/me` | no | The signed-in account, or `null`. |
| `GET /api/legal` | no | Who runs the site, for the legal pages. |
| `GET /api/stats` | no | Site-wide totals for the stats page. |
| `GET /stats.svg` | no | The site's totals as a card. |
| `GET /robots.txt` | no | Rules for search engines. See [Search engines and link previews](#search-engines-and-link-previews). |
| `GET /sitemap.xml` | no | The pages search engines may list. |
| `GET /og.png` | no | The picture shown when someone shares a link to the site. |
| `DELETE /api/me` | yes | Deletes the account. |
| `GET /api/repos` | yes | Your repositories with their settings. |
| `PUT /api/repos/<owner>/<name>/settings` | yes | Saves the settings of one repository. |
| `GET /api/cards` | yes | All your cards. |
| `POST /api/cards` | yes | Creates one or more cards. |
| `GET /api/cards/<card id>` | yes | One card. |
| `PUT /api/cards/<card id>` | yes | Replaces a card. |
| `DELETE /api/cards/<card id>` | yes | Deletes a card. |
| `POST /api/preview` | yes | Draws a card that isn't saved, as SVG. |

## Public routes

### `GET /api/samples/<name>.svg`

Draws a card from the built-in sample account, so the landing page and the widget picker can
show previews without signing in.

| Part | Values |
| --- | --- |
| `<name>` | `showcase` for the big sample card, or a widget type from [Widgets](widgets.md). |
| `?theme=` | Optional. A theme name from [Cards](cards.md#themes). |

Answers `404` for an unknown name.

### `GET /auth/login` and `GET /auth/callback`

`/auth/login` redirects to GitHub. After you allow the app, GitHub redirects to
`/auth/callback`, which signs you in and redirects to `/cards`. If something goes wrong, it
redirects to `/?error=signin`, and the start page says that signing in did not work.

A session lasts 30 days.

### `POST /auth/logout`

Ends the session and deletes the cookie. Answers `204`. Your cards keep working.

### `GET /api/legal`

The operator details from the `OPERATOR_*` settings (see
[Configuration](configuration.md#legal-pages)). A field that is not set is an empty string.
`backupAccess` is `true` if the site has its own GitHub App (see
[Configuration](configuration.md#backup-access)); the privacy policy then says that cards keep
updating with it.

```json
{
  "name": "Erika Mustermann",
  "address": "Musterstraße 1, 12345 Berlin, Germany",
  "email": "hello@example.com",
  "hosting": "",
  "backupAccess": false
}
```

### `GET /api/stats`

Site-wide totals for the public stats page (`/stats`). Only counts, never anything about a single
account; deleted accounts and cards are not counted. The numbers are worked out at most every 5
minutes. Days are UTC dates.

```json
{
  "generatedAt": 1765497600000,
  "totals": { "users": 12, "cards": 40, "widgets": 97 },
  "daily": [{ "day": "2026-11-13", "users": 0, "cards": 1 }],
  "widgets": [{ "id": "profile-stats", "count": 18 }],
  "themes": [{ "id": "github-dark", "count": 22 }],
  "fonts": [{ "id": "sans", "count": 31 }],
  "activity": { "active7": 5, "active30": 9, "sessions": 7, "cardsEdited7": 11 }
}
```

| Field | Description |
| --- | --- |
| `totals` | Accounts, cards, and widgets on all cards. |
| `daily` | The last 30 days, oldest first: new accounts and new cards per day. |
| `widgets` | How often each widget type is used, most used first. |
| `themes`, `fonts` | How many cards use each theme and font, most used first. |
| `activity.active7`, `activity.active30` | Accounts that signed in or changed a card in the last 7 or 30 days. |
| `activity.sessions` | Sign-ins that have not been ended or expired. |
| `activity.cardsEdited7` | Cards changed in the last 7 days. |

### `GET /stats.svg`

The totals as a card: accounts, cards, widgets, accounts active in the last 30 days, and new cards
per day over the last 30 days. `?theme=` works as for [card links](cards.md#card-links). Cached
for 30 minutes.

### Search engines and link previews

The app draws its pages with JavaScript. Google runs it, but many other crawlers and every link
preview (the box Discord, Slack, Mastodon or X show for a shared link) don't. So the server writes
what they need into the HTML of each page: the title, a description, and
[Open Graph](https://ogp.me/) tags with the picture from `GET /og.png`. All addresses in them
start with `BASE_URL`.

The landing page itself is in the HTML too: `npm run build` renders it into
`dist/client/landing.html`, and the server sends that file for `/`. Crawlers can read its text,
and visitors see the page before the app has loaded. The other pages are still drawn in the
browser, and so is `/` on the development server (port 5173).

| Page | Search engines may list it | Why |
| --- | --- | --- |
| `/` and `/stats` | Yes, with a canonical link to the address without a query | The public pages. |
| `/imprint`, `/privacy`, `/terms` | No (`noindex`) | They bring no visitors from search, and the imprint holds the operator's name and address. |
| `/cards`, `/repos`, `/account` and every page under `/cards/` | No (`noindex`) | They belong to the signed-in app. Signed-out visitors, and so every crawler, only see the landing page there. |

The home page also carries [structured data](https://schema.org/WebSite) with the site's name
and what it is. Google uses the name for the site name it shows in results.

`GET /robots.txt` keeps crawlers out of `/api/` (except the sample previews the landing page
shows) and `/auth/`, and names the sitemap. `GET /sitemap.xml` lists `/` and `/stats`. Both are
cached for an hour.

`GET /og.png` is the file `src/client/public/og.png`, a 1200 × 630 screenshot of the top of the
landing page. To show your own picture, replace that file before you build. It is cached for a
day.

### `GET /api/me`

Answers `null` when nobody is signed in, or:

```json
{
  "id": 583231,
  "login": "octocat",
  "name": "The Octocat",
  "avatarUrl": "https://avatars.githubusercontent.com/u/583231?v=4",
  "tokenValid": true,
  "backupAccess": false,
  "baseUrl": "https://stats.example.com"
}
```

| Field | Description |
| --- | --- |
| `id`, `login`, `name`, `avatarUrl` | Your GitHub account. `name` is `null` if you have not set one. |
| `tokenValid` | `false` once GitHub no longer accepts the stored token. Until you sign in again, cards then show their last data, or keep updating if `backupAccess` is `true`. |
| `backupAccess` | `true` if the site has its own GitHub App to read public data with when GitHub refuses a token (see [Configuration](configuration.md#backup-access)). |
| `baseUrl` | The site's `BASE_URL`, for building card links. |

## Account

### `DELETE /api/me`

Deletes your cards, repository settings, sessions and stored token, and the profile data
cached for your account. It also asks GitHub to revoke the app's access. Answers `204`. If GitHub
can't be reached, the account is deleted anyway; you can then remove the app under **GitHub →
Settings → Applications**.

## Repositories

### `GET /api/repos`

Lists your public repositories: those you own, those of your organisations and those you
collaborate on.

```json
[
  {
    "fullName": "octocat/hello-world",
    "description": "My first repository on GitHub!",
    "isFork": false,
    "isArchived": false,
    "stars": 2950,
    "pushedAt": "2026-11-30T18:12:40Z",
    "primaryLanguage": { "name": "Rust", "color": "#dea584" },
    "languages": ["Rust", "Shell"],
    "owned": true,
    "settings": { "displayName": "", "hideFromProfile": false, "hiddenLanguages": [], "locIgnore": [], "locIncludeData": false }
  }
]
```

`owned` is `true` for repositories you own yourself, rather than through an organisation.
`settings` is described in [Repository settings](repo-settings.md). Answers `502` when GitHub
can't be reached.

### `PUT /api/repos/<owner>/<name>/settings`

Saves the settings of one repository. The body holds the
[settings](repo-settings.md#settings); missing ones get their default. Answers with the saved
settings, or `400` with `details`.

```sh
curl -X PUT "$BASE_URL/api/repos/octocat/hello-world/settings" \
  -H "Origin: $BASE_URL" -H "Content-Type: application/json" \
  -b "gs_session=$SESSION" \
  -d '{"displayName": "Hello", "locIgnore": ["docs/**"]}'
```

## Cards

A card is sent and returned as the JSON described in [Cards](cards.md#a-card-as-json).

### `GET /api/cards`

Lists your cards, the most recently changed first:

```json
[
  { "id": "IC5z9A7N3AAx", "config": { "name": "Profile dashboard", "...": "..." }, "createdAt": 1765484400000, "updatedAt": 1765488000000 }
]
```

### `POST /api/cards`

Creates one or more cards at once. The body is `{ "configs": [<card>, …] }`. If any card is not
valid, none is created, and the answer is `400` with the number of the card and `details`.

Answers `201` with the new cards, in the same order:

```json
[{ "id": "IC5z9A7N3AAx", "config": { "...": "..." }, "createdAt": 1765484400000, "updatedAt": 1765484400000 }]
```

Refused with `400` when the account would have more than 200 cards.

```sh
curl -X POST "$BASE_URL/api/cards" \
  -H "Origin: $BASE_URL" -H "Content-Type: application/json" \
  -b "gs_session=$SESSION" \
  -d '{"configs": [{"name": "Streak", "widgets": [{"type": "streak"}]}]}'
```

### `GET /api/cards/<card id>`

Answers with one card, like an entry of `GET /api/cards`, or `404`.

### `PUT /api/cards/<card id>`

Replaces the card. The body is the whole card, not only the changed fields; missing fields get
their default. Answers `{ "id", "config", "updatedAt" }`, `400` with `details`, or `404`.

### `DELETE /api/cards/<card id>`

Deletes the card. Answers `204`, or `404`. The card link answers `404` from then on.

### `POST /api/preview`

Draws a card without saving it, as the editor's preview does. The body is
`{ "config": <card> }`. Answers with the SVG image, or `400` with `details`. It waits up to 25
seconds for data from GitHub; widgets still loading after that show *Still loading*.
