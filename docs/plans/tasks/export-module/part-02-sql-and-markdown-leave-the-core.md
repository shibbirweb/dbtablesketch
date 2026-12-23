# Part 2: SQL and Markdown leave the core

## Goal

SQL and Markdown for AI are written by `export.wasm` too, and `core.wasm` has room again.

## Read first

1. This plan's README and part 1's Handoff.
2. `export` in `docs/plans/09-core-interface.md`.
3. The files the Code section names.

## Known facts

- `export/export_requests.rs` checks a request and either writes the file in the core or starts the outside job. `operations/enum_casts.rs` uses `PostgreSqlDialect`, and issues, imports and the clipboard use parts of `export/` as well (`grep -rn 'export::' crates/dbtablesketch-core/src`): those stay in the core, small.
- The native core and the conformance harness have every feature and write all formats themselves; the WebAssembly core's conformance runs in its worker with the import worker beside it.
- The export dialog shows the text as a preview and asks again for each change of scope or option; a newer request makes an older answer worthless.

## Code

Files: `crates/dbtablesketch-core/src/export/` (features, `export_requests.rs`, `mod.rs`), the modules' tests, `apps/web/src/lib/core/`, `editor-export-source.ts`, the harness and conformance checks where they count.

1. **The features**: one feature, `outside-exports`' counterpart, for SQL and Markdown as for the frameworks; `core.wasm` has none, `export.wasm` all. The core still lists the formats, checks the request and refuses what it refused, with the same words.
2. **What stays**: our own file, DBML, the clipboard, and the few functions other parts of the core use, moved out of the exporters so that they do not pull them in. Say in Handoff what each step freed.
3. **The same answers**: `export` answers with the same result and the same failures as before, with `progress` and `cancel` as a job has; a request that is overtaken by a newer one is dropped before it is written, not after.
4. **Tests**: every fixture of `fixtures/export/` through the built modules, byte for byte; the checks on a read-only document, an empty scope and an unknown id; an edit made while an export waits is not in it; the size of `core.wasm`, with at least 20,000 bytes free, or Handoff says why not and what is left to move.

## Steps

1. `git pull` on `feat/export-module`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every export fixture passes through the built modules.
- `core.wasm` has room, and the number is in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no fixture changed.
- Tick this part in README Status and rewrite README Handoff.
