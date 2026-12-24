# Part 7: Both ways on screen

## Goal

On both pages the text and the canvas follow each other, and mistakes are shown where they are.

## Read first

1. This plan's README and part 6's Handoff.
2. CM-03.5 to CM-03.8, CM-04.5 to CM-04.7 and CM-05.4 to CM-05.6 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`); Handoff on `editor_revision`.
3. The files the Code section names.

## Known facts

- Every edit of the canvas goes through `CoreSession.apply` and `commands/apply-edit.ts`; `isEditable()` in `diagram-editor.svelte` is the one place that says whether the schema may change, and moving tables asks it too.
- The design preview has its own state in TypeScript, without the core's worker for edits; `preview-import-source.ts` and `preview-export-source.ts` show how it uses the real modules.
- Autosave, the recovery draft and the tab lock listen to the document's revision.

## Code

Files: `features/code-mode/` (`code-sync.svelte.ts`, `code-error-list.svelte` new), `commands/`, `state/core-session.svelte.ts`, `shell/diagram-editor.svelte`, `features/design-preview/`.

1. **`CodeSync`** (a state class with its own unit tests): collects typing, sends one `dbml.edit` after 300 ms, sends what waits before a canvas edit, a save, a view change and leaving the page, and applies `dbml.edits` without moving the cursor or adding to the editor's own history.
2. **Undo**: inside the editor its own, outside the diagram's (CM-03.5, CM-06.4); an undo of the diagram updates the text.
3. **Errors**: underline, gutter mark, message on hover, the list with `line:column`, the count in the header, a screen reader told once per change; notices look different from errors.
4. **While there are errors** schema commands are disabled with the criterion's sentence; moving, resizing, selecting and view settings are not (CM-04.7).
5. **Saving with errors** keeps the text as typed and the last good schema; opening it again shows both, with the errors, and does not write the text again (CM-03.7 means a text that reads well to another schema).
6. **The preview** follows the same steps through the real reader and writer.
7. **Tests**: `code-mode-sync.spec.ts` and `code-mode-errors.spec.ts` on both pages, and typing in the 2,000 table text without a task over 50 ms (CM-03.6).

## Steps

1. `git pull` on `feat/code-mode`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CM-03.5 to CM-03.8, CM-04.5 to CM-04.7 and CM-05.4 to CM-05.6 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No path loses typed text: view change, save, reload, tab lock, version restore.
- Tick this part in README Status and rewrite README Handoff.
