# Part 3: The migration files

## Goal

The exporter `laravel` writes the files of EX-03.1, EX-03.3, EX-03.4 and EX-03.6, byte for byte the same in both cores.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/acceptance/03-import-export.md`, EX-03 (`grep -n`).
3. The files the Code section names.

## Known facts

- The online shop in four dialects is in `packages/core-protocol/fixtures/online-shop/`; `tablesByDependency` (part 1) gives the order and the late foreign keys; `columnStatement`, `timestampsStatement` and `isForeignIdColumn` are part 2's.
- Read in Laravel 13.49.0's grammars (`~/prefetch/dbtablesketch/laravel-migrations/laravel-source/`):
  - `primary($columns, $name)` ignores the name on every database. `unique`, `index` and `foreign` take one; without it they use `<table>_<columns>_<unique|index|foreign>` in lower case, `-` and `.` as `_`, with no limit on its length.
  - `index($columns, $name, $algorithm)` writes `using <algorithm>`; `fullText` and `spatialIndex` exist (no spatial one on SQLite); `rawIndex($expression, $name)` takes any text between the parentheses, so `desc`, prefix lengths and expressions. There is no raw unique index.
  - On SQLite foreign keys stand in `create table`, without a name; the other databases get `alter table` after it. Adding one to a table that exists makes Laravel build the SQLite table again, which would lose what is only in a raw definition.
  - `Schema::disableForeignKeyConstraints()` is `SET FOREIGN_KEY_CHECKS=0`, `SET CONSTRAINTS ALL DEFERRED` and `PRAGMA foreign_keys = 0`. Migrations run in a transaction on PostgreSQL only.
  - `$table->comment('...')` is for MySQL and PostgreSQL. `Schema::create('sales.orders', ...)` takes a schema.
  - `foreignId('user_id')->constrained('users', 'id', 'name')->onDelete('cascade')`; modifiers of the column go before `constrained`.
- `php artisan migrate:rollback` runs `down()` from the last file to the first.

## Code

Files: `ts-core/export/laravel/laravel-exporter.ts`, `migration-file.ts`, `laravel-keys.ts` with tests, `laravel-hard-cases.ts`; their twins in `crates/dbtablesketch-core/src/export/laravel/`; both registries; the shared fixtures `packages/core-protocol/fixtures/export-files/laravel-<case>.json` with their README; `docs/plans/09-core-interface.md`; this README.

1. **The exporter** `laravel`: `<diagram>-laravel-migrations.zip`, a list of files; no options. The name of file `n` is `database/migrations/<Y_m_d_His>_<what>.php`, the time being the export's plus `n` seconds, in UTC (D6). In a file name everything but letters, digits and `_` becomes `_`, in lower case; a name used twice gets `_2`.
2. **The files, in order:** `create_schemas_and_types` on PostgreSQL when the diagram has schemas or enums (D12); one `create_<table>_table` per table in the order of part 1; `add_foreign_keys` when there are late keys, but not on SQLite, where a key may name a table that comes later, so late keys stay in their table's file (D13).
3. **A file:** the PHP opening, `use` lines (`Illuminate\Database\Migrations\Migration`, `...\Schema\Blueprint`, `Illuminate\Support\Facades\DB` only when used, `...\Schema`), `return new class extends Migration` with `up(): void` and `down(): void`, four spaces, as `php artisan make:migration` writes it in Laravel 13. Comments at the top: the diagram's name, and one line per foreign key to a table outside the export (EX-03.6), read from `wholeDocument`.
   Both methods start with `Schema::disableForeignKeyConstraints();` and end with `Schema::enableForeignKeyConstraints();` (EX-03.3).
4. **A table:** `Schema::create('<schema.table>', function (Blueprint $table) { ... });`: the columns in order; `timestamps()` where part 2 finds it; the key; unique keys; indexes; foreign keys; `$table->comment` (SQLite: a comment line above `Schema::create`). After it the `DB::statement` lines: checks, and indexes Blueprint cannot write.
   - Key: nothing for a counting column that is the whole key; `->primary()` on a single other column; `$table->primary(['a', 'b']);` for several.
   - Unique: `->unique()` on the column for its flag. An index of kind unique: `$table->unique(['a', 'b'], 'name');`; one with `desc`, a length, an expression or a method Laravel does not take there: `DB::statement` with the dialect's `createIndex` (MySQL: `ALTER TABLE ... ADD UNIQUE KEY`).
   - Index: `$table->index(['a', 'b'], 'name', 'hash');`, `fullText`, `spatialIndex`; with `desc`, a length or an expression `$table->rawIndex('...', 'name')`, with the method by `DB::statement` when both are there.
   - Names: a given one always; for one without, the name the SQL export generates (`index-names`), so both exports agree. On SQLite the numbered names of the SQL writer (D10 of `sqlite-dialect`): share that function instead of writing it twice.
   - Foreign keys: `foreignId('user_id')->constrained('users')` with `onDelete` and `onUpdate`, in the column's place, when the key has one column that `isForeignIdColumn` accepts, it goes to a column `id`, and the key is not late; the name as third argument when it has one. Else `$table->foreign(['a', 'b'], 'name')->references(['c', 'd'])->on('t')`. A name Laravel would make that is longer than the database takes (64 characters, 63 on PostgreSQL) is given in its shortened form. A many to many relationship is a comment, as in the SQL export.
   - Checks: `DB::statement("ALTER TABLE ... ADD CONSTRAINT ... CHECK (...)")` for each, of columns and of the table, on MySQL, MariaDB and PostgreSQL; on SQLite in the raw column (D5): a column's on it, the table's on its last column.
   - `down()`: `Schema::dropIfExists`.
5. **Enums and schemas of PostgreSQL:** `DB::statement('CREATE SCHEMA IF NOT EXISTS ...')` and `CREATE TYPE ... AS ENUM`, also for the enum columns with values of their own, as the SQL writer names them; `down()` drops the types and leaves the schemas. All SQL text comes from the dialect's `SqlDialect`, never written a second time.
6. **`add_foreign_keys`:** `Schema::table` per table with its late keys; `down()` drops them by name with `dropForeign`.
7. **Names Laravel splits** (a column with a `.`, ` as ` or `->` in its name; part 2's Handoff): such a table is written with `DB::statement` and the SQL writer's `CREATE TABLE` and indexes instead of Blueprint, with a comment that says why; its foreign keys stay in the same file. Take one into the hard cases.
8. **Sample rows** are not written, and a table without columns is a file with an empty `Schema::create`; say in Handoff what Laravel does with it.
9. **Golden files:** `laravel-online-shop-<dialect>.json` and `laravel-hard-cases-<dialect>.json`, each the list of `{ path, text }` at a fixed time. The hard cases, one diagram given to all four dialects where a type allows it: a cycle of two tables, a table that names itself, a composite key and a composite foreign key with a name, a foreign key with a very long name, unique and plain indexes with `desc`, an expression, a prefix length and a method, a type without a Blueprint method, checks named and not on columns and table, an enum in a schema, comments with quotes and line breaks, a table and a column whose names hold a quote, a space and a `$`. And one case with two tables chosen, one of them pointing outside (EX-03.6).
10. **Tests**, `EX-03.1`, `EX-03.3`, `EX-03.4`, `EX-03.6` in titles and `// AC:` lines: the golden files in both cores; names and order with a fixed clock; the zip of the `export` request holds exactly the golden files. `php -l` on every golden file (Vitest, skipped with a reason where `php` is missing).
11. `09-core-interface.md`: the format under Export details. No CHANGELOG line.

## Steps

1. `git pull` on `feat/laravel-migrations`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust to the same bytes.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The golden zips of the online shop in four dialects and of the hard cases are the same in both cores.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no existing fixture changed.
- Tick this part in README Status and rewrite README Handoff.
