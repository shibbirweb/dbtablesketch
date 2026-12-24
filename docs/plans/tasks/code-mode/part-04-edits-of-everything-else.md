# Part 4: Edits of everything else

## Goal

Every change of the schema, from any command, reaches the text with minimal edits, and `dbml.edits` sends them.

## Read first

1. This plan's README and part 3's Handoff.
2. CM-04 and CM-12.3 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`); D17, D18, D21 and D35 of `docs/plans/archive/dbml-parser/README.md`.
3. The files the Code section names.

## Known facts

- A relationship stands in one of three forms: a setting of its column, a short `Ref:` line, a `Ref { }` block. Its operator and the order of its sides can say the same link in two ways.
- An undo, a paste, an import, a restored version and a change of dialect all change many objects in one step.
- The Handoff's list "For part 4" says what is written anew today and what is missing; it goes before this file where they differ.
- A save must not hold a text that is behind: `document.serialize` is asked for by saving, autosave, the recovery draft, Save as, Make a copy and Save to account. Bring the text up to date first, with a time limit after which the save goes on without it (D4), so a save never waits for a missing `dbml.wasm`.
- `dbml.wasm` is at 363,058 of 381,300 bytes and all four modules at about 1,794,000 of the 2,000,000 of D11: the formatter of part 5 has to fit too, so share code with the writer instead of adding a second way to write.

## Code

Files: `crates/dbtablesketch-core/src/dbml/edits/`, `code_mode/`, `session/`, `apps/web/src/lib/core/`.

1. **Relationships**: kind, optional sides, actions, name, color, ends; each in the form it stands in, and moved to a `Ref` only when the setting's form cannot say it. New ones after the last `Ref`.
2. **Enums** (values, notes, order), **groups** (members, color, note), **sticky notes**, **records**, **checks**, **schemas**, the `Project` block's name and note when there is one.
3. **`dbml.edits`** after every change of the schema while the code view is open, with undo and redo; layout commands send nothing (CM-04.4). With `dbml_text` null the text follows as the writer's output and stays null (D3).
4. **Pending typing** (CM-04.6): the core refuses an edit whose `editor_revision` is behind in a way the caller can put right, and the interface doc says how.
5. **Before a save** and before the text is exported it is brought up to date (D3, D4).
6. **Tests**: the rest of CM-04.1's commands, the seeded test with every operation of the core, undo and redo after each, and the time of one edit on 2,000 tables.

## Steps

1. `git pull` on `feat/code-mode`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CM-04.1 to CM-04.4 have their tests, and the seeded test covers every operation.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A new operation of the core needs no change in `dbml/edits/`.
- Tick this part in README Status and rewrite README Handoff.
