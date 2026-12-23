# Part 1: Exports of many files

## Goal

An exporter can give several files; the `export` request answers with one zip of them. Tables can be put in the order their foreign keys need.

## Read first

1. This plan's README.
2. `docs/plans/09-core-interface.md`, Export (`grep -n`).
3. The files the Code section names.

## Known facts

- `ExportOutput` is `{ filename, mime, text }` in both cores (`ts-core/export/exporter.ts`, `crates/dbtablesketch-core/src/export/mod.rs`); `export_request` ignores its `CoreEnvironment`, which has `now_milliseconds()`. The TypeScript core's clock: look at how `ts-core` stamps `updated_at`.
- The answer of `export` stays `{ filename, mime, bytes }`; the editor downloads whatever bytes come.
- The shared export fixtures hold `text`; a zip needs another form there.

## Code

Files: `ts-core/export/exporter.ts`, `requests/export-requests.ts`, every exporter that gives a text, new `export/zip-file.ts` and `export/table-order.ts` with tests; `crates/dbtablesketch-core/src/export/` `mod.rs`, `export_requests.rs`, the exporters, new `zip_file.rs` and `table_order.rs`; new shared fixtures `packages/core-protocol/fixtures/export-files/` with a README; `docs/plans/09-core-interface.md`; this README.

1. `ExportOutput` gets `content`: a text, or a list of `{ path, text }` (Rust: an enum). The exporters of today give a text and change in nothing else. `ExportInput` gets `exportedAt` (Rust `exported_at`), milliseconds since 1970 from the core's clock.
2. `zip-file.ts` and `zip_file.rs`: `zipOf(files, time) -> bytes`. The zip format's local headers, central directory and end record; method 0 (stored); CRC-32 with a table built once; the UTF-8 name flag; the DOS date and time of `exportedAt` in UTC, held between 1980 and 2107; no extra fields. Paths use `/`, in the order given. An empty list gives an empty zip.
3. The request turns a list into a zip, `application/zip`. The file name is the exporter's.
4. `table-order.ts` and `table_order.rs`: `tablesByDependency(document)` gives the tables so that each comes after the ones its foreign keys name, and the foreign keys that cannot be kept so. Rules, so that both cores agree: among the tables that are free, the one first in the document goes first; a foreign key to the table itself is never late; when no table is free, take the first remaining one in the document and mark its foreign keys to remaining tables as late. Many to many is no foreign key. Linear in tables and relationships (a queue ordered by place, not a search on every step).
5. Fixtures: `export-files/zip.json` (files, time and the bytes as base64) and `table-order.json` (small documents and the expected order and late keys: a chain, a self reference, a cycle of two, one of three with a table outside it, two cycles, no relationship), written by the TypeScript tests with `WRITE_EXPORT_FILES_FIXTURES=1`, read by Rust.
6. Tests: `unzip -t` and `unzip -p` read the zip (Vitest, skipped with a reason where `unzip` is missing); names in other scripts; 2,000 tables in one chain end well under a second in TypeScript and Rust.
7. `09-core-interface.md`: how several files travel. No CHANGELOG line.

## Steps

1. `git pull` on `feat/laravel-migrations`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust to the same bytes.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Both cores give the same zip bytes and the same order on every fixture.
- Every export that exists gives the bytes it gave.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no existing fixture changed.
- Tick this part in README Status and rewrite README Handoff.
