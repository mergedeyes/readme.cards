# Cards

A card is one SVG image with up to 16 widgets. This page lists every card option, the colours
and themes, the format of card links and the limits. The widgets themselves are in
[Widgets](widgets.md).

## A card as JSON

The editor and the [HTTP API](http-api.md) store a card like this:

```json
{
  "name": "Profile dashboard",
  "title": "",
  "theme": "github-dark",
  "font": "sans",
  "width": 1000,
  "columns": 2,
  "borderRadius": 8,
  "hideBorder": false,
  "gradient": false,
  "panels": true,
  "compactNumbers": true,
  "colors": { "accent": "#2f81f7" },
  "widgets": [
    { "type": "profile-header", "span": 2 },
    { "type": "top-languages", "options": { "layout": "donut" } },
    { "type": "repo-loc", "repo": "octocat/hello-world" }
  ]
}
```

A missing option gets its default, so the card above could leave out most of its fields. An
option with a wrong value is refused with a message that names it.

## Card options

In the editor, `name` is the box at the top, `theme` is the **Theme** section, and the other
options are in the **Card** section.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `name` | Name | text, up to 80 characters | `Untitled card` | Only you see this. |
| `title` | Card title | text, up to 80 characters | (empty) | Shown at the top of the card. |
| `theme` | Theme | one of:<br>`github-dark`: GitHub Dark<br>`github-light`: GitHub Light<br>`aurora`: Aurora<br>`dracula`: Dracula<br>`tokyo-night`: Tokyo Night<br>`catppuccin`: Catppuccin Mocha<br>`nord`: Nord<br>`gruvbox`: Gruvbox<br>`rose-pine`: Rosé Pine<br>`radical`: Radical<br>`solarized-light`: Solarized Light<br>`sakura`: Sakura | `github-dark` | |
| `font` | Font | one of:<br>`sans`: Sans serif<br>`mono`: Monospace<br>`serif`: Serif | `sans` | |
| `textSize` | Text size | number, 80–150, in steps of 5 | `100` | In percent. Text, icons and charts grow together, so less fits on a line. A widget can set its own (see [Widgets](widgets.md)). |
| `width` | Width | number, 300–1400 | `495` | In pixels. 495 fits two cards side by side in a README, 1000 fills the width. |
| `columns` | Columns | number, 1–4 | `1` | |
| `borderRadius` | Corner radius | number, 0–32 | `8` | |
| `hideBorder` | Hide border | `true` / `false` | `false` | |
| `gradient` | Background gradient | `true` / `false` | `false` | |
| `panels` | Panel behind each widget | `true` / `false` | `true` | Only on cards with more than one widget. |
| `compactNumbers` | Short numbers (1.2k) | `true` / `false` | `true` | |
| `animate` | Fade in when shown | `true` / `false` | `true` | The title and widgets fade in one after another when the card loads. Readers who turned on reduced motion in their system see the card at once. The editor plays it in the first preview only, and the PNG download leaves it out. |
| `credit` | Show where the card comes from | `true` / `false` | `true` | A small line at the bottom, so others can make their own. The embed code then also links the card to the site. |

**Columns and widths.** The card is split into `columns` columns of equal width. Widgets fill
them from left to right, top to bottom; a widget takes `span` columns (at most `columns`). The
height of the card follows from its content.

## Colours

`colors` changes single colours on top of the theme. In the editor, they are under
**Theme → Custom colours**. Leave a colour out, or set it to `""`, to use the theme's colour.

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `bg` | Background | `#rrggbb`, or `""` for the theme colour | (empty) | |
| `bg2` | Gradient end | `#rrggbb`, or `""` for the theme colour | (empty) | |
| `border` | Border | `#rrggbb`, or `""` for the theme colour | (empty) | |
| `title` | Titles | `#rrggbb`, or `""` for the theme colour | (empty) | |
| `text` | Text | `#rrggbb`, or `""` for the theme colour | (empty) | |
| `muted` | Secondary text | `#rrggbb`, or `""` for the theme colour | (empty) | |
| `icon` | Icons | `#rrggbb`, or `""` for the theme colour | (empty) | |
| `accent` | Charts | `#rrggbb`, or `""` for the theme colour | (empty) | |

The background gradient runs from `bg` to `bg2`, and only shows when `gradient` is `true`.

## Themes

| Name in links | Name in the editor | Light or dark |
| --- | --- | --- |
| `github-dark` | GitHub Dark | dark |
| `github-light` | GitHub Light | light |
| `aurora` | Aurora | dark |
| `dracula` | Dracula | dark |
| `tokyo-night` | Tokyo Night | dark |
| `catppuccin` | Catppuccin Mocha | dark |
| `nord` | Nord | dark |
| `gruvbox` | Gruvbox | dark |
| `rose-pine` | Rosé Pine | dark |
| `radical` | Radical | dark |
| `solarized-light` | Solarized Light | light |
| `sakura` | Sakura | light |

## Card links

Every saved card has a live link:

```text
<BASE_URL>/c/<card id>.svg
```

The card id is a random 12-character code the server makes when you create the card. The link
answers with the saved card as an SVG image, drawn with current data. It needs no sign-in.

| Query parameter | Values | Effect |
| --- | --- | --- |
| `theme` | A theme name from the table above | Draws the card in this theme instead of its own, and ignores its custom colours. An unknown name is ignored. |

For example, `https://stats.example.com/c/<card id>.svg?theme=github-light`.

How a card link answers:

| Case | Answer |
| --- | --- |
| The card exists and all its data is there | `200` with the card. Browsers and image proxies may keep it for `CARD_CACHE_SECONDS` (30 minutes by default). After that, they may only show their old copy while the server can't be reached, for up to a day. |
| Some data is still loading | `200` with the card, the missing widgets showing *Still loading*. Kept for at most 60 seconds. |
| The card was deleted or never existed | `404` with a small card saying *This card does not exist (any more).* |
| The browser already has this exact card | `304 Not Modified`, so nothing is sent again. |

## Limits

| What | Limit |
| --- | --- |
| Cards per account | 200 |
| Widgets per card | 16 |
| Card width | 300 to 1400 pixels |
| Columns | 1 to 4 |
| Card name and title | 80 characters each |
