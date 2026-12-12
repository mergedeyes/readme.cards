# README.cards

Build your own GitHub stats cards for your profile and for every one of your repositories, and
put them in any README as live images.

You sign in with GitHub, pick the widgets you want (languages, lines of code, contributors,
GitHub Actions runners, streaks and more) and get a link to an SVG card that stays up to date.
It is for developers who want a profile or project README that shows more than the usual
three numbers, on a server they run themselves.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/sample-card-dark.svg" />
  <img src="docs/images/sample-card-light.svg" alt="A sample card with a profile header, profile stats, a language donut and a contributions heatmap" />
</picture>

*A card made from the built-in sample account. Your own cards show your own data.*

## Why use it

- **Every repo has its own settings.** Give a repo a display name, hide languages, leave
  folders out of the line count or keep it out of your profile totals. Every card that shows
  the repo follows these settings.
- **Real numbers, not only what the GitHub API hands out.** Lines of code are counted from the
  source of your default branch. The Actions widget shows success rates, run times and the
  runners your jobs use.
- **One big card or many small ones.** Make a single dashboard card, one card per repo or one
  card per widget, all in one go. Then fine-tune each card in the editor with a live preview.
- **Read-only by design.** The app asks GitHub for no permissions at all, so it can only ever
  see what is public anyway.
- **Yours to host.** One Node process and one SQLite file. No external services apart from
  GitHub.

## Features

- 16 widgets: profile details, profile stats, streaks, contributions heatmap, activity graph,
  top languages, top repositories, repo overview, repo languages, lines of code, contributors,
  commits per week, code frequency, star history, GitHub Actions and custom text.
- An editor with a live preview, drag-and-drop widget order, columns and widget widths.
- 12 themes plus your own colours, three fonts, gradients and corner radius.
- Live SVG links that refresh on their own, with a light and dark pair for GitHub's
  colour modes.
- Download any card as SVG or PNG.
- A public stats page (`/stats`) with the site's totals, and the same numbers as a card.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/editor-dark.png" />
  <img src="docs/images/editor-light.png" alt="The card editor with the widget list on the left and a live preview on the right" />
</picture>

*The editor: widgets and options on the left, the live preview on the right.*

## README.cards in numbers

The live totals of [readme.cards](https://readme.cards), drawn by the app itself:

<a href="https://readme.cards/stats">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://readme.cards/stats.svg?theme=github-dark" />
  <img src="https://readme.cards/stats.svg?theme=github-light" alt="README.cards in numbers: users, cards, widgets and new cards per day" />
</picture>
</a>

## Getting started

You need Node.js 24 or newer and a GitHub OAuth App
([how to create one](docs/installation.md#2-create-a-github-oauth-app)).

```sh
npm ci
cp .env.example .env     # fill in BASE_URL, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, SECRET_KEY
npm run build
npm start
```

Then open the address you set as `BASE_URL` and sign in with GitHub.

## Documentation

- [Introduction](docs/introduction.md): how cards, widgets and repo settings fit together.
- [Installation](docs/installation.md): OAuth App, configuration, Docker and reverse proxy.
- [Guides](docs/README.md#guides): your first cards, editing, embedding, repo settings,
  local development.
- [Reference](docs/README.md#reference): every widget option, card option, setting, command
  and API route.
