---
title: Groups and notes
description: Put tables that belong together in a colored group, and write sticky notes on the canvas.
---

Groups and notes explain a diagram to the people who read it. They are not
part of the database, so SQL export leaves them out.

## Make a group

1. Select the tables that belong together.
2. Press Ctrl+G (Cmd+G on a Mac), or click **Group** above the canvas.

A colored area with a header now surrounds the tables, and always fits them.
A table is in one group at most, and a group cannot be inside another.

## Add or remove tables

Right-click a table and choose **Move to group**, then a group, **New
group** or **No group**. For one or several selected tables, the **Group**
field in the Inspector does the same.

Dragging a table out of the area does not take it out of the group: the area
follows the table.

## Change a group

- Drag the header to move the group with its tables.
- Double-click the header, or select the group and press `F2`, to rename it.
- Click the palette button above a selected group for its color. The
  Inspector has the name, the color and the list of its tables.
- Right-click the header for **Copy its tables** and **Lock its tables**.
- **Delete group** removes the group and keeps its tables.

In the Tables list, each group is a folder. Click it to close or open it,
drag its grip to change the order, and use its target button to find the
group on the canvas.

## Notes

Press `N`, or click **Note** above the canvas, and start typing. To put a
note in a certain place, right-click there and choose **Add a note here**.

- Click outside the note, or press Escape, when you are done. Enter starts a
  new line.
- Double-click a note to change its text.
- Drag a note to move it, and its edges or corners to resize it.
- Click the palette button above a selected note for its color (one of 8),
  the text size (S, M, L or XL) and **Delete note**.

Notes and groups show in exported images.
