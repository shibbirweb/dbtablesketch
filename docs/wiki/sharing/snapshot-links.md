---
title: Snapshot links
description: Share a copy of a diagram without an account, from this site or from a server's playground.
---

A snapshot link shares a copy of a diagram as it is at that moment, with
changes you have not saved. It works without an account. What you change
afterwards is not in it: make a new link for that.

It is for diagrams that are kept in your browser, on this site or in a
server's playground. A diagram saved on a server has a
[public link](./public-link.md), which follows your changes.

## On this site

Click **Share** at the top of the editor and copy the link.

Whoever opens it gets the copy as a new diagram of their own. It is not saved
until they save it.

**The diagram is in the link itself**, packed into the part after the `#`,
which browsers do not send to a server. So nothing is stored anywhere, the link
does not expire, and you cannot take it back. Everyone who has the link can read
the diagram.

The link gets long, and some programs cut long links. If it does not open, the
app says that part of it may be missing. A diagram that is too large for a link
offers **Save as**: send the file instead.

## In a server's playground

1. Open the diagram at `/draw` and click **Share**.
2. Click **Create snapshot link**.
3. Click **Copy**.

Here the server keeps the copy, so the link is short. Whoever opens it can look
at the diagram, with the date it was taken. **Open a copy** makes it a new
diagram of their own.

You cannot change or delete a snapshot, so do not put anything in it that must
stay secret. From one network, 30 links can be made in an hour.

### How long a link works

It works for as long as the server keeps the copy. The server's admin can turn
on [**Snapshot links expire**](../self-hosting/accounts-and-settings.md#instance-settings).
A link then stops working 30 days after it was made if nobody opens it, and
otherwise a year after it was last opened. An expired link does not come back.
