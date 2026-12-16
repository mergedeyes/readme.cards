# Installation

This page sets up your own copy of README.cards. You need:

- **Node.js 24 or newer.** The server uses Node's built-in SQLite module and runs its
  TypeScript files directly, so there is no compile step for the server.
- **A GitHub account** to create an OAuth App. An OAuth App is how a website asks GitHub to
  sign people in.
- **A public address** if other people (or GitHub's README image proxy) should reach your
  cards. For trying it out, `http://localhost:3000` is enough.

## 1. Get the code and install packages

```sh
git clone <your copy of this repository> readme-cards
cd readme-cards
npm ci
```

## 2. Create a GitHub OAuth App

1. On GitHub, open **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Fill in the form:

   | Field | Value |
   | --- | --- |
   | Application name | Anything, for example `My stats cards`. People see it when they sign in. |
   | Homepage URL | Your public address, for example `https://stats.example.com`. |
   | Authorization callback URL | Your public address followed by `/auth/callback`, for example `https://stats.example.com/auth/callback`. |

3. Click **Register application**.
4. Copy the **Client ID**.
5. Click **Generate a new client secret** and copy the secret. GitHub shows it only once.

The app never asks for any scopes, so you don't set any permissions here.

## 3. Configure the server

1. Copy the example configuration:

   ```sh
   cp .env.example .env
   ```

2. Generate a secret key. It encrypts the GitHub tokens in the database.

   ```sh
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. Open `.env` and fill in the four required values:

   ```ini
   BASE_URL=https://stats.example.com
   GITHUB_CLIENT_ID=<Client ID from step 2>
   GITHUB_CLIENT_SECRET=<client secret from step 2>
   SECRET_KEY=<the key you just generated>
   ```

   `BASE_URL` must match the address in the OAuth App, without a trailing slash.

All other settings have defaults. [Configuration](reference/configuration.md) lists every one.

> Keep `SECRET_KEY` safe and don't change it later. With a new key, the stored tokens can't be
> read any more, and everyone is asked to sign in again. Until they do, cards keep showing their
> last data, or keep updating with [backup access](guides/github-app.md) set up.

## 4. Build and start

```sh
npm run build
npm start
```

`npm run build` builds the editor into `dist/client`, with the landing page already rendered as
HTML. `npm start` reads `.env` and starts the
server on `127.0.0.1:3000`. Open your `BASE_URL` and click **Sign in with GitHub**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/landing-dark.png" />
  <img src="images/landing-light.png" alt="The start page with a Sign in with GitHub button and a sample card" />
</picture>

*The start page before you sign in. The card on the right uses made-up sample data.*

The database is created at `./data/githubstats.db` on the first start.

### If signing in does not work

The start page then says *Signing in with GitHub did not work*, and the server's output has a
line starting with `Sign-in failed:` that says why. The most common causes:

| Log says | Fix |
| --- | --- |
| `the browser sent no sign-in cookie` | Open the site at exactly the `BASE_URL` address. `http://127.0.0.1:3000` and `http://localhost:3000` count as different sites. |
| `GitHub answered "redirect_uri_mismatch"` | Set the OAuth App's **Authorization callback URL** to `BASE_URL` followed by `/auth/callback`. |
| `GitHub answered "access_denied"` | Sign-in was cancelled on GitHub. Try again and click **Authorize**. |
| `The client_id and/or client_secret passed are incorrect`, or `Not Found` | `GITHUB_CLIENT_SECRET` (first message) or `GITHUB_CLIENT_ID` (second) in `.env` is wrong. Generate a new client secret if needed. |

## Run it behind a reverse proxy

The server listens on `127.0.0.1` by default, so it is only reachable from the same machine.
Put a reverse proxy in front of it that handles HTTPS. With [Caddy](https://caddyserver.com/):

```caddyfile
stats.example.com {
	reverse_proxy 127.0.0.1:3000
}
```

With nginx:

```nginx
server {
    listen 443 ssl;
    server_name stats.example.com;
    # ssl_certificate and ssl_certificate_key go here.

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
    }
}
```

When `BASE_URL` starts with `https://`, the session cookie is only sent over HTTPS.

## Run it with Docker

The repository has a `Dockerfile`. It builds the editor and runs the server as an unprivileged
user, with the database in the `/data` volume.

1. Build the image:

   ```sh
   docker build -t readme-cards .
   ```

2. Start a container with your `.env` file and a volume for the database:

   ```sh
   docker run -d --name readme-cards --env-file .env -p 127.0.0.1:3000:3000 -v readme-cards-data:/data readme-cards
   ```

The image declares every setting from [Configuration](reference/configuration.md) as an
environment variable; the required ones are empty and must be set. Inside the container the
server listens on all interfaces (`HOST=0.0.0.0`), and `DATABASE_PATH` is `/data/githubstats.db`. The `-p 127.0.0.1:3000:3000` part keeps the port
private to the machine, for a reverse proxy in front.

## Updates and backups

- To update, get the new code, then run `npm ci`, `npm run build` and restart the server.
- To back up, copy the database file while the server is stopped, or use
  `sqlite3 data/githubstats.db ".backup backup.db"` while it runs. The file holds the
  encrypted tokens, so keep backups as safe as `.env`.
- `GET /healthz` answers `ok` while the server is running, for uptime checks.

## Next steps

- [Make your first cards](guides/first-cards.md).
- [Develop locally](guides/local-development.md) without an OAuth App.
- [Deploy to bunny.net](guides/deploy-bunny.md) with a release workflow.
