---
title: Your diagrams and saving
description: Where DBTableSketch keeps your diagrams in the browser, and how to rename and delete them.
---

## Diagrams stay in your browser

The app on this site keeps your diagrams in your browser's own storage
(IndexedDB). Nothing is uploaded: a diagram you save is there the next time
you open the app in the same browser, and only there. Another browser, a
private window or another computer has its own, separate list.

Saving from the editor, opening and saving files, and recovering unsaved
changes after a closed tab are being built; this page grows with them.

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
says that your saved diagrams cannot be shown. Allow site data for this
page, or keep your work in files.

Browser storage can also fill up. Delete diagrams you no longer need, or
clear data other sites keep, to make room.
