---
title: Selecting and editing
description: Selecting several tables, the lasso, copy, cut, paste and duplicate, undo and redo, right-click menus, Arrange, nudging and the keyboard shortcuts in DBTableSketch.
---

## Select several tables

- **Shift-click** a table to add it to the selection, or to take it out.
  A group or a note is always selected on its own.
- **Shift-drag** on empty canvas to draw a box: every table it touches is
  highlighted while you draw, and selected when you let go. Tables outside
  the view count too.
- **Ctrl/Cmd + A** (or **Edit > Select all**) selects every table.
- **Escape** clears the selection, and so does a click on empty canvas.

A plain drag on empty canvas still moves the view, and a right-click starts
neither.

Drag one of the selected tables to move them all together, as one step for
undo. A click on one of them without moving selects only that one.

With several tables selected, the **Inspector** tab shows how many there
are, **Arrange**, a **Group** field that moves them all into a group or out
of any group, their list (click a name to select that table and bring it
into view) and **Delete N tables**.

## Arrange and nudge

**Arrange** (in the Inspector, or the right-click menu of several tables)
lines up the selected tables' left edges, centers, right edges, tops,
middles or bottoms, or spaces three or more evenly across or down. Each is
one step for undo.

The **arrow keys** move the selected tables, note or group by one grid
step, four with Shift held. Presses in quick succession are one step for
undo. **Delete** or **Backspace** deletes the selection (a group keeps its
tables), but not while you type in a field.

## Copy, cut, paste and duplicate

- **Ctrl/Cmd + C** copies the selected tables, with the relationships
  between them, a selected group's tables, or a selected note.
  Relationships to tables you did not copy stay behind.
- **Ctrl/Cmd + X** cuts them: they are copied, then deleted.
- **Ctrl/Cmd + V** pastes the copies a little below and to the right, a bit
  further with each paste, named as copies (`users_copy`, then
  `users_copy_2`), also after a cut. A copy of a table in a group lands in
  that group while it exists. The pasted tables are selected.
- **Ctrl/Cmd + D** duplicates the selection in one step.

What you copy is also on your computer's clipboard as DBML text, so you can
paste it into a text editor or a chat. Pasting that text back into
DBTableSketch, in this browser, restores the exact copy.

## Undo and redo

Every change can be undone with **Ctrl/Cmd + Z** and redone with
**Ctrl/Cmd + Shift + Z** (or Ctrl + Y). The **Edit** menu names what the
next undo or redo changes, for example "Undo Table users moved". After an
undo or redo, a message says what changed ("Undone: Table users moved"),
with a button for the opposite action.

## Zoom to the selection

**Shift + 2** fits the selected tables, group or note, or a selected line's
two tables, in the view. Click the zoom level at the bottom right for zoom steps (50% to
200%), **Fit to view** and **Zoom to selection**; **Ctrl/Cmd + 0** sets 100%.

## Right-click menus

Right-click a table, several selected tables, a line or empty canvas for
the actions there, each with its shortcut. The menus work with the arrow
keys, Enter and Escape.

- **A table:** Rename, Color, Move to group, Collapse, Show in the Tables
  list, Zoom to it, Copy, Duplicate and Delete.
- **Several tables:** Group them, Arrange, Collapse, Zoom to it, Copy,
  Duplicate and Delete.
  Right-clicking one of them keeps them all selected.
- **A line:** Reset line (for a line you bent), Reverse the flow, Zoom to
  it and Delete.
- **A group or a note:** see [Groups and notes](./groups-and-notes.md).
- **Empty canvas:** Add a table here, Add a note here, Paste, Select every
  table and Fit to view.

## Keyboard shortcuts

**Help > Keyboard shortcuts** (or **Ctrl/Cmd + /**) lists the shortcuts by
area. Canvas keys do nothing while you type in a field.
