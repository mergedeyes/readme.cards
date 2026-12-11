# Repository settings

Each repository has its own settings, separate from any card. Every card that shows the
repository follows them, and so do the profile widgets that add up all your repositories. The
[guide](../guides/repo-settings.md) shows how to change them in the editor.

## Settings

| Key | Label in the editor | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `displayName` | Display name | text, up to 80 characters | (empty) | Used in place of the repo name in widget headings. |
| `hideFromProfile` | Leave out of profile widgets | `true` / `false` | `false` | Not counted in Top languages, Top repositories or Total stars. |
| `hiddenLanguages` | Hidden languages | list, up to 30 entries of up to 60 characters | (empty) | Never shown for this repo, and not counted in your profile languages. |
| `locIgnore` | Paths to skip when counting lines | list, up to 30 entries of up to 200 characters | (empty) | |
| `locIncludeData` | Count data and prose files | `true` / `false` | `false` | JSON, YAML, Markdown and similar. Off counts code and markup only. |

Settings are stored per account, so two people who both show the same organisation repository
each have their own settings for it.

### What each setting affects

| Setting | Widgets it changes |
| --- | --- |
| `displayName` | The `{repo}` part of every widget heading for this repository. |
| `hideFromProfile` | *Top languages* and *Top repositories* leave the repository out, and *Profile stats* leaves its stars out of *Total stars*. |
| `hiddenLanguages` | *Repo overview*, *Repo languages* and *Lines of code* for this repository, and *Top languages*. |
| `locIgnore` | *Lines of code* for this repository. |
| `locIncludeData` | *Lines of code* for this repository. |

### Path patterns

`locIgnore` takes patterns that work like lines in a `.gitignore` file:

- `*` matches any characters except `/`, `**` matches any characters including `/`, and `?`
  matches one character except `/`.
- A pattern with a `/` at the start or in the middle starts at the top folder of the
  repository. A pattern without a `/`, or with one only at the end, matches at any depth.
- A pattern that matches a folder skips everything in it.

The [guide](../guides/repo-settings.md#path-patterns) has examples.

## Changing settings through the API

```http
PUT /api/repos/<owner>/<name>/settings
Content-Type: application/json

{ "displayName": "Aurora", "hideFromProfile": false, "hiddenLanguages": ["Roff"], "locIgnore": ["docs/**"], "locIncludeData": false }
```

A missing setting gets its default, so sending `{}` resets a repository. See the
[HTTP API](http-api.md#repositories).
