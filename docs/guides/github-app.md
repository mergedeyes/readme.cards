# Keep cards updating with a GitHub App

Cards are read from GitHub with the token each person gets when they sign in. Sometimes GitHub
stops accepting such a token, for example when someone removes README.cards in their GitHub
settings. Without a backup, that person's cards then show their last saved data until they sign
in again.

This guide sets up a backup: a GitHub App that belongs to the site. A GitHub App is a kind of
GitHub integration that gets its own short-lived tokens from a private key, without anyone
signing in. When GitHub refuses a person's token, the site reads the same public data with the
app's token instead, so the cards keep updating. The person still sees a note that they can
sign in again.

The app gets no permissions, so its tokens can only read what anyone can see on GitHub.

## Steps

1. **Create the app.** On GitHub, open **Settings → Developer settings → GitHub Apps → New
   GitHub App**.
2. **Fill in the form:**
   - **GitHub App name:** any free name, such as `<your site> cards backup`.
   - **Homepage URL:** your `BASE_URL`, such as `https://stats.example.com`.
   - **Callback URL:** leave it empty. Nobody signs in with this app.
   - **Webhook:** turn off **Active**. The site needs no events from GitHub.
   - **Permissions:** leave every permission at **No access**.
   - **Where can this GitHub App be installed?:** **Only on this account**.

   Click **Create GitHub App**.
3. **Note the App ID.** It is shown near the top of the app's page, under **About**.
4. **Create a private key.** Further down the same page, under **Private keys**, click
   **Generate a private key**. Your browser downloads a `.pem` file. Keep it safe: anyone with
   it can get tokens for the app.
5. **Install the app on your account.** Click **Install App** in the menu on the left, then
   **Install** next to your account. If GitHub asks which repositories the app may access,
   choose **Only select repositories** and pick one public repository. Don't give it private
   repositories: the app reads nothing from them, and it should never be able to.
6. **Give the site the ID and the key.** Set `GITHUB_APP_ID` to the App ID from step 3. Set
   `GITHUB_APP_PRIVATE_KEY` to the key from step 4. Hosting dashboards usually keep a value on
   one line, so encode the key as one line of base64:

   ```sh
   base64 -w0 your-app.private-key.pem   # Linux
   base64 -i your-app.private-key.pem    # macOS
   ```

   In a `.env` file the base64 value works too:

   ```ini
   GITHUB_APP_ID=123456
   GITHUB_APP_PRIVATE_KEY=LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQ...
   ```

7. **Restart the server** and look at its log. It shows `GitHub App backup access is ready.`
   when the app works. If it shows `GitHub App backup access does not work:`, the rest of the
   line says why, for example that the app is not installed yet.

As soon as both settings are set, the privacy page tells visitors that the site keeps refreshing
cards this way, so check the log line before you rely on it.

## What changes for the people who use the site

- When GitHub refuses someone's token, their cards keep updating. The card list says that
  GitHub no longer accepts their sign-in and that the site's own access is used instead.
  Signing in again is optional.
- The cards keep updating until the person deletes their cards or account, even if they removed
  README.cards in their GitHub settings. The privacy page says so.
- The app's tokens have their own GitHub rate limit, shared by everyone whose token was refused.

## Take the backup away

Remove `GITHUB_APP_ID` and `GITHUB_APP_PRIVATE_KEY` and restart the server. To also stop the app
on GitHub, delete it under **Settings → Developer settings → GitHub Apps → your app →
Advanced**.

See [Configuration](../reference/configuration.md#backup-access) for both settings.
