# Set up a repository

Each repository has its own settings. They belong to the repository, not to a card, so every
card that shows the repo follows them. Use them to give a repo a nicer name, to hide languages
that don't matter, or to keep generated files out of the line count.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../images/repos-dark.png" />
  <img src="../images/repos-light.png" alt="The Repositories page with the settings of one repository open" />
</picture>

*The Repositories page with the settings of one repository open.*

## Steps

1. Click **Repositories** in the top bar. The list shows your public repositories. Use the
   search box, or **All**, **Yours** and **Organisations**, to find one.
2. Click **Settings** next to the repository.
3. Change what you need:
   - **Display name**: used instead of the repo name in widget headings, for example
     `Aurora` instead of `aurora-cli`.
   - **Leave out of profile widgets**: the repo no longer counts towards *Top languages*,
     *Top repositories* and *Total stars*. Useful for forks you keep for reference, or for
     course work.
   - **Hidden languages**: languages that are never shown for this repo and don't count towards
     your profile languages. Type a language name and press Enter. Names must match GitHub's
     spelling, such as `Jupyter Notebook` or `Roff`.
   - **Paths to skip when counting lines**: files and folders the line count leaves out. Type a
     pattern and press Enter. See [patterns](#path-patterns) below.
   - **Count data and prose files**: also counts JSON, YAML, Markdown and similar files. Off by
     default, so the count shows code and markup only.
4. Click **Save settings**.

The cards pick up the new settings the next time they are drawn. A new line count starts when
the line count settings change.

## Path patterns

The paths to skip work like lines in a `.gitignore` file:

| Pattern | Skips |
| --- | --- |
| `docs/**` | The `docs` folder in the top folder, and everything in it. |
| `docs/` | Every folder named `docs`, wherever it is, and everything in it. |
| `*.generated.ts` | Every file ending in `.generated.ts`, in any folder. |
| `src/proto/*.go` | Go files directly in `src/proto`, but not in its subfolders. |
| `**/fixtures/**` | Every folder named `fixtures`, wherever it is, and everything in it. |
| `/build.rs` | `build.rs` in the top folder only. |

A pattern with a `/` at the start or in the middle starts at the top folder of the repository.
A pattern without a `/`, or with one only at the end, matches a file or folder name anywhere.

Some paths are always skipped, whatever you set: dependency folders such as `node_modules` and
`vendor`, `dist` folders, minified `.min.js` and `.min.css` files, lock files, binary files and
files over 1 MB.

## Next steps

- [Repository settings reference](../reference/repo-settings.md) for limits and the API.
