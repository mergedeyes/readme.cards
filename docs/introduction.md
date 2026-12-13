# Introduction

README.cards is a website you host yourself. People sign in with their GitHub account, build
stats cards from their own public data, and put the cards in a README or on any web page. Each
card is an SVG image behind a fixed link, and the server redraws it with fresh data.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/cards-dark.png" />
  <img src="images/cards-light.png" alt="The cards page with six cards in different themes" />
</picture>

*The cards page: every card you made, each with its live link.*

## The words the app uses

| Word | Meaning |
| --- | --- |
| Card | One image. It has a theme, a width, a number of columns, an optional title and up to 16 widgets. |
| Widget | One block of stats on a card, such as *Top languages* or *Lines of code*. Each widget has its own options. |
| Profile widget | A widget about your whole account: your profile, streaks, languages across all repos and so on. |
| Repo widget | A widget about one repository. You pick the repository for each widget, so one card can show several repos. |
| Columns and span | A card lays its widgets out in 1 to 4 columns. A widget's *span* says how many columns it takes. |
| Repository settings | Settings that belong to a repository rather than a card, such as a display name or folders to leave out of the line count. Every card that shows the repo follows them. |
| Live link | The address of a card's image, `BASE_URL/c/<card id>.svg`. It always shows the saved card with current data. |
| Theme | A named set of colours. You can change single colours on top of a theme. |

## Where the data comes from

When you sign in, GitHub gives the app a token that has **no scopes**. A scope is a permission
an app asks for, such as reading private code. Without scopes, the token can only read what
anyone can see on GitHub. The app uses this token for all requests about your account.

If GitHub stops accepting the token, the site asks you to sign in again. A site that has its own
GitHub App (see [Keep cards updating with a GitHub App](guides/github-app.md)) reads the same
public data with that app until you do, so your cards keep updating. Without one, your cards
show their last data until you sign in again.

- Profile details, contribution counts and repository facts come from the GitHub API.
- **Lines of code** are counted by downloading the source of the default branch as an archive
  and counting lines per language. Dependency folders, build output, lock files, minified
  files, binary files and files over 1 MB are skipped. Languages are recognised the way GitHub's
  own language detection (Linguist) does it.
- **Contributors, commits per week and code frequency** come from GitHub's repository
  statistics. GitHub computes some of these only when they are first asked for, so a new card
  can show *Still loading* for a minute.
- **GitHub Actions** shows active workflows, the result of the latest run, the success rate
  and average run time over recent runs, and the runner labels from the jobs of the latest
  finished run.

The list of repositories contains public repositories you own, repositories of organisations
you belong to, and repositories you collaborate on.

## How fresh the cards are

The server keeps what it fetched from GitHub in its database and reuses it for a while, so a
busy README does not use up your GitHub rate limit.

- Most data is refreshed after 60 minutes (`DATA_TTL_MINUTES`). When the data is older, the
  next request for the card fetches new numbers first. If GitHub fails or takes more than a few
  seconds, that request shows the old numbers instead.
- Line counts only change with a new commit on the default branch or new repository settings.
- Browsers and GitHub's image proxy may keep a card image for up to 30 minutes
  (`CARD_CACHE_SECONDS`).

See [Configuration](reference/configuration.md) to change these times.

## Your data

- The GitHub token is stored encrypted in the database (AES-256-GCM, with a key derived from
  `SECRET_KEY`).
- Card links are public on purpose: anyone with the link can see the card, but not the editor.
- **Account → Delete account** removes your cards, repository settings, stored token and the
  profile data cached for your account, and asks GitHub to revoke the app's access.

## What it does not do (yet)

- Private repositories are *not yet* supported. They would need a token with the `repo`
  scope, which can also write to your code, so the app does not ask for it.
- Widgets sit on a column grid. Placing them freely on a canvas is *not yet* possible.

## Next steps

- [Install your own copy](installation.md).
- [Make your first cards](guides/first-cards.md).
