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

## Install with AI

To publish your own copy of DBTableSketch on GitHub Pages with the help of an
AI coding agent, copy this prompt into the agent. It follows
[Your own copy on GitHub Pages](./self-hosting/static-mode-on-github-pages.md)
and uses only the commands from that guide.

```text
Help me publish my own copy of DBTableSketch (https://github.com/shibbirweb/dbtablesketch)
on GitHub Pages, from a fork of the repository.

Rules:
- Run only the commands listed below, with my GitHub user name in place of YOUR-NAME
  and the run's ID in place of RUN-ID. Run nothing else, install nothing, and change
  nothing else on my computer or my GitHub account.
- Before each command, show it to me and wait for my approval.
- When a step happens on github.com, tell me exactly what to open and click, and wait
  until I say it is done.
- If a command fails, stop, show me the output and explain it. Do not try other commands.

Steps:
1. Check that the GitHub CLI is installed and signed in, and find my user name.
   If it is missing or signed out, stop and point me to https://cli.github.com/.
   $ gh auth status
   $ gh api user --jq .login
2. Fork the repository, keeping its name.
   $ gh repo fork shibbirweb/dbtablesketch --clone=false --default-branch-only
3. On github.com, I open the Actions tab of my fork and click
   "I understand my workflows, go ahead and enable them".
4. Publish Pages from GitHub Actions.
   $ gh api --method POST repos/YOUR-NAME/dbtablesketch/pages -f build_type=workflow
5. On github.com, in my fork's Settings > Environments > github-pages, I make sure
   develop is allowed under Deployment branches and tags.
6. Run the Website workflow and watch it until it finishes.
   $ gh workflow run website.yml --repo YOUR-NAME/dbtablesketch --ref develop
   $ gh run list --repo YOUR-NAME/dbtablesketch --workflow website.yml --limit 1
   $ gh run watch RUN-ID --repo YOUR-NAME/dbtablesketch
7. Check that the app answers, then tell me the address of my site:
   https://YOUR-NAME.github.io/dbtablesketch/
   $ curl -sI https://YOUR-NAME.github.io/dbtablesketch/app/
```

## Follow the development

DBTableSketch is developed in the open on
[GitHub](https://github.com/shibbirweb/dbtablesketch). Questions and ideas
are welcome in its Discussions.

## Back to the introduction

Read the [introduction](./index.md) for what DBTableSketch is and how it runs.
