# Widgets

A widget is one block of stats on a card. This page lists all 16 widgets and every option
they have. In the editor, the options appear when you click a widget in the **Widgets**
section. In the [HTTP API](http-api.md), they are the `options` object of a widget.

## What every widget has

Each widget in a card is stored like this:

```json
{
  "id": "w1a2b3",
  "type": "repo-loc",
  "repo": "octocat/hello-world",
  "title": "",
  "hideTitle": false,
  "span": 1,
  "textSize": 0,
  "options": { "count": "code", "layout": "bars", "max": 5, "showFiles": true }
}
```

| Field | Description |
| --- | --- |
| `id` | An id for the widget, unique within the card: 1 to 24 letters, digits, `_` or `-`. Left out, the server gives one. |
| `type` | The widget type, from the table below. |
| `repo` | Required for repo widgets, ignored for others: the repository as `owner/name`. |
| `options` | The widget's own options, listed per widget below. A missing option gets its default. |

The other four fields are the same for every widget:

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `title` | Heading | text, up to 80 characters | (empty) | |
| `hideTitle` | Hide heading | `true` / `false` | `false` | |
| `span` | Columns taken | number, 1–4 | `1` | |
| `textSize` | Own text size, then Text size | `0`, or a number from 80 to 150 | `0` | In percent, for this widget only. `0` uses the card's `textSize`. |

In a heading, `{user}` is replaced by your name (or your login if you have no name set), and
`{repo}` by the repository's display name or, without one, its name. An empty `title` uses the
widget's default heading.

## All widgets

*Scope* says what a widget is about: `profile` widgets show your whole account, `repo` widgets
show one repository, and `any` widgets fit anywhere.

| Type | Name | Scope | Default columns taken | Default heading |
| --- | --- | --- | --- | --- |
| `profile-header` | Profile details | profile | 2 | (none) |
| `profile-stats` | Profile stats | profile | 1 | {user}'s GitHub stats |
| `streak` | Streak stats | profile | 2 | (none) |
| `heatmap` | Contributions heatmap | profile | 2 | Contributions |
| `activity` | Activity graph | profile | 2 | Contribution activity |
| `top-languages` | Top languages | profile | 1 | Most used languages |
| `top-repos` | Top repositories | profile | 1 | Top repositories |
| `repo-overview` | Repo overview | repo | 2 | {repo} |
| `repo-languages` | Repo languages | repo | 1 | {repo} · Languages |
| `repo-loc` | Lines of code | repo | 1 | {repo} · Lines of code |
| `repo-contributors` | Contributors | repo | 1 | {repo} · Contributors |
| `repo-commits` | Commits per week | repo | 1 | {repo} · Commits per week |
| `repo-code-frequency` | Code frequency | repo | 1 | {repo} · Code frequency |
| `repo-stars` | Star history | repo | 1 | {repo} · Star history |
| `repo-actions` | GitHub Actions | repo | 1 | {repo} · GitHub Actions |
| `text` | Custom text | any | 2 | (none) |

The profile widgets that add up repositories (*Total stars* in *Profile stats*, *Top
languages* and *Top repositories*) only count repositories you own, not those of organisations
or ones you collaborate on. A repository's
[settings](repo-settings.md) can leave it out of them too.

When GitHub has not finished computing a widget's numbers, the widget shows *Still loading*.
When something goes wrong, for example a repository was deleted or is too large to count, it
shows a short message instead. The rest of the card is drawn as usual.

## Options per widget

The *Values* column shows what the API takes, with the label the editor shows after each value.

### Profile details (`profile-header`)

Your avatar, name, bio and where to find you.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `showAvatar` | Avatar | `true` / `false` | `true` | |
| `showBio` | Bio | `true` / `false` | `true` | |
| `items` | Details | any of:<br>`location`: Location<br>`company`: Company<br>`website`: Website<br>`joined`: Joined<br>`followers`: Followers | `location`, `company`, `website`, `joined`, `followers` | |

### Profile stats (`profile-stats`)

Stars, commits, pull requests, issues and more, each with an icon.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `items` | Stats | any of:<br>`stars`: Total stars<br>`commits`: Commits (past year)<br>`prs`: Pull requests<br>`issues`: Issues<br>`reviews`: Reviews (past year)<br>`contributed`: Contributed to (past year)<br>`repos`: Public repos<br>`followers`: Followers | `stars`, `commits`, `prs`, `issues`, `contributed` | |
| `showIcons` | Icons | `true` / `false` | `true` | |
| `columns` | Columns | one of:<br>`1`: One<br>`2`: Two | `1` | |

### Streak stats (`streak`)

Total contributions, your current streak and your longest streak since you joined.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `items` | Show | any of:<br>`total`: Total contributions<br>`current`: Current streak<br>`longest`: Longest streak | `total`, `current`, `longest` | |

### Contributions heatmap (`heatmap`)

The green squares from your profile, in the card theme.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `weeks` | Weeks | number, 4–53 | `53` | Older weeks are left out if the widget is too narrow. |
| `showTotal` | Total | `true` / `false` | `true` | |
| `showLegend` | Legend | `true` / `false` | `true` | |

### Activity graph (`activity`)

Contributions per day as a line or bar chart.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `range` | Range | one of:<br>`30`: Last 30 days<br>`90`: Last 90 days<br>`365`: Last year (per week) | `90` | |
| `style` | Style | one of:<br>`area`: Area<br>`bars`: Bars | `area` | |

### Top languages (`top-languages`)

Languages across all your public repos, by amount of code.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `layout` | Layout | one of:<br>`bars`: Ranked bars<br>`compact`: One bar with legend<br>`donut`: Donut<br>`list`: List | `bars` | |
| `max` | Languages shown | number, 1–12 | `6` | The rest is grouped as "Other". |
| `excludeForks` | Leave out forks | `true` / `false` | `true` | |
| `hide` | Hide languages | list, up to 30 entries of up to 60 characters | (empty) | |

### Top repositories (`top-repos`)

Your most starred or most recently updated repos.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `count` | Repos shown | number, 1–10 | `4` | |
| `sort` | Sort by | one of:<br>`stars`: Stars<br>`pushed`: Last push | `stars` | |
| `excludeForks` | Leave out forks | `true` / `false` | `true` | |
| `showDescription` | Descriptions | `true` / `false` | `true` | |

### Repo overview (`repo-overview`)

Name, description, topics and the key numbers of one repo.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `showDescription` | Description | `true` / `false` | `true` | |
| `showTopics` | Topics | `true` / `false` | `true` | |
| `showLanguageBar` | Language bar | `true` / `false` | `true` | |
| `items` | Numbers | any of:<br>`stars`: Stars<br>`forks`: Forks<br>`watchers`: Watchers<br>`issues`: Open issues<br>`prs`: Open pull requests<br>`commits`: Commits<br>`license`: License<br>`release`: Latest release<br>`updated`: Last push | `stars`, `forks`, `issues`, `license`, `release` | |

### Repo languages (`repo-languages`)

The language breakdown GitHub shows on the repo page.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `layout` | Layout | one of:<br>`bars`: Ranked bars<br>`compact`: One bar with legend<br>`donut`: Donut<br>`list`: List | `compact` | |
| `max` | Languages shown | number, 1–12 | `6` | The rest is grouped as "Other". |

### Lines of code (`repo-loc`)

Lines of code per language, counted from the default branch.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `count` | Count | one of:<br>`code`: Non-blank lines<br>`all`: All lines | `code` | |
| `layout` | Layout | one of:<br>`bars`: Ranked bars<br>`compact`: One bar with legend | `bars` | |
| `max` | Languages shown | number, 1–12 | `5` | |
| `showFiles` | Number of files | `true` / `false` | `true` | |

### Contributors (`repo-contributors`)

The people with the most commits, with their avatars.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `max` | People shown | number, 1–24 | `8` | |
| `layout` | Layout | one of:<br>`grid`: Avatar grid<br>`list`: List with bars | `grid` | |
| `showCounts` | Commit counts | `true` / `false` | `true` | |
| `excludeBots` | Leave out bots | `true` / `false` | `true` | |

### Commits per week (`repo-commits`)

Weekly commits on the default branch.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `weeks` | Range | one of:<br>`12`: 12 weeks<br>`26`: 26 weeks<br>`52`: 52 weeks | `52` | |
| `showTotal` | Total | `true` / `false` | `true` | |

### Code frequency (`repo-code-frequency`)

Lines added and removed per week.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `weeks` | Range | one of:<br>`12`: 12 weeks<br>`26`: 26 weeks<br>`52`: 52 weeks<br>`104`: 104 weeks | `52` | |

### Star history (`repo-stars`)

How the star count grew over time.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `showTotal` | Total | `true` / `false` | `true` | |

### GitHub Actions (`repo-actions`)

Workflows with their last result, success rate, run time and runners.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `maxWorkflows` | Workflows shown | number, 1–10 | `4` | |
| `runs` | Runs to average | number, 5–100 | `20` | Success rate and run time use this many recent runs per workflow. |
| `items` | Show | any of:<br>`rate`: Success rate<br>`duration`: Average run time<br>`lastRun`: Last run<br>`runners`: Runners | `rate`, `duration`, `lastRun`, `runners` | |
| `includeDynamic` | GitHub-managed workflows | `true` / `false` | `false` | Workflows such as Dependabot updates and CodeQL default setup. |

### Custom text (`text`)

Your own words: a tagline, release notes, a call to action.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `text` | Text | text, up to 600 characters | `Thanks for stopping by!` | |
| `size` | Size | one of:<br>`sm`: Small<br>`md`: Medium<br>`lg`: Large | `md` | |
| `align` | Alignment | one of:<br>`start`: Left<br>`middle`: Centre<br>`end`: Right | `start` | |
| `bold` | Bold first line | `true` / `false` | `false` | |
| `color` | Colour | `#rrggbb`, or `""` for the theme colour | (empty) | |
