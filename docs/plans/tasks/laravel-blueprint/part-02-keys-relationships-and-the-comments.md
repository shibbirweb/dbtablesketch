# Part 2: Keys, relationships and the comments

## Goal

The draft has its foreign keys, relationships and indexes, says at its top what it leaves out, and has its golden files (EX-04.3, EX-04.4, EX-04.6).

## Read first

1. This plan's README and part 1's Handoff.
2. EX-04 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- A foreign key is `foreign:<table>.<column>` on its column, with `onDelete:` and `onUpdate:` of `cascade`, `restrict`, `null` or `no_action`; the type `id` makes `foreignId`, `uuid` `foreignUuid`, another type a `foreign()` line after it. An `onDelete` it does not know stops the build. It reads a key only over one column, and none on a column named `id`.
- For each `belongsTo` entry Blueprint looks for the column `<name>_id` (from what stands after the entry's `:`) and adds it when it is missing (D5); a column whose definition has no ` foreign` then loses its type.
- A `relationships:` entry is a kind with names separated by commas; `Model:name` gives the relationship a name of its own. A `uuid` column that ends with `_id` gets a `belongsTo` by itself.
- From part 1 (Handoff): `blueprintDraft` gives `{ text, omissions }`, each omission `{ table, what }`; they are not written to the file yet, and table comments, checks and indexes are not among them. Tables, models and columns go by the draft's names (`draftModels`, `draftColumnNames`), which differ from the diagram's now and then.
- A counting column in a key of several columns is `autoIncrement`, which is right only with the table's composite `primary` under `indexes:`; without it Laravel makes that column the whole key.
- The drafts are for the release 2.13.0 (D6): read it in `~/prefetch/dbtablesketch/laravel-blueprint/probe/vendor/laravel-shift/blueprint/`, not the `v2.x` files of the Base table. PHP and Composer run on the laptop (Herd), and part 1's scripts build a draft and compare it.
- With `indexes:` in the file Blueprint no longer strips dashes at the start of lines (`Builder.php`).
- `import.wasm` is at 806,531 of the 818,000 this plan stops at.
- `indexes:` is a list of `index`, `unique`, `primary`, `fullText` or `spatialIndex` over column names; it has no name, order, length or expression.
- `markdown-ai-exporter` and the Laravel exporter have the scope's rules (EX-01.2); `laravel-exporter` puts what it left out in a comment at a file's top.

## Code

Files: `export/blueprint/` of both cores, new `blueprint-relationships.ts` and `blueprint-comments.ts` with their twins; `export-files-fixtures.ts`; new golden files `blueprint-*.json` in `fixtures/export-files/` and its README; this README.

1. **Foreign keys:** one over one column to one column as the facts say; the type stays the one of part 1, so `foreignId` stands only for what is that type. A key over several columns, one on `id`, a second key on the same column, `SET DEFAULT`, and the keys that close a cycle in the order (D4) are left out with a comment. What MySQL and MariaDB refuse goes as `refused-by-database` has it.
2. **Relationships** (EX-04.3): `belongsTo` by D5; on the referenced model `hasMany`, or `hasOne` for a one to one, with `Model:name` where the plain name is taken twice (two keys between the same tables: `author_id` and `editor_id`). Read `ModelGenerator.php` for what each entry becomes and avoid two methods with one name in a model, also with a column of that name. A relationship drawn without a foreign key the database could have is left out with a comment.
3. **Indexes** under `indexes:`; `unique` of one column stays the modifier; a composite primary key as `primary` when Blueprint makes it with `id: false`, else a comment, as EX-04.4 names it. A name, an order, a prefix length or a method that is lost is one comment for the index.
4. **The comments** (EX-04.4): at the file's top, one line per object, in the diagram's order: `# orders: check total_positive is left out, a draft has no checks`. PostgreSQL's enum types, views of the scope, checks, expression indexes, notes of the diagram are not mentioned unless something of the schema is lost. No text of a person can end the comment's line or start a key.
5. **Scope** (EX-04.6): the relationships to a table outside it are left out of both models, the column stays without `foreign:`, with a comment. A `uuid` column named `x_id` would get its `belongsTo` from Blueprint by itself: read what the model then names, and say in Handoff what happens.
6. **Size:** build the modules after the relationships and again at the end; share what the Laravel exporter has (`keys.rs`) before writing it again.
7. **Golden files:** the online shop in the four dialects, the Laravel hard cases, and two tables of a scope; the same bytes from both cores.

## Steps

1. `git pull` on `feat/laravel-blueprint`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Blueprint 2.13.0 builds each golden file on the laptop with part 1's scripts, and `php -l` reads what it made.
- The golden files are the same from both cores, and every object the draft leaves out has its line.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the Laravel migrations' golden files did not change.
- Tick this part in README Status and rewrite README Handoff.
