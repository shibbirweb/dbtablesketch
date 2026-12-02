---
title: Groups and notes
description: Grouping tables, renaming, recoloring, moving and deleting groups, and writing, coloring, sizing and resizing sticky notes in DBTableSketch.
---

## Groups

A group gathers tables under a name, in a tinted area with a dashed border
and the group's name and table count in its header. The area always wraps
its tables: move a table and the area follows it. Groups are only for the
diagram; they never appear in exported SQL.

### Make a group

Select one or more tables, then press **Ctrl/Cmd + G**, click **Group** at
the top of the canvas, or right-click the selected tables and choose
**Group them**. The new group is named `Group 1`, `Group 2` and so on, takes
the next color that no other group uses, and is selected. Tables that were
in another group move to the new one.

### Put tables in a group or take them out

A table belongs to one group at most. To move tables between groups:

- right-click a table, choose **Move to group** and pick a group, or
  **New group** to make one from it;
- or select it and pick a group in the **Group** field of the Inspector;
- or select several tables and pick a group in their **Group** field (or
  **No group** to take them out of their groups), as one step for undo.

A group with no tables left is no longer drawn.

### Select, move, rename and recolor

- **Click a group's header** to select it. With the left panel open, the
  Inspector shows its name, its 12 colors, its tables (click one to select
  it and bring it into view) and **Delete group**.
- **Drag the header** to move the group with all its tables, as one step
  for undo. The arrow keys move a selected group's tables one grid step,
  four with Shift held.
- **Double-click the header**, press **F2**, or choose **Rename** to edit
  the name there. Enter saves, Escape cancels, and an empty name keeps the
  old one.
- A selected group shows a palette button above the right end of its
  header. It opens a toolbar with the 12 colors (the current one marked),
  **Rename** and **Delete**.

Right-click a group's header for **Rename**, **Color**, **Zoom to it**,
**Copy its tables** and **Delete group**. Deleting a group keeps its
tables. **Shift + 2** zooms to a selected group.

## Sticky notes

Notes hold free text on the canvas, for reminders and explanations. They
are only for the diagram; they never appear in exported SQL.

- Press **N** (or click **Note** at the top of the canvas) to add a note in
  the middle of the view, ready to type in. Right-click empty canvas and
  choose **Add a note here** to put one somewhere else.
- **Click** a note to select it and **drag** it to move it.
- **Double-click** a note, or press **Enter** on it, to write in it. Click
  outside it to save the text, as one step for undo; Escape closes it.
- A selected note shows handles on its edges and corners: drag one to
  resize the note, on the grid.
- A selected note's palette button opens its toolbar: 8 colors (yellow is
  the default), the text size **S**, **M**, **L** or **XL**, and **Delete**.

Right-click a note for **Color**, **Write in it**, **Duplicate** and
**Delete note**. Notes can be copied, pasted, duplicated, nudged with the
arrow keys and zoomed to with **Shift + 2**, like tables.
