# Part 8: Help while writing

## Goal

The editor offers what fits at the cursor, and code and canvas point at each other.

## Read first

1. This plan's README and part 7's Handoff.
2. CM-06.2, CM-06.4 and CM-07 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`), NV-09 in `docs/plans/acceptance/01-canvas-editor.md`.
3. The files the Code section names.

## Known facts

- The type catalog is in the core and reaches the page for the column type picker; the names of tables, columns and enums are in the session's light index.
- Shortcuts are in one registry that already leaves keys to text fields (NV-09).
- Where an object stands in the text is known to the reader only: ask for its range by id and for the object at a position, not by searching the text.
- Begin with the check runs of `c509e174` (part 7's head commit): on `a4a3ff92` only the preview's undo test of CM-03.5 failed, and part 7's last code commit is its fix.
- The docs view (#1023) adds View docs to the table's menu and touches `diagram-editor.svelte` at the same time: Show in code goes beside it in few lines.

## Code

Files: `features/code-mode/` (`dbml-completions.ts` new), `commands/`, `features/design-preview/`, the protocol for ranges, `crates/dbtablesketch-core/src/code_mode/`.

1. **Completions** by position (CM-06.2), quoted when a name needs it, also while the text around has errors.
2. **Keys** (CM-06.4): the editor's stay in the editor; Escape leaves it.
3. **Canvas to code**: a selected table scrolls the editor to its block without taking the focus; Show in code in the table's menu.
4. **Code to canvas**: the block at the cursor selects its table or relationship and pans only when it is out of view and the block changed (CM-07.2); neither direction starts the other again.
5. **Tests**: Vitest on the completion source, `code-mode-jump.spec.ts` and `code-mode-keys.spec.ts` on both pages.

## Steps

1. `git pull` on `feat/code-mode`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CM-06.2, CM-06.4, CM-07.1 and CM-07.2 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Clicking and typing never start a loop of selections.
- Tick this part in README Status and rewrite README Handoff.
