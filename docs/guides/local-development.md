# Develop locally

This guide runs README.cards on your own machine for working on the code. The editor reloads as
you change it, and the server restarts on its own.

## Steps

1. Install the packages:

   ```sh
   npm ci
   ```

2. Create `.env` from the example:

   ```sh
   cp .env.example .env
   ```

3. In `.env`, set `BASE_URL` to the address of the development server, and add a secret key:

   ```ini
   BASE_URL=http://localhost:5173
   SECRET_KEY=<output of: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
   ```

   For `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, either use an OAuth App whose callback
   URL is `http://localhost:5173/auth/callback`, or put in any placeholder such as `x` and sign
   in with a token in step 6.

4. Start the development servers:

   ```sh
   npm run dev
   ```

   This starts the API server on port 3000 (`PORT`) and the editor's development server on
   port 5173. The editor's server passes `/api`, `/auth`, `/c/` and `/healthz` on to the API
   server.

5. Open <http://localhost:5173>.
6. Sign in. With a real OAuth App, click **Sign in with GitHub**. Without one:
   1. Create a GitHub token: either a classic token with no scopes ticked, or a fine-grained
      token with *Public repositories (read-only)* access. Both see exactly what the real
      sign-in sees.
   2. Run the helper script, which stores the token like a sign-in would:

      ```sh
      GITHUB_TOKEN=<your token> node --env-file-if-exists=.env scripts/dev-session.ts
      ```

   3. It prints a line like `document.cookie = "gs_session=…; path=/"`. Run that line in the
      browser console on <http://localhost:5173>, then reload the page.

   The session lasts 7 days.

## Check your changes

Run all checks before you commit:

```sh
npm run check
```

This runs the type checker, the tests and the production build. [Commands](../reference/commands.md)
lists each script on its own.

The tests use a fake GitHub, so they need no token or network. To see a widget with made-up
data and no sign-in, open `/api/samples/<widget type>.svg`, for example
<http://localhost:5173/api/samples/repo-actions.svg>.

## Where things are

| Folder | What it holds |
| --- | --- |
| `src/server` | The Node server: routes, database, cache, GitHub client, SVG rendering. |
| `src/server/render` | Draws cards and widgets as SVG. |
| `src/server/github` | Talks to GitHub, counts lines of code, and the sample account. |
| `src/client` | The editor, a Preact single-page app built with Vite. |
| `src/shared` | Code both sides use: the widget catalogue, card options, themes and validation. |
| `test` | Tests for Node's built-in test runner. |
| `scripts` | The development runner and the sign-in helper. |

Widget and card options are declared once, in `src/shared`. The editor builds its forms from
them, and the server checks incoming cards against them.
