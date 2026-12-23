# Part 3: Refusals, files and speed

## Goal

A text with a syntax error is refused at its place, our own exports come back as they were, and a large text is read quickly (IM-09.7).

## Read first

1. This plan's README and part 2's Handoff.
2. IM-09 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `diagnose` gives syntax errors and errors of the model (no such table, a bare word as a default). IM-09.7 refuses a text with a syntax error with the first one's message, line and column.
- The DBML export and the reader round trip in Rust (`round_trip_tests.rs`); CM-10.3 asks the same through export and import.
- 2,000 tables took 243 ms in WebAssembly on a busy laptop. The import runs as a job with progress and cancel, one slice of about 20 ms a turn; the reader has no slices.
- The import limit is 10 MB (IM-06.2); a text over it is refused before reading.
- Part 2 split the import: `import/dbml_parse.rs` reads (one slice, `DbmlParse::advance`), `dbml/diagnostics/reading_log.rs` makes the log, `import/dbml_layout.rs` the layout; `dbml_importer.rs` keeps only the detection, which `core.wasm` has.
- `dbml.wasm` has 1,922 bytes left of its budget, and the refusal and the steps go into it. Find room in the module's own code first and measure early. If it does not fit, end the part as blocked with the measured size of each piece and what leaving it out would mean; leave every budget as it is and put nothing of this into `core.wasm`.
- `columns_by_reference` (`tools/tidy_layout.rs`) calls itself once per table of a chain of references: a long chain is one of the hostile texts of point 5, in this module and in `core.wasm`, which has the same function for every diagram.

## Code

Files: `import/dbml_importer.rs` and tests; `fixtures/dbml-import/`; the performance suite's import scenario; fixes in `dbml/` where a file shows a fault; this README.

1. **Refusal:** the first syntax error in the text's order as `parse_error`, with `line` and `column` in the details and in the message, as Rails and JSON give them; nothing is imported. An error of the model does not refuse the text: the object is left out and the log says so with the diagnostic's sentence.
2. **Round trip:** every fixture of `fixtures/export/` with a DBML text imports into an empty diagram with the same schema, ids and layout aside; what the diagram has and DBML cannot say is listed in one place in the test.
3. **Real files:** three published DBML files whose license lets us keep them (their license, address and commit beside them, as `mastodon/` has), with counts taken from the text by other means. If none has a license that fits, write that down and use the reader's own fixtures.
4. **Speed:** parse, map and diagnose as steps between which the job reports and can be cancelled; the time of a 1 MB text in CI's performance job with a budget from its measurements, as PF-03.1 has for SQL. The time limit of the worker must not stop a 10 MB text on a slow machine: measure, and say in Handoff what is left.
5. **Hostile texts:** 10 MB of open braces, of one name, of nested notes: an answer in time that grows with the length, no crash of the module.

## Steps

1. `git pull` on `feat/dbml-import`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A syntax error names its line and column in the native core and in `dbml.wasm`.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; every budget but the new one is unchanged.
- Tick this part in README Status and rewrite README Handoff.
