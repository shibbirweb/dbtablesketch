---
title: Code mode
description: Write the schema as DBML beside the canvas, with completion, errors in plain words and formatting. Code and canvas always follow each other.
---

In code mode you write tables and relationships as text, in a language called
DBML. The diagram follows what you type, and the text follows what you
change on the canvas. [DBML](../reference/dbml.md) explains the language with
an example of every part.

## Three views

The buttons in the top bar choose what you see:

- **Canvas**: only the diagram.
- **Code**: only the code.
- **Split**: the code on the left, the canvas on the right. Drag the line
  between them to change their widths. A narrow window has no Split.

**View > Canvas view**, **Code view** and **Split view** do the same. This
browser remembers your choice.

A diagram that you drew has code too: open Code or Split to see it.

## Write your first table

1. Open a new diagram and choose **Split**.
2. Type this:

   ```dbml
   Table users {
     id bigint [pk]
     email varchar(255)
   }
   ```

3. Stop typing for a moment. The table appears on the canvas.

New tables are placed for you. Move them on the canvas as you like: where a
table stands is not part of the code, and it stays there when you go on
typing.

## Help while you type

- **Suggestions** appear for blocks, settings, types, tables and columns.
  Press Ctrl+Space to ask for them.
- **Find and replace**: Ctrl+F, or Cmd+F on a Mac.
- **Comment lines out**, or back in: Ctrl+/ or Cmd+/.
- **Fold a block** with the arrow beside its first line.
- **Tab** indents. To leave the editor with the keyboard, press Escape and
  then Tab.

[Keyboard shortcuts](./keyboard-shortcuts.md) has the whole list.

## How code and canvas follow each other

**From the code**: each pause in your typing becomes one change of the
diagram.

**From the canvas**: only the lines of what you changed are written again.
Your comments, blank lines and spacing stay everywhere else. If you delete a
table on the canvas, its block goes, with the comments in it and right above
it.

A table or column that you rename in the code keeps its place on the canvas.
If you rename it and add or remove others in the same moment, it may count as
a new one.

**Finding the other side**, in Split:

- Click a table on the canvas or in the Tables list, and the code scrolls to
  it.
- Put the cursor in a table or a `Ref` in the code, and it is selected on the
  canvas.
- Right-click a table on the canvas and choose **Show in code**. This opens
  Split if needed.

**Undo**: in the code editor, Ctrl+Z (Cmd+Z) takes back what you typed.
Outside it, it takes back the last change of the diagram, whichever side it
came from.

The code is [saved](./saving.md) with the diagram, as you wrote it.

## Errors

A mistake is underlined, and listed below the code with its line and column.
Click it in the list to go there. For example:

```text
There is no table "user". Did you mean "users"?
```

While there are errors:

- The diagram stays as it was. Everything you typed is applied together when
  the last error is gone.
- On the canvas you can move, resize and select, but not change the schema.
- **Format code** and **Copy DBML link** wait too.
- Your text is not lost: it is saved with its errors.

A **notice** is not an error. It names something that DBML allows but the
diagram does not show. The rest works as usual.

Whether the schema makes sense for the database, such as a table without a
primary key, is told in the [Issues tab](./issues.md) and not here.

## Format, download and share

At the top of the code editor:

- **Format code** (Shift+Alt+F, or Shift+Option+F on a Mac) puts the
  indentation and spaces in order. It changes no names and keeps your
  comments.
- **Download the code** saves it as a `.dbml` file, with errors too. **File >
  Export** has [the same as DBML](./export.md#dbml).
- **More code actions > Copy DBML link** copies a link that opens this code as
  a new diagram. Whoever has the link can read the code in it. If it is
  too large for a link, the app offers **Save to file** and, for a diagram kept
  in your browser, a [snapshot link](../sharing/snapshot-links.md), which holds
  more. See [Links and tools](./links-and-tools.md).

## Read-only code

In a [version](./versions.md) of the diagram, and in a diagram that you cannot
change here, the code shows **Read only**. You can still select and copy it.
