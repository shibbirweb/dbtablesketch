---
title: Your diagrams and saving
description: Where DBTableSketch keeps your diagrams in the browser, and how to rename and delete them.
---

## Diagrams stay in your browser

The app on this site keeps your diagrams in your browser's own storage
(IndexedDB). Nothing is uploaded: a diagram you save is there the next time
you open the app in the same browser, and only there. Another browser, a
private window or another computer has its own, separate list.

The editor itself is still being built: when you open a diagram, the
canvas and panels still show the sample diagram, while the title, the
saved state and the table count at the bottom are your diagram's. Open,
Save and Save to file already work on your diagram. Recovering unsaved
changes after a closed tab is being built; this page grows with it.

## Open a diagram file

DBTableSketch saves diagrams as `.dbts.json` files (JSON you can also read
in any text editor). To open one:

- On the list of your diagrams, click **Open file**, or
- in the editor, choose **File > Open** (Ctrl+O, or Cmd+O on a Mac), or
- drag the file from your computer and drop it anywhere on the page.

A file that is not a DBTableSketch diagram is not opened, and a message
says why. Opening SQL files comes with SQL import.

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
