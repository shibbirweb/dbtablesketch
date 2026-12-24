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
- Handoff says how the edits have to move a relationship whose place is still good. The same path serves both directions: into the column and out of it.
- The undo step of Apply holds the settings and the text's edits together: one undo gives back the setting and the code byte for byte, and redo makes both again. Test it with comments beside the `Ref` lines that move: a comment above or beside a moved line goes as CM-04.2 deletes one, so check that no comment is lost without need; when a `Ref` line has a comment of its own, leave that relationship where it is and say so in Decisions (a person's text is worth more than the setting).
- A `Ref` block of several lines keeps the lines that do not fit; an empty block is taken away.
- With errors in the code the core refuses the change of this one setting; the other settings still apply. Part 4 shows it.
- The comment has to be English, plain and at most 30 lines, with both ways to write a relationship. Its text lives in one place that part 4 and the docs can read.
- `core.wasm` has 1,814 bytes left. The comment is about 1 KB of text: put it where it is needed (the shown text is made in the core). Raise the budget by what is measured plus little, with the numbers in Handoff.
- Begin with the check runs of the branch's newest commit (the handover after `b1d2e538`; its push cancels the run of the one before).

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
