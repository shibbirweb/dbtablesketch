---
title: Large diagrams and working offline
description: Keep a diagram with hundreds of tables fast and readable, see how much memory it uses, and work without a connection.
---

DBTableSketch does not limit the number of tables. Only the admin of a
self-hosted server can [set a limit](../self-hosting/accounts-and-settings.md#instance-settings),
for its playground. These settings help
when a diagram gets large.

## Optimized view

If moving around gets slow, open **File > Preferences** and turn on
**Optimized view**. Tables then show less as you zoom out:

| Zoom | What a table shows |
| --- | --- |
| 50% and more | Every row |
| Below 50% | Key columns only |
| Below 25% | Its name only |
| Below 15%, with 500 or more tables in view | A plain colored rectangle |

Click a rectangle to select its table, or double-click to zoom to it.

The switch is off until you turn it on. This browser remembers it, for every
diagram, and the diagram itself does not change.

## Find your way

- Press Ctrl+F (Cmd+F on a Mac) to
  [find a table](./canvas.md#find-a-table) or a column by a part of its name.
- Click in the [minimap](./canvas.md#minimap) to jump to another part.
- Press `F` to dim every table that has no link to the selected ones.
- Show [only the keys or the names](./canvas.md#choose-what-tables-show), at
  every zoom.
- Put tables that belong together in a
  [group](./groups-and-notes.md).

## Memory and performance

**View > Memory and performance** adds a summary to the status bar at the
bottom: the memory of the diagram engine (**Core**) and the frame rate. Click
it for the rest, such as the browser's memory, its storage and the number of
tables, columns and relationships. Some browsers do not tell a page all of
these.

While it is on, the summary turns amber when memory or storage passes 80% of
its limit, and a message offers two ways out: **Names only** shows less on
the canvas, and **Save to file** keeps the diagram outside the browser.

## Work offline

On this site, the app keeps working when the connection drops. Give it a
moment after it opens, since it loads the rest of its code in the background.
You can then draw, import, export and save as usual. Importing from GitHub
needs a connection.

Do not reload or close the tab while you are offline: opening the app needs a
connection. If the tab does close, your work is still in the browser, and is
there when you open the app online again.

On a self-hosted server, you can keep editing when the server cannot be
reached, but [nothing is saved to it](./saving.md#the-server-did-not-save)
until the connection is back. Keep the tab open until then.
