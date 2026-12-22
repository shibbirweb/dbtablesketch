# Part 2: Columns

## Goal

Every type of each dialect's catalog is a Blueprint column with its length, precision, unsigned, nullable, default, auto increment and comment (EX-03.2).

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/acceptance/03-import-export.md`, EX-03.2 (`grep -n`).
3. The files the Code section names.

## Known facts

- The catalogs hold 39 types for MySQL, 43 for MariaDB, 59 for PostgreSQL (all but the serials also as arrays) and 14 for SQLite; `bun ~/prefetch/dbtablesketch/laravel-migrations/list-types.ts <repository>` prints them.
- Laravel 13.49.0's source is in `~/prefetch/dbtablesketch/laravel-migrations/laravel-source/`. Read there what a method makes; some are not what their name says:
  - `string($column)` without a length is `varchar(255)`, also with `null`, so PostgreSQL's plain `varchar` needs `rawColumn`. `char` is the same.
  - `float($column, $precision = 53)` is a double on MySQL and PostgreSQL; with 24 it is `float` and `real`. `decimal` always writes both numbers (8 and 2 by default).
  - `boolean` is `tinyint(1)` on MySQL and SQLite; `json` and `jsonb` are `json` on MySQL and `text` on SQLite; `uuid` is `char(36)` on MySQL, and `uuid` on MariaDB (`MariaDbGrammar.php`); `year` is an integer outside MySQL; `enum` on PostgreSQL is a `varchar` with a check, not a type.
  - `geometry($column, $subtype, $srid)` makes `point` and the like on MySQL; `vector($column, $dimensions)` exists; `binary($column, $length, $fixed)` makes `varbinary` and `binary` on MySQL only with a length, `blob` without.
  - `rawColumn($column, $definition)`: the definition is the type; `nullable()`, `default()` and `comment()` work on it as on any column.
- `default($value)` quotes texts and numbers (`'0'`) and turns booleans into `'1'` and `'0'`; `DB::raw('...')` is written as it is; `null` writes nothing. `useCurrent()` writes `CURRENT_TIMESTAMP` with the column's precision on date and time types.
- A column is `not null` unless `nullable()`. On SQLite `autoIncrement` writes `primary key autoincrement`; on MySQL and PostgreSQL it writes `primary key` too, unless the table has a `primary()` command.
- `unsigned()` works on any MySQL column, a decimal too.

## Code

Files: `ts-core/export/laravel/php-text.ts`, `laravel-columns.ts` and `laravel-column-types.ts` with tests; `crates/dbtablesketch-core/src/export/laravel/` `mod.rs`, `php_text.rs`, `columns.rs`, `column_types.rs`; new shared fixture `packages/core-protocol/fixtures/export-files/laravel-columns.json` and its line in the README; this README. Nothing is registered as an exporter yet.

1. **PHP text.** `phpText(text)`: a single-quoted PHP string, `\` and `'` escaped, everything else as it is. `phpValue` for numbers (as JavaScript writes them, exponents too), `true`, `false`, `null`, and a list of texts `['a', 'b']`.
2. **One table of types**, a list of entries by dialect and type name, never a growing match. An entry gives the method's call from the column's name and params, or nothing, which means `rawColumn`. A method is taken only when Laravel makes the same type with the same params; on SQLite when it makes a type of the same affinity (D7). The table for MySQL is MariaDB's too, but for the types MariaDB has alone and `uuid`.
   - MySQL: `tinyint` to `bigint` as `tinyInteger` to `bigInteger`, `int` as `integer`; `tinyint(1)` and `boolean` as `boolean`; an integer with another display width by its method, the width left out; `varchar(n)`, `char(n)`, the four texts; `decimal(p, s)`; `float` with 24, `double`; `binary(n)` and `varbinary(n)`; `blob` as `binary`; `enum` and `set` with their values; `date`, `dateTime`, `timestamp`, `time` with their precision; `year`; `json`; `geometry` and its kinds; `vector(n)`. Raw: `bit`, the other blobs, `xmltype`, `inet4` and whatever else has none.
   - PostgreSQL: `smallint`, `integer`, `bigint`, `decimal(p, s)`, `real` as `float` with 24, `double precision`, `varchar(n)`, `char(n)`, `text`, `date`, `time`, `timetz`, `timestamp`, `timestamptz` (`timestampTz`) with precision, `boolean`, `uuid`, `json`, `jsonb`, `bytea` as `binary`, `inet` as `ipAddress`, `macaddr` as `macAddress`, `tsvector`, `vector(n)`. Every array, a named enum (its name with its schema, quoted as `postgresql-dialect.ts` quotes) and all others raw.
   - SQLite: `integer`, `int`, `bigint`, `real`, `double`, `float`, `text`, `varchar(n)`, `blob` as `binary`, `numeric`, `decimal`, `date`, `datetime`, `boolean` where the affinity stays; any other name raw, as typed.
   The raw definition is the type as the dialect's SQL writer writes it: use `columnType` of its `SqlDialect`, not a second writer.
3. **The column's line** `columnStatement(table, column, dialect)`: `$table->integer('quantity')->unsigned()->nullable()->default(0)->comment('...');`, the modifiers in that order. A raw one has ` // <type> has no Blueprint method` at its end (EX-03.2).
   - Counting: `id()` for a column named `id` that is the whole primary key and `bigint`, unsigned on MySQL and MariaDB, any counting `integer` key on SQLite (D8); `bigIncrements('x')`, `increments`, `mediumIncrements`, `smallIncrements`, `tinyIncrements` where they make the same type; else the method with `->autoIncrement()`. A counting column that is not the whole key: `->autoIncrement()` and the key as part 3 writes it, which Laravel then leaves to `primary()`.
   - The serial types of PostgreSQL are the increments of their size.
   - `unsigned()` only on MySQL and MariaDB; an unsigned integer by its own method (`unsignedInteger`), a decimal with `->unsigned()`.
   - Default: a text and a number by value, a boolean as `true` or `false`, `null` not written, `CURRENT_TIMESTAMP` on a date and time type of the same precision as `->useCurrent()`, any other expression as `->default(DB::raw('...'))` in the form the dialect's SQL writer gives (MySQL's and SQLite's parentheses).
   - `unique` and `primary_key` are part 3's: they have names and may be of several columns.
   - `comment` with its line breaks inside the quotes; SQLite has none, so there it is a `// ` line above, one per line.
4. **`timestamps()` and `foreignId()`**: `timestampsStatement(table, dialect)` gives `$table->timestamps();` with the places of the two columns when `created_at` and `updated_at` stand one after the other, both `timestamp` without precision (`datetime` on SQLite), nullable, without default, comment or checks. `isForeignIdColumn(column, dialect)`: a `bigint`, unsigned on MySQL and MariaDB, that does not count; part 3 writes `foreignId` when the key fits `constrained`.
5. **Checks of SQLite** (D5): `columnStatement` takes a list of check clauses; with any, the column is raw and its definition ends with them. Laravel writes `not null` and the default after the definition, which SQLite takes in any order: prove it once with `sqlite3`.
6. **The fixture**: for each dialect every catalog type (without params, with its default params, an array on PostgreSQL) and the special cases of point 3, each a column and its line. TypeScript writes it with `WRITE_EXPORT_FILES_FIXTURES=1`, Rust reads it. A test lists the catalog and fails when a type has no case (EX-03.2).
7. **Against Laravel itself**, on this Mac, once and not in CI (part 4 does that): `composer create-project laravel/laravel` of version 13 in `~/prefetch/dbtablesketch/laravel-migrations/app`, a migration with every line of the fixture for SQLite, and `php artisan migrate` on it; for MySQL, MariaDB and PostgreSQL `php artisan migrate --pretend` or the grammar called from `php artisan tinker`, and compare the type it writes with ours. Write what differed in Handoff.
8. No CHANGELOG line.

## Steps

1. `git pull` on `feat/laravel-migrations`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust to the same bytes.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A unit test has a case for every type of each dialect's catalog, in both cores.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no existing fixture changed.
- Tick this part in README Status and rewrite README Handoff.
