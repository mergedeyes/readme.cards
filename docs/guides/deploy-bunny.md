# Deploy to bunny.net

This guide runs the app on bunny.net Magic Containers, a service that runs Docker images. After
the setup, every GitHub release builds a new image and puts it live on its own.

## How it works

Publishing a release on GitHub starts the `Release` workflow (`.github/workflows/release.yml`):

1. It runs `npm run check`.
2. It builds the Docker image and starts it with `scripts/smoke-container.sh`, which checks that
   the container really works.
3. It pushes the image to GitHub's container registry as
   `ghcr.io/<owner>/readme-cards:<release tag>` and `:latest`.
4. It tells Magic Containers to run the new tag.

If any step fails, nothing is pushed or deployed. The same checks, without pushing, run on every
pull request and every push to `main` (`.github/workflows/ci.yml`).

The image declares every setting as an environment variable, so Magic Containers lists their
names when you add the image, and you only fill in the values.

## Steps

1. **Create a GitHub OAuth App** for the public address, as in
   [Installation](../installation.md#2-create-a-github-oauth-app), with the callback URL
   `https://<your domain>/auth/callback`.
2. **Add the bunny.net API key to GitHub.** In the bunny.net dashboard, copy your API key from
   the account settings. In the GitHub repository, open **Settings → Secrets and variables →
   Actions** and add it as the secret `BUNNYNET_API_KEY`.
3. **Publish a first release** on GitHub (**Releases → Draft a new release**, with a tag such as
   `v0.1.0`). The workflow builds and pushes the image. The deploy step is skipped, because the
   app does not exist on bunny.net yet.
4. **Let bunny.net read the image.** Images of a private repository are private. Create a GitHub
   token (classic) with the `read:packages` scope, and add `ghcr.io` with your GitHub username
   and that token as an image registry in Magic Containers.
5. **Create the Magic Containers app** with the image `ghcr.io/<owner>/readme-cards` and the
   release tag:
   - **Port:** `3000`.
   - **Persistent volume:** mounted at `/data`. The SQLite database lives there.
   - **Instances:** exactly one, in one region. Every instance would get its own database.
   - **Environment variables:** the names are already listed. Fill in `GITHUB_CLIENT_ID`,
     `GITHUB_CLIENT_SECRET` and a new `SECRET_KEY`
     (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`), and check
     `BASE_URL`. For the imprint and privacy policy, fill in `OPERATOR_NAME`,
     `OPERATOR_ADDRESS`, `OPERATOR_EMAIL` and `OPERATOR_HOSTING` (bunny.net's company name and
     address). [Configuration](../reference/configuration.md) explains each one.
6. **Add your domain** to the app's CDN endpoint, and point the domain's DNS at it. bunny.net
   issues the certificate. In the CDN settings, check that:
   - cookies are passed through, not stripped, or signing in fails;
   - the query string is part of the cache key, for `?theme=` card links;
   - the cache follows the server's `Cache-Control` headers.
7. **Connect the workflow to the app.** In GitHub, under **Settings → Secrets and variables →
   Actions → Variables**, add `APP_ID` with the app's id from bunny.net. If the container in the
   app is not named `app`, add `CONTAINER_NAME` with its name too.
8. **Publish the next release.** The workflow now also updates the app. Open your domain and
   sign in.
9. **Optional: clear saved cards from the CDN.** Create a bunny.net API key with the permission
   `PullZone.Purge` and set it as `BUNNY_API_KEY` in the app's environment variables. A saved
   card then shows up on GitHub as soon as GitHub's image proxy fetches it again.
10. **Optional: keep cards updating when GitHub refuses a token.** Create a GitHub App for the
    site as in [Keep cards updating with a GitHub App](github-app.md), and set
    `GITHUB_APP_ID` and `GITHUB_APP_PRIVATE_KEY` (as base64) in the app's environment
    variables.

## Settings used by the workflow

| Name | Kind | Needed | Description |
| --- | --- | --- | --- |
| `BUNNYNET_API_KEY` | secret | for deploys | The bunny.net API key. |
| `APP_ID` | variable | for deploys | The Magic Containers app's id. Without it, releases only publish the image. |
| `CONTAINER_NAME` | variable | no | The container's name in the app. Defaults to `app`. |

## Roll back

Publishing an older release again does not rebuild it. To go back, change the image tag of
the container in the Magic Containers dashboard to an earlier release tag.
