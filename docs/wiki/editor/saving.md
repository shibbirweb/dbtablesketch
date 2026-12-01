---
title: Your diagrams and saving
description: Where DBTableSketch keeps your diagrams in the browser, how to open diagram and SQL files, how to save, copy, close and recover diagrams, and how to rename and delete them.
---

## Diagrams stay in your browser

The app on this site keeps your diagrams in your browser's own storage
(IndexedDB). Nothing is uploaded: a diagram you save is there the next time
you open the app in the same browser, and only there. Another browser, a
private window or another computer has its own, separate list.

The editor is still being built: the canvas and the Tables and Inspector
panels show and edit your diagram's tables (see [The canvas](./canvas.md)
and [Tables](./tables.md)). Lines between tables are drawn, but
relationships, groups, notes and column editing are not built yet. The
sample diagram on the list shows a design preview of the full editor.

## Start a new diagram

On the list of your diagrams, click **New diagram**, give it a name and
pick its database (MySQL or PostgreSQL; MySQL unless you choose another).
The new, empty diagram is saved in this browser right away and opens in
the editor. The database shows at the bottom left of the editor.

## Open a diagram file

DBTableSketch saves diagrams as `.dbts.json` files (JSON you can also read
in any text editor). To open one:

- On the list of your diagrams, click **Open file**, or
- in the editor, choose **File > Open** (Ctrl+O, or Cmd+O on a Mac), or
- drag the file from your computer and drop it anywhere on the page.

A file that is not a DBTableSketch diagram or an SQL file is not opened,
and a message says why.

## Open an SQL file

Open a `.sql` file the same way (Open file, **File > Open** or drop it on
the page) to start a new diagram from it. MySQL, MariaDB and PostgreSQL
are read, for example the output of `mysqldump --no-data` or
`pg_dump --schema-only`; the database is worked out from the file. The new
diagram is named after the file and brings in:

- every `CREATE TABLE`, with column types, nullability, defaults, primary
  keys, unique keys, indexes and checks
- foreign keys (inside the table or added later with `ALTER TABLE`) as
  relationships, with their on delete and on update actions
- table and column comments, MySQL `ENUM` and `SET` values, PostgreSQL
  enum types and arrays, and PostgreSQL schemas

Views (materialized views too, with their indexes), triggers, functions,
procedures and data (`INSERT`, `COPY`) are left out. The partitions of a
partitioned PostgreSQL table come in as tables of their own. Files over
10 MB are not opened. The SQL file itself is never
changed: **Save to file** asks where to save the new `.dbts.json` diagram.

An opened file is not in the list yet: press **Save** to keep it in this
browser.

## Save

**File > Save** (Ctrl+S, or Cmd+S on a Mac) saves the diagram in this
browser. The top bar shows when it was last saved, and "unsaved changes"
while there are changes you have not saved.

## Save to file

**File > Save to file** (Ctrl+Shift+S, or Cmd+Shift+S on a Mac) writes the
diagram to a `.dbts.json` file on your computer:

- In Chrome and Edge, a diagram you opened from a `.dbts.json` file is
  saved back to that same file. Otherwise the browser asks where to save
  it, and later saves go to the file you picked.
- In Firefox and Safari, the file is downloaded, named after the diagram
  (for example `Blog.dbts.json`).

Saved files are formatted the same way every time, so saving a diagram you
have not changed gives exactly the same file. That keeps them easy to
compare and to keep in git.

## Rename the open diagram

**File > Diagram settings** (Ctrl+, or Cmd+, on a Mac) changes the
diagram's name. The new name is an unsaved change until you press
**Save**, and **Edit > Undo** (Ctrl+Z, or Cmd+Z) puts the old name back.

## Make a copy

**File > Make a copy** makes a new diagram with the same tables,
relationships, groups and notes, named "Copy of" and the name, saves it in
this browser and opens it. Changes you have not saved yet are copied too;
the original stays as it was.

## Unsaved changes are kept for you

Shortly after every change, the app keeps a copy of your unsaved work in
the browser. If the tab closes or the browser stops before you press
**Save**, opening the diagram again shows a bar with **Restore changes**
and **Discard**. Restored changes are still unsaved: press **Save** to
keep them.

Leaving a diagram with unsaved changes asks first. Going back to the list
offers **Save** (save in this browser, then leave), **Don't save** (leave
and drop the changes) and **Cancel** (stay in the editor with your changes
kept); closing or reloading the tab gets the browser's own question.

## Go back to the list of your diagrams

Choose **File > Close**, or click the DBTableSketch logo at the top left of
the editor (it shows "Back to your diagrams" when you point at it). With
every change saved, the list opens at once; with unsaved changes, the app
first asks as described above.

## The same diagram in two tabs

A diagram can be edited in one tab at a time. Open it in a second tab and
that tab is read-only, with a bar saying the diagram is open in another
tab: Save, Save to file and Diagram settings are turned off there. Click
**Edit here** to edit in this tab instead; the other tab then turns
read-only.

## The list of your diagrams

The start page of the app lists every diagram saved in this browser, the
most recently saved first. Each card shows the diagram's name, its database
(for example PostgreSQL), how many tables it has and when it was last
saved. Click a card to open the diagram.

- **Rename:** open the card's `...` menu, choose **Rename**, type the new
  name and press Enter. The new name is saved at once.
- **Delete:** open the card's `...` menu and choose **Delete**. The app asks
  first, because a deleted diagram cannot be brought back. Files you saved
  to your computer are not touched.

Below your diagrams is a sample diagram you can open to try the editor;
changes to the sample are not saved.

## When the browser cannot store diagrams

Some browsers do not let a page store anything, for example in a private
window or with site data turned off in the privacy settings. The list then
says that your saved diagrams cannot be shown, and Save says that it could
not save. Allow site data for this page, or keep your work in files: the
message after Save has a **Save to file** button.

Browser storage can also fill up. Save says so, again with **Save to file**.
Delete diagrams you no longer need, or clear data other sites keep, to make
room.
