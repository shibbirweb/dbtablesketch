# Part 2: From text to diagram

## Goal

An edit of the text changes the open diagram as one undo step, fast on 2,000 tables, and a broken text changes nothing.

## Read first

1. This plan's README and part 1's Handoff.
2. CM-03 and CM-05 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`), Code mode in `docs/plans/09-core-interface.md`, the Handoff of `docs/plans/archive/dbml-parser/README.md`.
3. The files the Code section names.

## Known facts

- The request and event types exist and nothing answers them (`request_types.rs`, `event_types.rs`, `UNANSWERED_REQUESTS` in `tests/request_payloads.rs`). They may change: nobody uses them yet.
- `import-worker.ts` runs `dbml.wasm` for imports and is replaced when a parse fails hard or passes its time limit; `ImportModuleHost` is how the core worker asks it, one request at a time.
- `map_to_schema`, `diagnose` and `keep_known_objects` are the reader; they need the previous schema and a source of new ids. `dbml_layout.rs` places the notes and groups of an import, `import.apply` its tables.
- `examples/dbml_speed.rs` measures the parser alone; the budget (never above 300 ms) is for the whole way from the request to its answer in Chrome, with the documents crossing between two modules.
- `dbml.wasm` has about 2,300 bytes of its budget left: code mode's side of it (the kept text, the ids, later the edits and the formatter) is new use, so its budget may rise, with the numbers in Handoff and D11's rule (size on CI plus 5%). Keep the writer out of it when `core.wasm` can write the text.
- `Diagram.dbml_text` is there since part 1 and nothing changes it. `packages/file-format/fixtures/valid/dbml-text.dbts.json` holds a text that reads to its own schema; `blogDbmlText` in `conformance/documents.ts` does not, so its check needs another text once an open compares the two.
- Undo steps hold patches of the document: the text of a 2,000 table diagram is about 1.4 MB, so a step should hold the text's changes, not two whole texts.
- An older app or server cannot save a version 7 document; nothing to do here, the CHANGELOG says it.

## Code

Files: `crates/dbtablesketch-core/src/` (`code_mode/` new, `session/`, `protocol/`), `crates/dbtablesketch-wasm/src/`, `apps/web/src/lib/core/`, `performance-budgets.json`, `apps/web/tests/performance/`, `docs/plans/09-core-interface.md`.

1. **Where it runs**: the text and its last good reading live with `dbml.wasm`; the core sends it the schema when that changed otherwise. Measure first what a 2,000 table schema costs to send as compact JSON and choose the worker by it: the import worker is replaced at a crash and busy during an import, so keep what is needed to start again in the core. Write the choice into the interface doc and Decisions.
2. **`dbml.get`** gives the text (the kept one, or the writer's while `dbml_text` is null), its revision and its errors.
3. **`dbml.edit`** takes the changes and `editor_revision`, reads the whole text again and answers with the document's revision, or the errors. A good text becomes one change of the document with one undo step, by the ids `keep_known_objects` gives; undo brings the text back with it. A text that reads to the same schema (a comment, a blank line) makes no undo step but is kept and marks the diagram unsaved. A broken one leaves the document as it is, and the text is still kept.
4. **New objects** get places near what they belong to and never on top of a table that is there; the rest does not move.
5. **`Project`** (CM-03.8): name and note are the diagram's; another `database_type` gives the notice of the criterion.
6. **On open** (CM-03.7) a kept text that reads to another schema, compared by name, is written again, with a warning event. Without `dbml.wasm` it is left as it is (D4).
7. **`dbmlSync`** (CM-03.6): the performance spec with the generated text, and the budget from the worst CI measurement plus about 10%.

## Steps

1. `git pull` on `feat/code-mode`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `dbml.edit` has tests in the Rust core and through the real modules, and the `dbmlSync` budget is measured in CI.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `core.wasm` holds no parser.
- A crash of the DBML module loses neither text nor diagram.
- Tick this part in README Status and rewrite README Handoff.
