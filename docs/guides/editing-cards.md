# Edit a card

The editor changes one card: its widgets, their options, the layout and the colours. The
preview on the right redraws a moment after each change.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../images/editor-dark.png" />
  <img src="../images/editor-light.png" alt="The editor with the Lines of code widget opened in the widget list" />
</picture>

*The editor with the options of the Lines of code widget open.*

## Open the editor

On **Your cards**, click **Edit** on a card. A new card opens in the editor on its own.

## Change the widgets

1. Open the **Widgets** section on the left. It lists the card's widgets from top to bottom.
2. Click a widget to open its options:
   - **Repository**, for repo widgets: which repository this widget shows.
   - **Heading**: the line above the widget. Leave it empty for the default heading. `{user}`
     is replaced by your name (or your login if you have no name set), and `{repo}` by the
     repo's display name or, without one, its name.
   - **Hide heading**: shows the widget without a heading.
   - **Columns taken**: how many card columns the widget spans.
   - **Own text size**: gives this widget its own **Text size**, in place of the card's.
   - The widget's own options, listed in the [widget reference](../reference/widgets.md).
3. Change the order by dragging a widget by its handle (⋮⋮), or with the ↑ and ↓ buttons.
4. Click **×** to remove a widget.
5. Click **+ Add widget** to add one. The menu groups the widgets into Profile, Repository and
   Other. A card holds up to 16 widgets.

## Change the layout

Open the **Card** section.

1. Set **Width** in pixels, or click a preset: **Half README** (495, two cards fit side by
   side), **Full README** (1000) or **Wide** (1200).
2. Set **Columns**. Widgets fill the columns from left to right, top to bottom.
3. Add a **Card title** if you want a line at the top of the card.
4. Set **Text size** to make everything on the card bigger or smaller, in percent. Text, icons
   and charts grow together, so a widget shows less per line and gets taller.
5. Set the font, corner radius, border, background gradient, the panels behind each widget and
   short numbers (1.2k instead of 1,234).
5. Leave **Fade in when shown** on to let the widgets appear one after another when someone
   opens the page with the card. The preview plays this once when the editor opens.

[Cards](../reference/cards.md) lists every card option with its range and default.

## Change the colours

1. Open the **Theme** section and click a theme.
2. To change single colours, open **Custom colours** and pick a colour for any part of the
   card. An empty field uses the theme's colour.

## Check how it looks in a README

Above the preview, switch the background between **Dark README**, **Light README** and
**Transparent**. This only changes the preview, not the card.

## Save

Click **Save** or press **Ctrl+S** (**⌘S** on a Mac). The live link shows the saved card from
then on. If you try to leave with unsaved changes, the editor asks first.

## Copy, download or delete

- Below the preview, the **embed panel** has the code for a README; see
  [Put a card in a README](embedding.md).
- **Download SVG** saves the card as it looks in the preview. **Download PNG** saves it as a
  picture at twice its size.
- On **Your cards**, **Duplicate** makes a copy of a card to start a variation from.
- To delete a card, open **Danger zone** in the editor and click **Delete this card**, or click
  **×** on the card on **Your cards**. Its live link then shows *This card does not exist (any
  more).*

## Next steps

- [Put a card in a README](embedding.md).
- [Set up a repository](repo-settings.md) so all its cards show it the way you want.
