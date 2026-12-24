# Part 5: Format and import

## Goal

The core formats a text without changing what it says, and imported objects join it.

## Read first

1. This plan's README and part 4's Handoff.
2. CM-08 to CM-10 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The SQL formatter runs in `import.wasm` and is asked for as a job (`sql_format/`, `takeSqlFormatRequest`): the pattern for a job in another module.
- `#dbml=` links and `.dbml` files make a diagram through `import.parse` and `import.apply`, which keep no text today.
- `dbmlSync` (250 ms) fails by the runner: one edit of 2,000 tables took at most 148 ms in part 2's CI run, 213 and 250 in two runs of part 4 and 323 in a third, where the SQL import, which nobody changed, took 1,365 ms instead of 929. By that measure the edit itself is about 10% slower than in part 2.
- `dbml.wasm` has about 7,400 bytes of its budget left and all four modules 1,808,109 of 2,000,000: the formatter shares the writer's pieces; a raise goes by D11's rule, with the numbers in Handoff.

## Code

Files: `crates/dbtablesketch-core/src/dbml/format_dbml.rs` (new), `code_mode/`, `import/`, `protocol/`, `apps/web/src/lib/core/`.

1. **`dbml.format`**: two spaces a level, settings and refs spaced as the writer does, at most one blank line between blocks, every comment and token kept in order, `'''` texts untouched inside. Refused while the text has errors.
2. **Imports into a diagram** (CM-09.1) reach the text through part 4's edits; a test for each format on a diagram with comments.
3. **A DBML text opened as a new diagram** (CM-09.2) is kept as `dbml_text` exactly, Phase 5 blocks included; DBML imported into a diagram with objects joins as other imports do.
4. **Export and back** (CM-10.3) for every fixture.
5. **Tests**: over every fixture, formatting changes no reading, twice equals once, and the writer's output stays as it is.
6. **An edit of the code, faster**: measure where the time of a typed edit goes on 2,000 tables (parsing, mapping, errors, keeping ids, comparing) and take out what an edit of one block does not need, for example by parsing and mapping only the blocks whose text changed. The result must equal a full reading: a seeded test compares both. When the slowest runner still passes 250 ms, `dbmlSync` becomes 300, the most CM-03.6 allows, and no more; write both numbers in Handoff.

## Steps

1. `git pull` on `feat/code-mode`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CM-08.1, CM-09.1, CM-09.2 and CM-10.3 have their tests.
- A typed edit of 2,000 tables is faster than part 4's in the same CI run's terms (its time divided by the SQL import's), or Handoff says what was tried.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Formatting changes no byte inside a string or a comment but its indentation.
- Tick this part in README Status and rewrite README Handoff.
