---
title: Documentation of a diagram
description: Read a diagram as documentation, with a page for each table, search, links to a single column and a PDF to print or send.
---

Every diagram has documentation, made from the diagram itself: an overview,
and a page for each table. There is nothing to write apart from your
[comments](./columns.md#comments), and nothing to update.

## Open it

- Choose **Docs** in the top bar, or **View > Docs**.
- Or right-click a table on the canvas and choose **View docs** to go to its
  page.

It shows the diagram as it is now, with changes that you have not saved.
**Back to diagram** returns to the editor. Nothing can be changed in the docs.

## What it has

**The overview** has the diagram's name and description, its database, and
the tables by schema and group, each with the first line of its comment.
Below them are the enums with their values and the columns that use them.

**The page of a table** has:

- its comment, schema and group
- the columns, with type, default, keys and comment
- indexes and checks
- **References**: the tables it points to
- **Referenced by**: the tables that point to it

Click a table or column name in these lists to go there. **FK** beside a
column leads to the column it points to.

Comments are shown as plain text with their line breaks. Markdown and HTML in
them are not turned into formatting.

## Search

Choose **Search**, or press Ctrl+K (Cmd+K on a Mac), and type a part of a
table's or column's name. The arrow keys choose, and Enter opens. The search
looks at names, not at comments.

## Link to a table or a column

Point at the name of a table or at a column and click **Copy link**. The link
opens the page, scrolls to the column and marks it.

In the editor, the `...` menu of a column in the Tables list has **Copy link
to column** for the same link.

Links use names. After you rename a table or column, its old links do not find
it any more; the page says so.

Who can open a link:

- **On this site**, only you, in the browser that has the diagram. Any other
  browser says that the diagram is not there.
- **On your own server**, everyone who can open the diagram. If the diagram is
  [public](../sharing/public-link.md), the shared page has its own **Docs**,
  and links copied there work without signing in. The docs can also be
  [embedded](../sharing/embeds.md) in another page.

## Back to the canvas

**Show on canvas**, beside the name of a table and of each column, opens the
diagram with it selected and in the middle of the view.

## Download as PDF

**Download PDF** makes one file of the whole diagram: a cover, a table of
contents, and then the tables, each starting on a new page. The names of
tables are links in the file too.

For only some tables or one group, use **File > Export > Data dictionary
(PDF)**. See [Export](./export.md#data-dictionary-pdf).

The file is written in your browser and sent nowhere.

**Which letters it can show**: Latin letters with their accents, Vietnamese,
Greek and Cyrillic. Letters of other scripts, such as Bengali, Arabic or
Chinese, are drawn as boxes, and the cover says how many there are. Text that
you copy out of the PDF still has the right letters.
