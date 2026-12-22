# Part 1: The online shop in each dialect

## Goal

The online shop is a shared diagram in four dialects, which this format's golden files use and the framework exports (EX-03 to EX-05) will too.

## Read first

1. This plan's README.
2. `packages/core-protocol/fixtures/auto-layout/README.md`.
3. The files the Code section names.

## Known facts

- `packages/core-protocol/fixtures/auto-layout/online-shop-whole-units.json` holds the design preview's online shop as `document`: 17 tables, 14 relationships, 6 groups, 3 enums, 3 notes, no checks and no schemas.
- `dialect.change` in the TypeScript core converts a diagram (`ts-core/dialect-conversion/`); its tests' helper is `dialect-change-session.ts`.
- Every file in `packages/file-format/fixtures/valid/` is read by many tests, so the new files do not go there.

## Code

Files: new folder `packages/core-protocol/fixtures/online-shop/` with `postgresql.dbts.json`, `mysql.dbts.json`, `mariadb.dbts.json`, `sqlite.dbts.json` and `README.md`; new `apps/web/src/lib/core/ts-core/online-shop-fixtures.test.ts`; new `crates/dbtablesketch-core/tests/online_shop_fixtures.rs`; this README.

1. The test builds each file: take `document` of the auto layout fixture, check which dialect it has, open it in the TypeScript core, send `dialect.change` for the other three, and serialize with `{ format: "dbtablesketch" }`. `WRITE_ONLINE_SHOP_FIXTURES=1` writes the files, otherwise the test compares them byte for byte. Look at `auto-layout-fixtures.test.ts` for the pattern.
2. The conversion makes new ids where it adds a check (SQLite's enums) or an enum. Replace each id the source document does not have by a fixed one made from its place (`00000000-0000-7000-8000-000000000001` and so on, in the order they appear), so the files are the same on every run. `updated_at` and the like: set them to the source's values.
3. Each file passes the file format's JSON Schema: use the validator the file format tests use.
4. Rust: a test opens each file in the Rust core, checks the dialect and the counts above, and that `validate` has no `unknown_type` and no foreign key type issue. SQLite has more checks (one per enum column) and no enums: count them.
5. `README.md`: what the files are, where they come from, how to write them again, which tests read them.
6. No CHANGELOG line.

## Steps

1. `git pull` on `feat/markdown-for-ai`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The four files are there, both tests pass, and a second run with `WRITE_ONLINE_SHOP_FIXTURES=1` changes nothing.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no existing fixture changed.
- Tick this part in README Status and rewrite README Handoff.
