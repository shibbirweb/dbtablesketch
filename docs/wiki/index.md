---
title: Introduction
description: What DBTableSketch is, what differs between this site and your own server, and where your diagrams are kept.
---

DBTableSketch is an open source tool for database diagrams (ER diagrams).
You draw tables, columns and relationships on a canvas, or write them as
code in [DBML](./editor/code-mode.md), and each side follows the other. You
can also start from a schema you already have, and export the result as SQL,
code, images or documentation.

It works with MySQL, MariaDB, PostgreSQL, SQL Server and SQLite.

## Two ways to use it

- **On this site.** [The app](https://shibbir.me/dbtablesketch/app/) runs in
  your browser. There is nothing to install and no account.
- **On your own server.** You run DBTableSketch with
  [Docker](./self-hosting/docker.md) or as a
  [single file](./self-hosting/binaries.md). People sign in, and their
  diagrams are saved on the server.

The editor is the same in both: drawing, code, import and export. This is
what differs:

|                           | This site                            | Your own server                                  |
| ------------------------- | ------------------------------------ | ------------------------------------------------ |
| Account                   | None                                 | Each person has one                              |
| Diagrams are saved        | In your browser, or in a file        | On the server                                    |
| Open them somewhere else  | Take the file with you               | Sign in from any browser                         |
| Show a diagram to someone | A link with a copy, a file, an image | Also a public link, or embedded in another page  |
| Without an account        | Everything                           | A playground that keeps diagrams in your browser |

[Getting started](./getting-started.md) covers both. Sharing has pages on
[public links](./sharing/public-link.md), [embeds](./sharing/embeds.md) and
[snapshot links](./sharing/snapshot-links.md).

## Where your diagrams are

**On this site**, a diagram stays on your computer: in the browser's own
storage, or in a file you choose. It is not uploaded. Another browser or
another computer does not see it, and clearing the browser's data for this
site deletes what is only there, so save a file of anything you want to
keep. [Your diagrams and saving](./editor/saving.md) has more.

**On your own server**, diagrams are in the server's database, on the
machine you run it on. Whoever runs the server is responsible for its
[backups](./self-hosting/backup-and-upgrade.md).

If you import a schema from GitHub, your browser asks GitHub for that file.

## Free, with every feature

Every feature is there for everyone. There are no plans and no paid tiers,
and the number of diagrams you can have is not limited. DBTableSketch is
licensed under the [AGPL-3.0](../../LICENSE).

## Still in development

These docs describe what works today. The app on this site always has the
newest changes. A server runs a release, so something described here may
reach it only with the next one: the
[release notes](https://github.com/shibbirweb/dbtablesketch/releases) say
what each release has, and the [changelog](../../CHANGELOG.md) lists every
change.

## Next steps

- [Getting started](./getting-started.md): make a first diagram, then run
  your own server.
- [The canvas](./editor/canvas.md): move around, zoom and arrange.
- [Tables](./editor/tables.md), [columns](./editor/columns.md) and
  [relationships](./editor/relationships.md): build the schema.
