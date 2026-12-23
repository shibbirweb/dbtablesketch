# Part 1: Models and columns

## Goal

A diagram becomes a `draft.yaml` with a model per table and each column as Blueprint reads it (EX-04.1, EX-04.2).

## Read first

1. This plan's README.
2. EX-04 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `ModelLexer.php` reads a draft: `models:` holds a model by name, each key in it a column but for `meta`, `id`, `timestamps`, `timestampstz`, `softdeletes`, `softdeletestz`, `relationships` and `indexes`. A definition is split at spaces outside quotes; each word is a type (`$dataTypes`) or a modifier (`$modifiers`), its value after the first `:`, and what stands after a second `:` is lost.
- Without `id: false` Blueprint adds `$table->id()`; without `timestamps: false` it adds `timestamps()`. A definition without a type is a `string`.
- `MigrationGenerator.php` writes the methods: a default is quoted unless it is `null`, a boolean's or a number's on a numeric type; `addslashes` goes over it. It has no expression as a default but `useCurrent` and `useCurrentOnUpdate`, no charset for an enum's values, and drops a number in parentheses on whole numbers.
- A model's table is `Str::snake(Str::pluralStudly(name))`; `Str::plural` and `Str::singular` are Doctrine's inflector with Laravel's uncountable words.
- `export/laravel/laravel-column-types.ts` (`column_types.rs`) says which Blueprint method (the class of the migrations) makes each catalog type, and `laravel-columns.ts` how a default is written. Laravel Blueprint's draft has fewer methods than the class.
- The Rails import has English plurals and singulars (`import/rails/rails-plurals.ts`, `rails-singulars.ts`); Rails' rules and Doctrine's differ in places.
- The format's name in the protocol is `laravel_blueprint`, in the dialog `laravelBlueprint`; `FRAMEWORK_EXPORTERS` and `FRAMEWORK_EXPORT_FORMATS` (`export/mod.rs`) list the framework exporters.

## Code

Files: new `ts-core/export/blueprint/` `blueprint-exporter.ts`, `model-names.ts`, `blueprint-columns.ts`, `yaml-text.ts` with tests, and `crates/dbtablesketch-core/src/export/blueprint/` with their twins; `export/index.ts` and `export/mod.rs`; the capability lists the tests hold; a shared fixture `packages/core-protocol/fixtures/export-files/blueprint-columns.json`; this README.

1. **Names** (EX-04.1): `modelNameOf(tableName)` is the singular of the last word in StudlyCase: `order_items` gives `OrderItem`. Rules for regular nouns as a short list, tested against what `Str::singular` and `Str::plural` give for every table of the fixtures (write the expected words from Doctrine's rules, not from ours). `meta: table: <name>` by D3. Two tables with one model name (`user` and `users`, or the same name in two schemas) get a number at the end of the second and their table. A name that is no PHP class name (a digit first, a reserved word such as `class`, `list`) gets a word in front. PostgreSQL's schema stands in `meta: table` as `schema.table` when Laravel's grammar takes it; read there.
2. **YAML:** our own small writer for what a draft needs: keys, plain and quoted scalars, two levels. A text is quoted whenever YAML could read it as something else (`yes`, `null`, `1.0`, a leading `*`, `: `, ` #`), and symfony/yaml's rules decide.
3. **Columns** (EX-04.2): one table from the migrations' method to Blueprint's word, only where Blueprint then makes the same call; the attributes after `:` (length, precision and scale, the values of an enum). Modifiers `unsigned`, `nullable`, `unique`, `default:`, `autoIncrement`, `useCurrent`, `useCurrentOnUpdate`, `collation:`, `comment:`, `primary`. A key named `id` that Laravel's `id()` makes is `id: id`; a `uuid` key is `id: uuid primary`; a key with another name has `id: false` and stands as its column with `primary`.
4. **What cannot be said** goes to a list the exporter keeps, `{ table, what }`, for part 2's comments: a type Blueprint has no word for (written as the nearest that holds its values, never left out), a default that is an expression or holds a `:`, a quote or a space Blueprint would break, an array, a generated column, a comment it would cut. Try each against the lexer's own code, read closely, and keep a test per case.
5. **`id: false`** when there is no `id` key; **`timestamps`:** left out when both `created_at` and `updated_at` are there and are what `timestamps()` makes on this dialect, else `timestamps: false` with the columns as they are (one alone, or of another type). `deleted_at` stays a plain column.
6. **The exporter:** format `laravel_blueprint`, one file named `draft.yaml`, media type `application/yaml`, behind `framework-exports`, its tables in the order of `table-order` (D4). SQL Server gives the message Laravel's exporter gives today (D2).
7. **Tests**, titles by criterion, both cores: EX-04.1 the names; EX-04.2 every catalog type of each dialect with its word or its reason, written to the fixture and read by hand once against Blueprint's source; each modifier; the two `false` lines.

## Steps

1. `git pull` on `feat/laravel-blueprint`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every catalog type of the four dialects has its word or its reason in the fixture.
- Both cores give the same text.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the Laravel migrations' golden files did not change.
- Tick this part in README Status and rewrite README Handoff.
