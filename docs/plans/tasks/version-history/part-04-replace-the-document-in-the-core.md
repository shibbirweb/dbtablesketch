# Part 4: Replace the document in the core

## Goal

Both cores can replace the open document with another as one undo step.

## Read first

1. This plan's README and part 3's Handoff.
2. VH-04.2 and VH-04.4 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The operations tables of `docs/plans/09-core-interface.md` (`grep -n 'dialect.change'`).
4. The files the Code section names.

## Known facts

- An operation is a type in `crates/dbtablesketch-core/src/operations/` listed in `mod.rs` and `operation_types.rs`; the wire types are generated from Rust into `packages/core-protocol/src/generated/`, and the conformance checks run on both cores.
- `ChangeRecorder::replace` swaps any place `locate` finds and undoes it, so the whole `Diagram` can be one step. Redo runs the operation again from its JSON, so the operation carries the version's text, as `objects.paste` does.
- `read_document` (`file_format/read.rs`) checks and upgrades a file; `is_read_only` says a newer app wrote it. `commit_change` stamps `meta.updated_at` and `meta.app_version`.
- The `changed` event names touched ids: the ones no longer there come as `removed`.
- `core.wasm` is 396,041 of 400,000 bytes here and 397,502 with the DBML import, so this part may add at most 2,400. Measure early; if it does not fit, make the code smaller, and if that is not enough end the part as blocked with the sizes. Leave the budgets as they are.
- The other worktree builds Rust at the same time: one `cargo` command at a time here, and `cargo clean` at the end.

## Code

Files: `operations/document_operations.rs` (new), `operations/mod.rs`, `operation_types.rs`, the TypeScript core's `operations/` twin, `packages/core-protocol` (types and conformance checks), `crates/dbtablesketch-core-harness/passing-checks.txt`, `docs/plans/09-core-interface.md`.

1. **`document.replace { json }`** (D4): reads the text with `read_document`; a problem is the failure `open` gives for it, and a file from a newer app is `unsupported` ("This version was tagged by a newer app."). Everything is taken from the version, the name and settings too, but the open document's id.
2. **Touched ids**: every id of the old and of the new document, and the diagram's; the schema counts as changed. Collected with the helper `announce_change` uses.
3. **Undo and redo** bring back the exact documents; `imports` waiting and running jobs behave as after any other edit.
4. **Tests**: a core session test `VH-04.2` (edit much, replace, compare the serialized documents but for `meta.updated_at`; undo gives the text from before; redo the version's), the same as a conformance check for both cores; `VH-04.4` with the format version fixtures, older ones through a test's upgrade steps, a newer one refused with the document as it was; events after a replacement list what went and what came; the online shop and a 2,000-table document replaced in time.
5. **The editor's side of a replacement**: check in Vitest that `CoreSession`, `DiagramIndex`, `RenderCache`, `TableDetails`, `DiagramEnums` and the dialect's catalog are right after the `changed` event of a replacement that changes the dialect and the settings. Fix what is not.

## Steps

1. `git pull` on `feat/version-history`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `document.replace` passes the same checks on both cores, and the interface doc describes it.
- `core.wasm` is within its budget with room for the DBML import, which adds about 1,460 bytes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the generated types are up to date.
- Tick this part in README Status and rewrite README Handoff.
