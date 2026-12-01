---
title: The canvas
description: Moving around the diagram canvas in DBTableSketch, zooming, fitting the diagram in view, snapping to the grid, fullscreen, and how large diagrams are drawn.
---

The canvas in the middle of the editor shows your diagram's tables and the
lines between them, on a dot grid. It has no edges: you can move as far as
you like in any direction.

## Move around

- **Drag empty space** to move the view. With the **Pan** tool (the hand at
  the bottom right, or press `H`) dragging anywhere moves the view; press
  `V` for the **Select** tool again.
- **Hold Space** and drag to move the view from any tool, even over a table.
  The pointer turns into a hand while Space is held.
- **Scroll with two fingers** on a trackpad to move the view.

## Zoom

- **Pinch** on a trackpad, or hold **Ctrl** (Cmd on a Mac) and scroll, to
  zoom around the pointer. A mouse wheel zooms too.
- Press `=` to zoom in and `-` to zoom out in fixed steps, or use the `+`
  and `-` buttons at the bottom right. The percentage between them shows the
  zoom; click it to go back to 100%.
- Zoom goes from 10% to 200%.
- **Fit to view** (the frame button, or `Shift` + `1`) shows the whole
  diagram with some space around it.

As you zoom out, tables are drawn with less detail so large diagrams stay
smooth: below 50% only their key columns are shown (the table shrinks to
them), and below 25% only their names. The lines between tables stay drawn at every zoom, also to
tables outside the view.

## Large diagrams

Only the part of the diagram you are looking at, and a margin around it, is
drawn, so a diagram with thousands of tables opens and moves quickly. When
many tables come into view at once, they appear in batches and a note at
the top says how many are drawn so far; the rest of the editor keeps
working meanwhile.

## Snap to grid and fullscreen

- Tables snap to the grid when you move or resize them. Turn this off with
  **View > Turn off snap to grid** (or the `...` button at the bottom
  right); the choice is remembered.
- **View > Fullscreen** fills the screen with the editor, and choosing it
  again leaves fullscreen. Browsers without fullscreen support do not show
  it.

## Panels

The Tables and Inspector panels are on the left (Ctrl/Cmd + Shift + `\`
shows or hides them), and the Issues panel is on the right. See
[Tables](./tables.md) and [Columns](./columns.md) for what you can do with
tables and their columns.
