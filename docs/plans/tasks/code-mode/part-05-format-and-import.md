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

## Code

Files: `crates/dbtablesketch-core/src/dbml/format_dbml.rs` (new), `code_mode/`, `import/`, `protocol/`, `apps/web/src/lib/core/`.

1. **`dbml.format`**: two spaces a level, settings and refs spaced as the writer does, at most one blank line between blocks, every comment and token kept in order, `'''` texts untouched inside. Refused while the text has errors.
2. **Imports into a diagram** (CM-09.1) reach the text through part 4's edits; a test for each format on a diagram with comments.
3. **A DBML text opened as a new diagram** (CM-09.2) is kept as `dbml_text` exactly, Phase 5 blocks included; DBML imported into a diagram with objects joins as other imports do.
4. **Export and back** (CM-10.3) for every fixture.
5. **Tests**: over every fixture, formatting changes no reading, twice equals once, and the writer's output stays as it is.

## Steps

1. `git pull` on `feat/code-mode`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CM-08.1, CM-09.1, CM-09.2 and CM-10.3 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Formatting changes no byte inside a string or a comment but its indentation.
- Tick this part in README Status and rewrite README Handoff.
