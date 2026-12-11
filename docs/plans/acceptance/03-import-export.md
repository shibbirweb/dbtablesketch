# Acceptance: Import and export (IM, EX, DC, TL)

Plan: [02-feature-inventory.md](../02-feature-inventory.md), messages:
[09-core-interface.md](../09-core-interface.md#import), data:
[06-data-model.md](../06-data-model.md). Rules: [README.md](README.md).

Phase 1 covers MySQL and PostgreSQL; other dialects and formats add criteria
in Phase 2.

## IM-01 Import entry and sources

Phase 1 (paste and upload; GitHub source in Phase 2).

- [x] IM-01.1 File > Import opens the import dialog with two sources: paste text and upload a file.
- [x] IM-01.2 A file dropped on the open editor goes to the import dialog with the file preloaded.

## IM-02 Format detection

Phase 1.

- [x] IM-02.1 The format (our JSON, SQL) and the SQL dialect are detected and shown; the user can override both before importing.

## IM-03 Name clashes and undo

Phase 1.

- [x] IM-03.1 When imported tables share names with existing ones, the dialog lists them and offers Keep both (imported tables renamed) or Override existing.
- [x] IM-03.2 Import only adds or overrides; tables not in the import are never removed. (#359)
- [x] IM-03.3 The whole import is one undo step. (#359)

## IM-04 Import log

Phase 1.

- [x] IM-04.1 Before applying, the dialog shows counts (tables, columns, relationships, indexes) and every warning and skipped statement with its line number.

## IM-05 SQL DDL import

Phase 1 (MySQL and PostgreSQL).

- [x] IM-05.1 `CREATE TABLE` imports tables with columns, types and params, nullability, defaults (with their kind), primary keys, unique constraints and indexes. (#359)
- [x] IM-05.2 Foreign keys (inline, table constraints and `ALTER TABLE`) become relationships with on delete and on update (RL-06, RL-07). (#359)
- [x] IM-05.3 Table and column comments import (MySQL `COMMENT`, PostgreSQL `COMMENT ON TABLE` and `COMMENT ON COLUMN`). (#359)
- [x] IM-05.4 MySQL `ENUM` and `SET` values, PostgreSQL `CREATE TYPE ... AS ENUM` and arrays import. (#359)
- [x] IM-05.5 Real dumps import without errors: `mysqldump --no-data` and `pg_dump --schema-only` fixtures of at least three open source schemas each, every fixture under an AGPL-compatible license recorded next to it (for example Sakila and Pagila, verify). (#361)
- [x] IM-05.6 Imported tables are placed by the built-in import layout as one block next to the existing tables, never at the origin. (The Auto layout command, CV-05, and placement for every source, CV-06, come in Phase 2.) (#359)

## IM-06 Skipped statements and size limit

Phase 1.

- [x] IM-06.1 Views, triggers, functions, procedures and `INSERT` statements are skipped and listed in the log. (#359)
- [x] IM-06.2 Inputs over the size limit (10 MB in Phase 1) are refused with a message before parsing. (#359)

## IM-07 Importer edge cases

Phase 1.

- [x] IM-07.1 These import correctly (one fixture each): `USING BTREE` indexes, `AUTO_INCREMENT` on indexed columns, duplicate foreign keys (imported once), composite foreign keys, PostgreSQL `CHECK` constraints, multi-element array defaults, quoted identifiers with spaces. (#359)

## EX-01 Export dialog with scope first

Phase 1.

- [x] EX-01.1 File > Export asks for the scope first (whole diagram, selected objects, a group), then the format, then its options.
- [x] EX-01.2 Every format respects the scope; relationships to tables outside the scope are left out of SQL.

## EX-02 SQL DDL export

Phase 1 (MySQL and PostgreSQL).

- [x] EX-02.1 Export writes one `CREATE TABLE` per table with columns, primary keys, unique constraints, checks, indexes and comments, and foreign keys as `ALTER TABLE` statements at the end. (#359)
- [x] EX-02.2 The output runs without errors in CI (service containers) on MySQL 8.4 LTS and on the oldest and newest supported PostgreSQL majors (15 and 19, checked 2026-12-06); the versions live in one config list.
- [x] EX-02.3 Exporting and importing again gives the same schema (round trip test on the fixtures). (#359)

## EX-06 JSON export

Phase 1.

- [x] EX-06.1 JSON export writes the full `.dbts.json` document (schema, groups, notes, colors, layout); importing it gives an identical diagram. (#359)

## EX-07 Image export

Phase 1.

- [x] EX-07.1 Export as WebP (default), PNG or JPG, with quality Standard or High for WebP and JPG (PNG is lossless) and scale Standard (1.25x) or Large (2x).
- [x] EX-07.2 Style Online docs uses the canvas look; Print uses a clean white background with no grid or shadows.
- [x] EX-07.3 Images over 25 megapixels or 16,384 px per edge are refused with a message suggesting a smaller scale or scope.
- [x] EX-07.4 Exports have no watermark.
- [x] EX-07.5 A whole-diagram export includes objects outside the current view and draws every table at full detail, whatever the current zoom.

## EX-08 SVG export

Phase 1.

- [x] EX-08.1 SVG export is generated in the browser with a transparent or white background, and text kept as text in the canvas's own fonts (owner, 2026-12-06: no embedded font, since the canvas uses the system fonts).

## EX-12 Schema issue detection

Phase 1.

- [x] EX-12.1 After every change the core reports every error and warning listed in the data model's validation section, each with its object id. (#546)
- [x] EX-12.2 The Issues panel lists them; clicking one locates the object; tables with issues show a badge. (#546)
- [x] EX-12.3 The status bar shows the issue count and the export dialog exports a diagram with issues as it is; issues never block editing or saving. (#546)
- [x] EX-12.4 The core also reports the design preview's three warnings, with its messages: a column named `<name>_id` that is not a primary key and has no relationship, when a table named `<name>`, `<name>s`, `<name>es` or `<name>` with a final `y` as `ies` (the same table for `parent_id`) has a primary key column ("`<table>.<column>` looks like a foreign key but has no relationship"); a foreign key column with no index that starts with it, not a primary key and not unique ("... is a foreign key without an index"); a one-to-one relationship whose `from` column is not a primary key or unique ("... is one-to-one but not unique") (added 2026-12-12, #615). (#630)
- [x] EX-12.5 The Issues panel offers the design preview's one-click fixes: Add an id primary key (a table without a primary key), Link to `<table>.<column>` (the first warning of EX-12.4), Add an index, and Make it unique; each is one undoable change, and the issue goes away (added 2026-12-12, #615). (#630)
