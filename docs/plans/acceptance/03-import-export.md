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

## IM-08 Dump commands in the import help

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#14-import). The user docs wait for 1.0.0; this feature is the help inside the import dialog.

- [x] IM-08.1 The import dialog's Source step (IM-14.1) has a "How to get your schema" help that lists one command per source, each with the dialect it is for: `mysqldump --no-data`, `mariadb-dump --no-data`, `SHOW CREATE TABLE`, `pg_dump --schema-only`, SQL Server Management Studio's Generate Scripts (schema only), `sqlite3 <file> .schema`, `php artisan schema:dump`, `npx prisma@7 migrate diff --from-empty --to-schema prisma/schema.prisma --script` (Prisma 8 has no such command; the help names the flag of Prisma 6, and that Prisma 7 needs `datasource.url` in `prisma.config.ts`), and Rails `bin/rails db:schema:dump` (`db/schema.rb`, or `db/structure.sql` with `schema_format = :sql`); a test checks each command's text. The design preview gets the help first for the owner's look. (#961)
- [x] IM-08.2 Each command has a Copy button that puts the exact command on the clipboard and shows Copied (a test reads the clipboard). (#961)
- [x] IM-08.3 The output of each command not already covered by a fixture imports without errors, one fixture each with its table count checked: `SHOW CREATE TABLE` statements (MySQL), `php artisan schema:dump` for MySQL and for PostgreSQL (its `migrations` rows skipped and listed, IM-06.1), `prisma migrate diff --script` for MySQL and for PostgreSQL, and Rails `structure.sql` (its `schema_migrations` rows skipped and listed). The others have theirs: IM-05.5, DB-02.3, DB-10.6, DB-15.4 and IM-10.1. (#961)

## IM-09 DBML import

Phase 2, static and server mode, every dialect. Plan: [02-feature-inventory.md](../02-feature-inventory.md#14-import). DBML is read by code mode's parser in the Rust core ([05-code-mode.md](../05-code-mode.md), D15), so DBML import reads what code mode reads; the criteria name behavior, not the parser.

- [x] IM-09.1 A DBML fixture imports tables with their columns, types and params, `pk`, `not null`, `unique`, `increment`, defaults with their kind (number, `'string'`, `` `expression` ``, `true`, `false`, `null`), table settings (`headercolor` as the table color) and table and column `Note`s as comments; the import log's counts of tables, columns, relationships and indexes equal the fixture's. (#942)
- [x] IM-09.2 `Ref`s in the long form, the short form and inline (`ref: > users.id`), named or not, become relationships with their kind (`<`, `>`, `-`, `<>` as many to many), composite column lists and `delete:` and `update:` actions (RL-06, RL-07), one fixture per form. (#942)
- [x] IM-09.3 `Enum` blocks become enums with their values, and columns typed with an enum use it; names with a schema (`core.users`, `core.status`) go into that schema (DB-09), kept hidden where the dialect has no schemas (DB-09.7). (#942)
- [x] IM-09.4 `indexes { }` blocks become indexes: single and composite columns, expression parts, `[desc]`, and the settings `pk` (a composite primary key), `unique`, `name` and `type`; `checks { }` and column `check:` become checks (CO-20). (#942)
- [x] IM-09.5 A `TableGroup` becomes a group with its tables, color and note; a `Note name { '...' }` block becomes a sticky note with its text; `Records` become the table's sample rows; a `Project` block's `database_type` is detected as the dialect (IM-02.1). (#942)
- [x] IM-09.6 Constructs the diagram does not hold (`TablePartial`, `DiagramView`, `Dependency` and other Phase 5 DBML) are skipped and listed in the log with their line numbers; the rest of the file imports. (#942)
- [x] IM-09.7 DBML with a syntax error is refused with the message, line and column of the first error, and nothing is imported; a `.dbml` file opens in the import dialog by upload, by File > Open and by drop (PG-09.1). (#942)

## IM-10 Rails schema.rb import

Phase 2, static and server mode, MySQL, MariaDB, PostgreSQL and SQLite. Plan: [02-feature-inventory.md](../02-feature-inventory.md#14-import).

- [x] IM-10.1 A real `db/schema.rb` imports without errors: Mastodon's (AGPL-3.0, its license recorded next to the fixture; 123 `create_table`, 166 `add_foreign_key` and 230 `t.index` lines when checked on 2026-12-19, verify on download), and the log's counts of tables, relationships and indexes equal the counts of those lines in the fixture, the three composite primary keys counted as indexes on top. (#920)
- [x] IM-10.2 `create_table` without `id:` adds a `bigint` (`integer` on SQLite, as Rails makes it) auto increment primary key `id`; `id: :uuid` makes it a `uuid` primary key, `id: false` adds none, `primary_key: "code"` names it and `primary_key: [...]` makes a composite primary key (a hand-written fixture with each form). (#920)
- [x] IM-10.3 Column types (`string`, `text`, `integer`, `bigint`, `float`, `decimal`, `boolean`, `date`, `datetime`, `time`, `binary`, `json`, `jsonb`, `uuid`) map to the diagram dialect's types through one table in the importer, with `limit:`, `precision:`, `scale:`, `null: false`, `default:` (and `default: -> { "..." }` as an expression default), `array: true` and `comment:`; a test covers every row of the table for every dialect. (#920)
- [x] IM-10.4 `t.timestamps` adds `created_at` and `updated_at` (`datetime`, not null); `t.references` and `t.belongs_to` add a `<name>_id` `bigint` (`integer` on SQLite) column with an index unless `index: false`, and `foreign_key: true` (or `foreign_key: { to_table: ... }`) adds a relationship to the referenced table's primary key, the table name made plural as Rails does for regular nouns. (#920)
- [x] IM-10.5 `add_foreign_key` becomes a relationship with `column:`, `primary_key:`, `on_delete:` and `on_update:`; `t.index` and `add_index` become indexes with `unique:`, `name:`, `order:` and expression parts; `create_enum` and `t.enum ..., enum_type:` become enums. (#920)
- [x] IM-10.6 These are skipped and listed in the log with their line numbers: `polymorphic: true` references (their `_id` and `_type` columns import, no relationship is made), index `where:` conditions and `opclass:` (the index imports without them), `enable_extension`, `create_view`, `create_function`, `execute` and any method the importer does not know. (#920)
- [x] IM-10.7 A file starting with `ActiveRecord::Schema` is detected as Rails (IM-02.1), PostgreSQL when it enables an extension or uses a PostgreSQL-only type, MySQL when a table has MySQL `options:` or `charset:`, otherwise the open diagram's dialect; Ruby it cannot read (a `do` without its `end`) is refused with the line and column. (#920)

## IM-11 Our JSON format import

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#14-import). Phase 1 detects the format (IM-02.1) and imports a file into an empty diagram as it was exported (EX-06.1); this feature imports a full snapshot into a diagram that already has objects.

- [x] IM-11.1 Importing a `.dbts.json` into a diagram with tables adds its tables, enums, groups, sticky notes and relationships with new ids (none equal to an id in the open diagram), every group keeping its members and every relationship its ends; a test checks ids and references after the import. (#901)
- [x] IM-11.2 Name clashes (IM-03.1) cover groups and enums too: Keep both renames the imported ones as it renames tables and updates the columns that use a renamed enum; Override replaces the existing group or enum. (#901)
- [x] IM-11.3 The imported objects keep their own layout: every table, group, sticky note and line waypoint moves by one offset, so their positions relative to each other are unchanged, and the block is placed as CV-06 says. (#901)
- [x] IM-11.4 A file in another dialect has its types converted to the open diagram's dialect as a dialect change does (DB-14), and each type that could not convert exactly is listed in the log; the file's name, dialect and diagram settings are not applied. (#901)
- [x] IM-11.5 A file of every older format version (one fixture each) imports after its upgrade; a file of a newer version is refused with a message naming both versions, and an invalid file with its first error and its JSON path. (#901)

## IM-12 Quick tools pages

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#14-import), routes: [11-ui-architecture.md](../11-ui-architecture.md#routes).

- [x] IM-12.1 The app has `/tools/sql-to-diagram` and `/tools/dbml-to-diagram` in both builds (`/app/tools/...` on GitHub Pages, and without signing in on a server); loading either address directly shows its page. Each has a text area, a dialect choice (Auto-detect, MySQL, MariaDB, PostgreSQL, SQL Server, SQLite) and a Create diagram button. The design preview gets the pages first for the owner's look. (#975)
- [x] IM-12.2 While text is entered, the page shows the import log's counts and its warnings and skipped statements with line numbers (IM-04.1), read in the browser by the core; text that cannot be read shows its error with line and column, and Create diagram stays disabled. (#975)
- [x] IM-12.3 Create diagram makes a new diagram in the chosen or detected dialect with the import applied and laid out (CV-05.2) and opens it in the editor: a local diagram in browser storage in static mode (PG-08), a draft until saved in server mode, as a `#ddl=` link opens one (PG-04). (#975)
- [x] IM-12.4 The diagram list in static mode and the dashboard in server mode have a Tools link to `/tools`, which lists SQL to diagram, DBML to diagram and the SQL formatter (TL-01) with a line on each; each tools page has its own page title and description. (#975)

## IM-13 Imported foreign keys link to existing tables

Phase 2, static and server mode, every import source. Plan: [02-feature-inventory.md](../02-feature-inventory.md#14-import).

- [x] IM-13.1 A foreign key in the import to a table that is not in the import but is on the canvas (same name, same schema) becomes a relationship to that table's referenced columns, and the log lists it as linked to an existing table; one fixture each for SQL, DBML `Ref` and Rails `add_foreign_key`, imported into a diagram holding `users (id)`. (SQL in #901, Rails in #920, DBML in #942)
- [x] IM-13.2 When neither the import nor the canvas has the referenced table or column, no relationship is made, the column still imports, and the log lists the foreign key with its line and the missing name. (#901)
- [x] IM-13.3 When the import also has the referenced table, the foreign key points to the imported one: with Keep both to its renamed copy, with Override to the overriding table (IM-03.1). (#901)
- [x] IM-13.4 Undoing the import (IM-03.3) removes the links to existing tables with it, and the existing tables are unchanged. (#901)

## IM-14 Multi-step import dialog

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#14-import). It grows from the Phase 1 import dialog (`features/canvas-ui/import-dialog/`), which both canvases render; behavior tests run the same steps on both pages. The design preview gets the dialog first for the owner's look.

- [x] IM-14.1 The import dialog has three steps, Source, Options and Review, with a step indicator naming the current one; Source offers paste, upload and GitHub (IM-16), and Next is disabled while the source is empty. (#961)
- [x] IM-14.2 Next on Source reads the input; a read error keeps the dialog on Source with the message, line and column (or IM-06.2's size message). (#961)
- [x] IM-14.3 Options shows the detected format and dialect with their overrides (IM-02.1) and, only when there are name clashes, the clash list and choice (IM-03.1); changing a format or dialect reads the input again. (#961)
- [x] IM-14.4 Review shows the counts, warnings and skipped statements with their lines (IM-04.1) and the Import button, which applies the import and closes the dialog. (#961)
- [x] IM-14.5 Back returns to the previous step with every choice kept (text, file, GitHub address, format, dialect, clash choice); changing the input on Source reads it again on Next, and closing the dialog at any step discards the reading. (#961)
- [x] IM-14.6 A file dropped on the editor (IM-01.2) or opened with File > Open as an import opens the dialog on Options with the file already read; focus moves to the first control of each step. (#961)

## IM-16 Import from GitHub

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#30-our-additions) (the GitHub source of IM-01, which is Phase 1). Files are fetched by the browser in both modes; tests answer GitHub's addresses with fixtures, so CI makes no request to GitHub.

- [x] IM-16.1 The GitHub source takes a repository address (`https://github.com/<owner>/<repository>`, with `/tree/<branch>` optional), a file address (`/blob/<branch>/<path>`) or a `raw.githubusercontent.com` address; anything else shows "Enter a GitHub repository or file address" and fetches nothing. (#961)
- [x] IM-16.2 For a repository address the dialog looks for `db/schema.rb`, `db/structure.sql`, `database/schema/mysql-schema.sql` and `database/schema/pgsql-schema.sql` on the branch (the default branch, through `HEAD`, when none is named): one found is read, several found are listed to pick one, none found gives a message naming the four paths. (#961)
- [x] IM-16.3 Files are fetched from `raw.githubusercontent.com` without signing in and without the GitHub API (which allows 60 requests an hour without a token); in server mode the request goes from the browser, never through the app's server (a test checks the hosts the page requests). (#961)
- [x] IM-16.4 A fetched file is read as an uploaded one: format and dialect detection (IM-02.1) and the size limit (IM-06.2, checked from the response's length before its body is read when GitHub sends one); the Review step names the repository, branch and path. (#961)
- [x] IM-16.5 A missing repository or file, a refused or rate-limited request, and no network each show their own message, and the dialog stays on Source. (#961)

Later: private repositories, through a GitHub connection (Phase 5, PG-15). Opening a `#gh=` link reads through this source (PG-04).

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

## EX-03 Laravel migrations

Phase 2, static and server mode: the core writes the zip in the browser. Plan: [02-feature-inventory.md](../02-feature-inventory.md#15-export). The files are written for the diagram's dialect and proven on that dialect's database.

- [x] EX-03.1 Laravel migrations downloads `<diagram>-laravel-migrations.zip` holding one file per table, `database/migrations/<Y_m_d_His>_create_<table>_table.php`, each an anonymous class (`return new class extends Migration`) whose `up()` calls `Schema::create` and whose `down()` calls `Schema::dropIfExists`; the timestamps start at the export time, one second apart, so every table comes after the tables its foreign keys reference (a test with a fixed clock checks the names and their order). (#887)
- [x] EX-03.2 Each column uses the Blueprint method for its type from one table in the core (for example `id()` for a `bigint` unsigned auto increment primary key named `id`, `timestamps()` for nullable `created_at` and `updated_at`, `foreignId(...)->constrained(...)` for a `bigint` unsigned foreign key to an `id`), with its length, precision, unsigned, nullable, default, auto increment and comment; every type of each dialect's catalog has a case in a unit test, and a type with no Blueprint method is written with `rawColumn` in the column's place, with a comment naming the type. (#887)
- [x] EX-03.3 Composite primary keys, unique constraints and indexes keep their names and column order; foreign keys keep their names and `ON DELETE` and `ON UPDATE` actions (RL-06, RL-07) in their table's file, and foreign keys in a cycle go into a last `<Y_m_d_His>_add_foreign_keys.php` migration whose `down()` drops them; checks (CO-20) and PostgreSQL enum types are written with `DB::statement`; each migration turns foreign key checks off at the start of `up()` and `down()` and on again at the end, as the dialog's note says. Where a database refuses the written form, the file differs: on SQLite checks and the keys of a cycle stand in the table itself, and MySQL and MariaDB get no `SET NULL` on a column that is never null, with a comment. (#887)
- [x] EX-03.4 The online shop fixture in each dialect (MySQL, MariaDB, PostgreSQL, SQL Server, SQLite) and a fixture with a foreign key cycle, a composite primary key and a type without a Blueprint method give their golden zip contents byte for byte. (#887, SQL Server's in #982)
- [x] EX-03.5 In CI the golden files run with `php artisan migrate` in a Laravel 13 app on the database of their dialect (the versions in EX-02.2's config list and the Phase 2 dialects'), and `php artisan migrate:rollback` afterwards leaves no table; the schema the migrations made, dumped and imported again (IM-05), has the fixture's tables, columns, keys, indexes and relationships, apart from Laravel's `migrations` table. (#887)
- [x] EX-03.6 A selection or a group exports only its tables (EX-01.2); a foreign key to a table outside the scope is left out and named in a comment at the top of its table's file. (#887)

## EX-04 Laravel Blueprint

Phase 2, static and server mode: the core writes the file in the browser. Plan: [02-feature-inventory.md](../02-feature-inventory.md#15-export). Blueprint's draft format was checked against its source (`ModelLexer.php`, `meta: table`, `id: false`, `timestamps: false`) on 2026-12-19.

- [x] EX-04.1 Laravel Blueprint downloads `draft.yaml` with one entry under `models:` per table, named in Laravel's model form (singular, in StudlyCase: `order_items` gives `OrderItem`); a table whose name is not its model name's plural gets `meta: table: <name>`. (#937)
- [x] EX-04.2 Columns are written as Blueprint column definitions with their type, length, precision and modifiers (`nullable`, `unique`, `unsigned`, `index`, `default:`, `foreign:`); a table without an `id` primary key gets `id: false` and a table without both `created_at` and `updated_at` gets `timestamps: false`, so Blueprint adds no column the diagram lacks. (#937)
- [x] EX-04.3 Each relationship becomes a `relationships:` entry on both models: `belongsTo` on the foreign key's side, `hasMany` or `hasOne` (one to one) on the other. (#937)
- [x] EX-04.4 What the draft format cannot express (for example composite primary keys, checks and expression indexes) is listed in comments at the top of the file, one line per object; the online shop fixture in each dialect gives its golden `draft.yaml` byte for byte. (#937, SQL Server's in #982)
- [x] EX-04.5 In CI each golden file runs with `php artisan blueprint:build` (Blueprint 2, pinned in the config list of EX-03.5) and then `php artisan migrate` in the Laravel 13 app of EX-03.5 on its dialect's database, without errors; the tables and columns the migrations made, dumped and imported again, are the fixture's apart from the objects the file's comments list. (#937)
- [x] EX-04.6 A selection or a group exports only its tables' models (EX-01.2); a relationship to a table outside the scope is left out of both models and its foreign key column stays as a plain column. (#937)

## EX-05 AdonisJS migrations

Phase 2, static and server mode: the core writes the zip in the browser. Plan: [02-feature-inventory.md](../02-feature-inventory.md#15-export). AdonisJS 6 and 7 are the maintained majors (5 reached its end of life on 2023-02-20; checked on endoflife.date, 2026-12-19); both use Lucid's `BaseSchema` over Knex.

- [x] EX-05.1 AdonisJS migrations downloads `<diagram>-adonis-migrations.zip` holding one file per table, `database/migrations/<timestamp>_create_<table>_table.ts` (the timestamp in the form `node ace make:migration` writes, verify), each `export default class extends BaseSchema` (imported from `@adonisjs/lucid/schema`) with `protected tableName`, an `up()` calling `this.schema.createTable` and a `down()` calling `this.schema.dropTable`; tables come after the tables their foreign keys reference, and foreign keys in a cycle go into a last `add_foreign_keys` migration. (#1039)
- [x] EX-05.2 The AdonisJS version option offers AdonisJS 7 (the default) and AdonisJS 6, on both pages (the design preview had AdonisJS 5 and 4 until the owner approved the change, 2026-12-24); each version gives the files its `make:migration` stub writes. (#1039)
- [x] EX-05.3 Each column uses the Knex schema builder method for its type from one table in the core (`increments` or `bigIncrements` for auto increment primary keys, `string` with its length, `decimal` with precision and scale, `enu` with `useNative` and `enumName` for PostgreSQL enum types, `specificType` for a type with no method), with `notNullable` or `nullable`, `defaultTo` (expression defaults through `this.raw`), `unsigned`, `comment`, `primary`, `unique`, `index` and `references(...).inTable(...)` with `onDelete` and `onUpdate`; every type of each dialect's catalog has a case in a unit test. (#1039)
- [x] EX-05.4 The online shop fixture in each dialect and the cycle fixture of EX-03.4 give their golden zip contents byte for byte for each version. (#1039)
- [x] EX-05.5 In CI each version's golden files run with `node ace migration:run` in an AdonisJS app of that version (pinned in the config list of EX-03.5, on the Node of `.nvmrc`) on their dialect's database, and `node ace migration:rollback --batch=0` afterwards leaves no table; the schema they made, dumped and imported again, has the fixture's tables, columns, keys, indexes and relationships, apart from the `adonis_schema` and `adonis_schema_versions` tables. (#1039)
- [x] EX-05.6 A selection or a group exports only its tables (EX-01.2); a foreign key to a table outside the scope is left out and named in a comment at the top of its table's file. (#1039)

## EX-09 Data dictionary PDF

Phase 2, static and server mode: the browser renders the PDF ([04-decisions.md](../04-decisions.md#d3-rust-backend-building-blocks), Image and PDF export). Plan: [02-feature-inventory.md](../02-feature-inventory.md#15-export). The PDF's pages and look are DC-05's; this feature is its place in the export dialog.

- [x] EX-09.1 Data dictionary (PDF), under the dialog's docs formats, downloads `<diagram>-data-dictionary.pdf` as `application/pdf` (the file starts with `%PDF-`) with the pages DC-05 defines; the format has no options and the dialog says "This format has no options." (#1023)
- [x] EX-09.2 The scope applies (EX-01.2): with a selection or a group, a test extracts the PDF's text and finds every table in the scope and no other table. (#1023)
- [x] EX-09.3 The PDF is written in the browser in both modes: no request leaves the page while it is written (a test checks the hosts the page requests), in server mode as in static mode. (#1023)

## EX-10 Markdown for AI

Phase 2, static and server mode: the core writes the file in the browser. Plan: [02-feature-inventory.md](../02-feature-inventory.md#15-export). AI-10 (Phase 4) reuses the same writer.

- [x] EX-10.1 Markdown for AI downloads `<diagram>-for-ai.md` as `text/markdown`: a first heading with the diagram's name and dialect, then the sections Tables, Relationships, Enums, Groups and Notes in that order, each left out when it would be empty. (#882)
- [x] EX-10.2 Each table has a heading with its name (with its schema when it has one, DB-09) and its comment, a Markdown table of its columns (name, type with its params, nullable, default, key as `PK`, `UK` or `FK -> <table>.<column>`, comment), then its indexes and checks as list lines; pipes and line breaks in names, comments and defaults are escaped, so a Markdown parser reads every row (a test parses the golden files and counts each table's rows). (#882)
- [x] EX-10.3 Each relationship is one line, such as `orders.user_id -> users.id (many to one, on delete cascade)`, with its name when it has one; each enum lists its values in order, each group its tables, and each sticky note gives its text. (#882)
- [x] EX-10.4 The order is stable and the layout never shows: tables by schema then name, columns in table order, relationships by their from table and column; moving tables or changing colors gives the same bytes, and the online shop fixture in each dialect gives its golden file byte for byte. (#882)
- [x] EX-10.5 A selection or a group exports only its tables (EX-01.2), the relationships between them, the enums their columns use and the groups holding one of them (listing only those tables); a foreign key to a table outside the scope keeps its `FK -> <table>.<column>` mark with "(not in this export)". (#882)

Later: instructions for the AI, the token estimate, copying with Alt/Option+K and reading the AI's reply back (Phase 4, AI-10).

## EX-11 Export dialog formats

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#15-export). The list is the design preview's (`export-formats.ts`, rendered by the export dialog in `features/canvas-ui/export-dialog/`, which both canvases use); behavior tests run the same steps on both pages.

- [x] EX-11.1 The dialog lists, with their descriptions: SQL (MySQL, MariaDB, PostgreSQL, SQL Server, SQLite), Image (WebP, PNG, JPG, SVG), Code (DBML, JSON, Laravel migrations, Laravel Blueprint, AdonisJS migrations) and Docs (Markdown for AI, Data dictionary (PDF)); a test reads the list on both pages. (#1039)
- [x] EX-11.2 In the editor every listed format downloads its file with the name the dialog shows and its media type, and no format says "... export is not available yet"; the DBML file is CM-10's. (#1078)
- [x] EX-11.3 A SQL format in a dialect other than the diagram's says "This diagram is <dialect>. Switch its dialect to export <format>." in place of Download; every other format exports a diagram of any dialect. (#1039)
- [x] EX-11.4 Every listed format but the images, SVG and the PDF (which the browser renders) is written by an exporter in one of the core's registries (`CORE_EXPORTERS`, or `FILE_EXPORTERS` for `export.wasm`), and the core's `hello` lists each as `export:<format>`; a test checks that every such entry in `export-formats.ts` has one. (#1078)

Later: Prisma, Django, Rails, TypeORM and Drizzle exports (Phase 5, more framework exports in [03-feature-scope.md](../03-feature-scope.md)).

## EX-12 Schema issue detection

Phase 1.

- [x] EX-12.1 After every change the core reports every error and warning listed in the data model's validation section, each with its object id. (#546)
- [x] EX-12.2 The Issues panel lists them; clicking one locates the object; tables with issues show a badge. (#546)
- [x] EX-12.3 The status bar shows the issue count and the export dialog exports a diagram with issues as it is; issues never block editing or saving. (#546)
- [x] EX-12.4 The core also reports the design preview's three warnings, with its messages: a column named `<name>_id` that is not a primary key and has no relationship, when a table named `<name>`, `<name>s`, `<name>es` or `<name>` with a final `y` as `ies` (the same table for `parent_id`) has a primary key column ("`<table>.<column>` looks like a foreign key but has no relationship"); a foreign key column with no index that starts with it, not a primary key and not unique ("... is a foreign key without an index"); a one-to-one relationship whose `from` column is not a primary key or unique ("... is one-to-one but not unique") (added 2026-12-12, #615). (#630)
- [x] EX-12.5 The Issues panel offers the design preview's one-click fixes: Add an id primary key (a table without a primary key; `uuid` on PostgreSQL, elsewhere the id template's counting whole number, `int unsigned` on MySQL and MariaDB), Link to `<table>.<column>` (the first warning of EX-12.4), Add an index, and Make it unique; each is one undoable change, and the issue goes away (added 2026-12-12, #615). (#630)

## DC-01 Docs view per diagram

Phase 2, static and server mode: static mode has the local docs view only, server mode's docs follow the diagram's visibility (DC-06). Plan: [02-feature-inventory.md](../02-feature-inventory.md#16-docs-data-dictionary), routes: [11-ui-architecture.md](../11-ui-architecture.md#routes). A new screen: the design preview gets the docs view first for the owner's look.

- [x] DC-01.1 `/d/<id>/docs` opens a read-only docs view of the diagram in both builds: its name, dialect, and table, column and relationship counts, then every table by group (tables without a group last; by schema first when the diagram has schemas, DB-09) with the first line of its comment, each linking to its page (DC-02); a test finds no input, no editable field and no Save in the view. (#1023)
- [x] DC-01.2 The overview lists each enum with its values in order and the columns that use it, each column linking to its row on its table's page (DC-04.2); the section is left out when the diagram has no enum. (#1023)
- [x] DC-01.3 Opened from the editor (DC-07), the docs view shows the open document with its unsaved changes, in the same tab and the same core session: a test renames a column, opens the docs before saving and finds the new name; Back to diagram returns to the editor at the same viewport with the change still unsaved. (#1023)
- [x] DC-01.4 Opened on its own (a new tab or a pasted link), the docs view shows the saved document: in static mode the diagram in browser storage, without the read-only banner or tab takeover of PG-08.6 in either tab; in server mode the document as last saved, and an open docs page shows a save made in the editor without a reload, as SH-03's embeds update. (#1023)
- [x] DC-01.5 In static mode, a docs link to a diagram this browser does not hold says "This diagram is not in this browser." with Open file (PG-09) and a link to the diagram list. (#1023)
- [x] DC-01.6 With the 2,000-table fixture, the overview opens and a search (DC-03.1) answers within the `docs` budgets of `performance-budgets.json` in the CI performance job, with no main-thread task over 50 ms (CR-02.2's rule). (#1023)

## DC-02 One page per table

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#16-docs-data-dictionary).

- [x] DC-02.1 A table's page is `/d/<id>/docs/<table>`, or `/d/<id>/docs/<schema>/<table>` for a table in a schema (DB-09), names percent-encoded; it shows the table's name, schema, group and comment, then a columns table in the table's column order: name, type with its params, nullable, default, key (`PK`, `UK`, `FK`), attributes (auto increment, unsigned, identity and the others the dialect has) and comment. (#1023)
- [x] DC-02.2 Under the columns come Indexes (name, columns in order with expression parts as text, unique, method) and Checks (name, expression, and the column for a column check, CO-20), each left out when the table has none. (#1023)
- [x] DC-02.3 Relationships come in two lists: References (this table's foreign keys as `columns -> table.columns`, with the kind, its name and on delete and on update) and Referenced by (the other tables' foreign keys to this one); every entry links to the other table's page at its column (DC-04.2). (#1023)
- [x] DC-02.4 An enum column's row lists the enum's values; comments keep their line breaks and show as plain text, so a comment holding `<script>` or Markdown shows those characters and nothing runs or renders. (#1023)
- [x] DC-02.5 A table page whose table is not in the diagram (renamed or deleted since the link was made) says "No table named `<table>` in this diagram." with the search open (DC-03.1) and a link to the overview. (#1023)

## DC-03 Search and follow foreign keys

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#16-docs-data-dictionary).

- [x] DC-03.1 In the docs view, Ctrl/Cmd+K and the search button in its header open a search over table and column names, results grouped Tables and Columns with each column's table beside it; Enter on a table opens its page, on a column its table page at the column (DC-04.2). The editor's command palette is not on the docs routes. (#1023)
- [x] DC-03.2 Matching ignores case and finds the text anywhere in a name; exact names come first, then names that start with the text, then the rest by name; a query that matches nothing says "Nothing matches." (#1023)
- [x] DC-03.3 A foreign key column's key cell links to the referenced column on its table's page; each page and column visit is a browser history entry, so Back returns to the page before and its scroll position. (#1023)

## DC-04 Copy a link to a column

Phase 2, static and server mode; in static mode the link opens in the browser that holds the diagram (DC-01.5), in server mode for anyone who can view it (DC-06). Plan: [02-feature-inventory.md](../02-feature-inventory.md#16-docs-data-dictionary). CO-16 copies the same link from the editor.

- [x] DC-04.1 Each column row in the docs view has a Copy link button, shown on hover and on keyboard focus, that copies `<app url>/d/<id>/docs/<table path>#column-<column>` (the column name percent-encoded) to the clipboard and says "Link copied"; a table's heading has the same button for its page's link. (#1023)
- [x] DC-04.2 Opening a column link scrolls that column's row into view and highlights it until the next click (a test checks the row's highlight attribute and that the row is in the viewport); a column name the table does not have opens the page at the top with "No column named `<column>` in `<table>`." (#1023)

## DC-05 Data dictionary PDF

Phase 2, static and server mode: the browser writes the PDF ([04-decisions.md](../04-decisions.md#d3-rust-backend-building-blocks), Image and PDF export). Plan: [02-feature-inventory.md](../02-feature-inventory.md#16-docs-data-dictionary). This feature owns the PDF's pages and look; its place in the export dialog, file name and scope are EX-09's.

- [x] DC-05.1 Download PDF in the docs view's header gives the file EX-09.1 gives for the whole diagram: A4 portrait, a cover page (diagram name, dialect, export date, table, column and relationship counts), a contents page listing each table with its page number, then each table starting on a new page; for the online shop fixture the page count is the table count plus two. (#1023)
- [x] DC-05.2 Each table's pages have what its docs page shows (DC-02): comment, columns table, indexes, checks, references and referenced by; a columns table that runs onto the next page repeats its header row; a test extracts the text of the online shop fixture's PDF and finds each column's name, type and comment on its table's pages. (#1023)
- [x] DC-05.3 Text stays text with its fonts embedded: names and comments with accented letters (`café`, `ñandú`) extract unchanged, and every font in the file is embedded (a test reads the font dictionaries); contents entries and foreign key cells are links to the target table's page (a test reads the link annotations). (#1023)
- [x] DC-05.4 The PDF writer is its own chunk, loaded only when a PDF is asked for: the app's bundle stays within PF-03.1's budget, and a test finds no request for the chunk before Download PDF. (#1023)
- [x] DC-05.5 Writing the 500-table fixture's PDF finishes within the `pdf` budget of `performance-budgets.json` in the CI performance job, with no main-thread task over 50 ms (CR-02.2's rule). (#1023)

## DC-06 Public and private docs

Phase 2, server mode; static mode has no visibility and no embeds (DC-06.4). Plan: [02-feature-inventory.md](../02-feature-inventory.md#16-docs-data-dictionary), visibility: SH-01, embeds: SH-03. The embed route and its headers are SH-03's; this feature adds the docs form.

- [x] DC-06.1 A public diagram's docs (SH-01) open signed out at `/s/<share id>/docs` and its table pages (`/s/<share id>/docs/<table path>`), read-only; Back to diagram goes to the shared view (SH-01.5), and Copy link (DC-04.1) there copies the `/s/<share id>/docs/` form of the link. (#1023)
- [x] DC-06.2 `/d/<id>/docs` answers as the editor does, public or private (D21 in `04-decisions.md`): signed out, the docs link goes to sign in and back to the same docs page afterwards; a signed-in user without access gets the 404 page, and the API the docs view reads answers 404, as for another user's private diagram (SV-06). (#1023)
- [x] DC-06.3 For a public diagram, Share > Embed (SH-03) offers Docs beside Canvas, giving an iframe snippet for `/embed/<share id>/docs`: the docs view without the app's top bar, sent with SH-03's embed headers, so a test loads it in an iframe on another origin and opens a table page and the search inside it. (#1023)
- [x] DC-06.4 A private diagram's docs embed says "This diagram is not shared." and its API answers 404, and Share > Embed is disabled with SH-02.1's "Make the diagram public to share it."; in static mode the docs view has no Share and no Embed. (#1023)

Later: per-diagram roles (view, comment, edit, admin) and user groups deciding who reads private docs (Phase 3, TM-03 and TM-04); docs that update live while another person edits (Phase 3, RT-04).

## DC-07 Open the docs from the editor

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#16-docs-data-dictionary). The design preview gets the Docs button and the menu items first for the owner's look.

- [x] DC-07.1 A Docs button in the top bar, beside the view switch, and View > Docs in the menu bar open `/d/<id>/docs` in the same tab (DC-01.3); the docs view's Back to diagram returns to the editor. (#1023)
- [x] DC-07.2 Right-clicking a table on the canvas shows View docs in its menu, which opens that table's page (DC-02.1). (#1023)
- [x] DC-07.3 A table page's Show on canvas opens the editor with the table selected and located (CV-08's highlight). (#1023)

## TL-01 SQL formatter

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#28-tools), formatter: [04-decisions.md](../04-decisions.md#d3-rust-backend-building-blocks) (SQL formatting).

- [x] TL-01.1 The app has `/tools/sql-formatter` in both builds, without signing in: an input text area, the formatted output beside it and a dialect choice (MySQL, MariaDB, PostgreSQL, SQL Server, SQLite); the core formats in the browser and no request goes to a server (a test checks the hosts the page requests). The design preview gets the page first for the owner's look. (#975)
- [x] TL-01.2 Options: indent of 2, 4 or 8 spaces or tabs; style (standard, or tabular with keywords in their own column); keyword, data type, function and identifier case, each as written, upper or lower; AND and OR before or after the line break; width (the longest bracketed expression kept on one line); blank lines between statements and spaces around operators; the semicolon at the end of the last line or on a line of its own. Each option and each value has a fixture whose expected output the formatter gives byte for byte, and the options are remembered in the app settings. (#975)
- [x] TL-01.3 Each dialect has a fixture of its own syntax with the expected output: MySQL backtick names, MariaDB `/*M!` comments, PostgreSQL `$$` strings and `::` casts, SQL Server bracket names and `GO` lines, SQLite `AUTOINCREMENT`. (#975)
- [x] TL-01.4 Formatting never changes the SQL: for every fixture and every IM-05.5 dump, the output has the same tokens as the input apart from whitespace and the case of keywords, types, functions and unquoted identifiers; comments, quoted names and strings are kept exactly; formatting the output again gives the same text. (#975)
- [x] TL-01.5 Input that cannot be split into tokens (an unclosed string or comment) shows the error with line and column and no output; input over the size limit (IM-06.2) is refused before formatting. (#975)
- [x] TL-01.6 Copy puts the output on the clipboard; "Turn this into a diagram" opens SQL to diagram (IM-12.1) with the formatted text and the dialect filled in. (#975)
