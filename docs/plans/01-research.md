# 01 - Research summary

Status: draft (2026-11-29)

## Goal

Build a self-hostable, open source web app for designing database schemas as
entity-relationship diagrams, by drawing on a canvas or by writing DBML code.

## Feature inventory

The full feature list (about 230 features with IDs, plus a shortcut table) is
in [02-feature-inventory.md](02-feature-inventory.md). Feature areas: canvas,
tables, columns, data types, indexes, relationships, table groups, sticky
notes, selection and undo, panels and shortcuts, diagram management,
no-account playground, import (SQL DDL, DBML, Rails, JSON, GitHub), export
(SQL, Laravel, Blueprint, Adonis, JSON, images, SVG), docs (data dictionary),
version history, sharing and embeds, teams and permissions, real-time
collaboration, discussions, proposed-change review, AI assistant, REST API,
MCP server, template gallery, SQL formatter, accounts. Code mode (DBML) is in
[05-code-mode.md](05-code-mode.md).

## License notes

- Our license is AGPL-3.0 (D1). Code from other AGPL-3.0 projects may be
  reused, keeping their copyright notices and crediting them.
- Closed-source products are researched from public information only.
  Matching features is fine; copying branding, UI assets, copy text or
  template content is not.
- Templates: build the template gallery from open source projects'
  published schemas and check each project's license.

## Where we stand out

- Fully self-hostable with accounts, teams and real-time collaboration, all
  free with no plan limits.
- Two ways to design the same diagram: canvas editing and DBML code mode,
  synced both ways.
- Single Rust binary and Docker image with SQLite by default, Postgres
  optional; a static mode that runs entirely in the browser.
- Features many tools lack: on delete / on update actions, SQLite, schemas,
  check constraints, version diff to migration, many-to-many helper, dark
  mode (see the inventory's "Our additions" section).
- Credential-free schema import: the user runs one read-only query on their
  own database and pastes the result, so no connection credentials are ever
  stored. SQL DDL import too.
- Exports for frameworks: Laravel migrations first, then others.
