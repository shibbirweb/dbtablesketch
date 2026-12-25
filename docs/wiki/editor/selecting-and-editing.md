---
title: Selecting and editing
description: Select several tables, line them up, copy and paste, undo and redo, and use the right-click menus.
---

## Select

- **Click** a table, a group's header, a note or a line.
- **Shift-click** a table to add it to the selection, or to take it out.
- **Shift-drag** on empty canvas to draw a box. Every table it touches is
  selected.
- **Ctrl+A** (Cmd+A on a Mac) selects every table.
- **Escape**, or a click on empty canvas, clears the selection.

Drag one of the selected tables to move all of them. With several selected,
the **Inspector** has their group, their schema, **Arrange** and a button to
delete them.

## Arrange and nudge

**Arrange**, in the Inspector or the right-click menu, lines up the selected
tables by their left edges, centers, right edges, tops, middles or bottoms.
With three or more, it can also put equal gaps between them, across or down.

The **arrow keys** move the selection by one step of the grid, or by four
with Shift.

[Locked tables](./tables.md#collapse-and-lock) stay where they are.

## Copy and paste

| Action    | Windows and Linux | Mac   |
| --------- | ----------------- | ----- |
| Copy      | Ctrl+C            | Cmd+C |
| Cut       | Ctrl+X            | Cmd+X |
| Paste     | Ctrl+V            | Cmd+V |
| Duplicate | Ctrl+D            | Cmd+D |

This works for tables and for a note. Relationships between the tables you
copy come along; those to other tables do not. A pasted table gets a new
name when its own is taken: `users_copy`, then `users_copy_2`.

You can paste into another diagram in the same browser. In a text editor or
a chat, the same copy pastes as [DBML](../reference/dbml.md) text.

## Undo and redo

Ctrl+Z (Cmd+Z) undoes the last change and Ctrl+Shift+Z (Cmd+Shift+Z) redoes
it. A message says what changed, and the **Edit** menu names what comes
next. Dragging several tables, an import and Reset all positions are one
step each.

The steps are kept while the diagram is open. To return to an earlier state
later, [tag a version](./versions.md) with **File > Tag a version**.

## Right-click menus

Right-click a table, several selected tables, a group, a note, a line or
empty canvas to see what you can do there, with the shortcut of each action.
