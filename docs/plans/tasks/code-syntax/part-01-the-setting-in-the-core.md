# Part 1: The setting in the core

## Goal

The core writes a new relationship where the setting says.

## Read first

1. This plan's README.
2. CM-13 and CM-14 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`).
3. Settings in `docs/plans/06-data-model.md`.
4. The files the Code section names.

## Known facts

- `crates/dbtablesketch-core/src/dbml/edits/relationships.rs` already knows the three forms, and `MovedRelationships` moves one from a column to a `Ref`; the other direction is new.
- `write_dbml(&schema)` in `crates/dbtablesketch-core/src/dbml/write_dbml.rs` has no settings; its callers are `code_mode/text_sync.rs`, `code_requests.rs` and `export/dbml_exporter.rs`.
- `CURRENT_FORMAT_VERSION` is 7.

## Code

Files: `crates/dbtablesketch-core/src/model/diagram.rs`, `crates/dbtablesketch-core/src/file_format/upgrade_steps/`, `packages/file-format/` (schema and fixtures), `crates/dbtablesketch-core/src/dbml/write_dbml.rs`, `crates/dbtablesketch-core/src/dbml/edits/`, `crates/dbtablesketch-core/src/code_mode/`.

1. **`code_relationships`** (`separate`, `in_column`) in `Settings`, with an upgrade step, fixtures and the generated types.
2. **One function** that says whether a relationship fits in a column (one column on each side; no name, color, note or action), used by the writer and the edits.
3. **The writer** puts `ref: > users.id` last in the column's settings, on the many side with the sign turned when needed, `?` included.
4. **The edits** do it for a new relationship; one that is there keeps its form, and moves to a `Ref` when it stops fitting.

## Steps

1. `git pull` on `feat/code-syntax`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CM-13.2, CM-13.3 and CM-13.5 have Rust tests over every fixture in both forms.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- With `separate` no golden file changed.
- Tick this part in README Status and rewrite README Handoff.
