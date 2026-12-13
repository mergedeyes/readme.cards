# Put a card in a README

Every saved card has a live link: an address that always returns the card as an SVG image with
current data. You paste that link into a README once, and the card stays up to date on its own.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../images/embed-dark.png" />
  <img src="../images/embed-light.png" alt="The embed panel showing a picture element with a light and a dark card link" />
</picture>

*The embed panel below the editor's preview, on the Light + dark tab.*

## Copy the code

1. Open the card in the editor and save it.
2. Scroll to the embed panel below the preview and choose a tab:

   | Tab | What you get | Use it for |
   | --- | --- | --- |
   | Markdown | `[![name](https://…/c/<id>.svg)](https://…)` | READMEs on GitHub, GitLab and most other sites. |
   | HTML | `<a href="https://…"><img src="https://…/c/<id>.svg" alt="name" /></a>` | Web pages, or a README where you need HTML. |
   | Link | The plain image address. | Anywhere else. |
   | Light + dark | A `<picture>` element with one link per colour mode. | READMEs on GitHub, so the card follows the reader's light or dark mode. |

3. Click **Copy** and paste the code into your README.

By default the card ends with a small "Made with …" line, and the code links the card to the
site, so a reader who clicks it can make their own. To leave both out, turn off **Show where the
card comes from** in the editor's **Card** section and copy the code again. The code is then
just the image, for example `![name](https://…/c/<id>.svg)`.

On **Your cards**, **Copy** on a card copies its Markdown, and **Copy all as Markdown** copies
the Markdown for all your cards at once.

## Show a light and a dark card

GitHub shows READMEs in light or dark mode, depending on the reader's settings. A dark card
looks heavy on a light page, and the other way round.

1. On the **Light + dark** tab, pick the theme for **Light mode** and for **Dark mode**.
2. Copy the code. It looks like this, with your own address and card id:

   ```html
   <a href="https://stats.example.com">
   <picture>
     <source media="(prefers-color-scheme: dark)" srcset="https://stats.example.com/c/<id>.svg?theme=github-dark" />
     <img src="https://stats.example.com/c/<id>.svg?theme=github-light" alt="My GitHub card" />
   </picture>
   </a>
   ```

The `?theme=` part replaces the card's own theme and custom colours. Everything else about the
card stays the same. [Cards](../reference/cards.md#card-links) lists the theme names.

## Put cards on your GitHub profile

Your GitHub profile shows the README of a special repository whose name is the same as your
username.

1. On GitHub, create a public repository named exactly like your username, with a README. If
   it already exists, open it.
2. Edit `README.md` and paste the card code where you want the card.
3. Commit the change and open your profile.

To show two cards side by side, give both the **Half README** width (495 pixels) and put them on
the same line:

```md
![Streak](https://stats.example.com/c/<first id>.svg) ![Top languages](https://stats.example.com/c/<second id>.svg)
```

Where the page is too narrow, the second card moves below the first.

## When changes don't show up

- Save the card in the editor. The live link only shows saved changes.
- GitHub loads README images through its own image proxy, which keeps a copy for a while. The
  server tells it to keep cards for 30 minutes (`CARD_CACHE_SECONDS`), so a change can take
  that long to appear. To clear GitHub's copy at once, right-click the card on GitHub, choose
  **Copy image address** and run `curl -X PURGE "<that address>"`.
- If the site runs behind the bunny.net CDN without `BUNNY_API_KEY`, the CDN also keeps the old
  card until it expires. Clear it in the bunny.net dashboard (**Purge cache**) before clearing
  GitHub's copy. With `BUNNY_API_KEY` set, saving does this for you.
- New data from GitHub, such as a new star, appears once the cached data is older than
  `DATA_TTL_MINUTES` (60 minutes by default) and the card is loaded again. The copy kept by
  GitHub's image proxy, and the one kept by a CDN if the site runs behind one, can each add up
  to `CARD_CACHE_SECONDS` to that.
- A widget that says *Still loading* is waiting for GitHub to compute its numbers, or for the
  line count to finish. While a card has such a widget, it is only cached for 60 seconds, so the
  finished card replaces it soon.

## Next steps

- [Set up a repository](repo-settings.md).
- [Cards reference](../reference/cards.md) for every card option and the card link format.
