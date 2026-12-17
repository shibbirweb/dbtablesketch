---
title: Getting started
description: Open DBTableSketch in your browser and follow its development.
---

## Open the app

The app runs in your browser, with nothing to install. Open it from the
**Open the app** button at the top of this site.

The diagram editor is still in development. For now the app shows a design
preview on a sample diagram that you can edit; nothing is saved yet, and a
reload starts over.

- **Tables list:** click a table to open it in place. Type a column's name,
  press Enter for its type, Enter again for the next column. The type field
  lists the PostgreSQL types by group with a short description; typing
  filters it (aliases work: `int8` finds `bigint`), parameters you type are
  kept (`varchar(80)`), and an unknown name is kept as a custom type. The `?` button
  makes a column nullable, the key button picks Primary key, Unique, Index
  or no key, and `...` has Link to, Add comment, move and delete; a column with a comment
  shows a comment icon you can click to edit it. The comments button in an
  open table's header shows a comment field under every column; Enter moves
  down to the next one. Add column and Add
  index sit under the columns; an index's columns are picked, in order,
  from a dropdown. To reorder columns, drag the grip at the left of a row
  (it shows when you point at the row, and always on touch screens), or
  press Alt and the up or down arrow in the row. Escape cancels a drag,
  and undo puts the old order back.
- **Relationships:** hover a table on the canvas and drag from the dot beside
  a column to a column of another table. A column named like `user_id`
  offers a one-click link to `users.id`. Click a line to select it, then
  drag its grip (or the line itself) any way you like: the line reroutes
  through that point at right angles and keeps clear of other tables.
  Double-click it or use Reset line to put it back. The selected line also
  opens a small bar with its kind; its Options button shows the rest: one-to-one, one-to-many or many-to-one (with a sentence
  saying what that means), whether each end is optional, what happens on
  delete and on update, swap ends and delete. In the Tables list, the link
  button in an open table's header shows a chip under each linked column
  with the other end, the kind and its on delete and on update; click a
  chip to open the details.
- **Canvas:** drag tables, notes and group headers to move them anywhere
  (drag to an edge of the view and it scrolls along),
  double-click empty space to add a table, and use the bar at the bottom
  right for the select and pan tools, undo and redo, zoom, fit, the
  comments button (shows table and column comments on the canvas) and the
  minimap. Pinch on a trackpad (or hold Ctrl or Cmd and scroll) to zoom
  smoothly around the pointer; scrolling with two fingers pans.
- **Notes:** select a note to resize it from its edges and corners; the
  palette button by its corner opens its colors (8), text size (S to XL)
  and Delete.
- **Issues:** the panel on the right lists problems as they appear, most
  with a button that fixes them.
- **Export:** **File > Export** lists the formats by group: SQL (MySQL,
  MariaDB, PostgreSQL, SQL Server, SQLite), images (WebP, PNG, JPG, SVG),
  code (DBML, JSON, Laravel migrations, Laravel Blueprint, AdonisJS
  migrations) and docs (Markdown for AI, a data dictionary PDF). Pick one, or
  press Ctrl+E (Cmd+E on a Mac) to start from the format you used last. The
  export dialog asks what to export first (the whole diagram, the selected
  table or a group), then the format and its options. In the preview only
  JSON downloads; the other formats come with the editor.

The [changelog](../../CHANGELOG.md) lists what changed in each release.

## Light and dark theme

The app and this site follow your system's light or dark setting. Use the
sun and moon button in the header to switch, or in the editor pick System,
Light or Dark under **View > Theme**. The app remembers your choice.

## Follow the development

DBTableSketch is developed in the open on
[GitHub](https://github.com/shibbirweb/dbtablesketch). Questions and ideas
are welcome in its Discussions.

## Back to the introduction

Read the [introduction](./index.md) for what DBTableSketch is and how it runs.

<InstallWithAi />
