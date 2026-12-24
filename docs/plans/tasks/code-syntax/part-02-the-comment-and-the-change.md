# Part 2: The comment and the change

## Goal

The shown code starts with the syntax, and changing the setting moves what is there.

## Read first

1. This plan's README and part 1's Handoff.
2. CM-13 and CM-14 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `code_requests.rs` keeps `written_text` for a diagram whose `dbml_text` is null; the first edit makes the shown text the person's own.
- The exporter calls the writer for such a diagram, so it stays without the comment if only the shown text gets it.

## Code

Files: `crates/dbtablesketch-core/src/code_mode/syntax_comment.rs` (new), `code_requests.rs`, `text_sync.rs`, `crates/dbtablesketch-core/src/dbml/edits/relationships.rs`, `crates/dbtablesketch-core/src/operations/diagram_operations.rs`.

1. **The comment**, at most 30 lines of `//`: a table with `pk`, `not null`, `unique`, `default` and a note, `indexes`, an enum, `TableGroup`, and a relationship in both forms.
2. **Shown** only in the written text; a canvas change before the first edit keeps it on top. Offsets for jumps and errors count it.
3. **Exports and links** of a diagram never edited are without it.
4. **Applying the other choice** moves every relationship that fits, as text edits of the same undo step; ids and lines stay.
5. **The test of the comment** takes the `//` away and reads the rest.

## Steps

1. `git pull` on `feat/code-syntax`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CM-13.4 and CM-14.2 to CM-14.4 have Rust tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A comment that was deleted does not come back after a save and a reload.
- Tick this part in README Status and rewrite README Handoff.
