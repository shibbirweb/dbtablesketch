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
- What is typed must reach the document before anything reads it: Save, autosave, the recovery draft, Save to account, sharing's image after a save (#1014), Make a copy, an export, a tagged version, File > Open and the tab lock's takeover. Find them by who calls `serialize` or leaves the page, and give them one place to ask.
- The canvas and the inspector ask `isEditable()` for everything today, moving tables too: CM-04.7 needs a second question, whether the schema may change.
- All JavaScript has 7,658 bytes left of 750,000; the budget may rise with the numbers in Handoff. The docs view (#1023) runs beside this task and changes `diagram-editor.svelte` and `performance-budgets.json` as well.
- `develop` may move while CI is awaited: when a push gets only a few checks, the pull request has a conflict (README, Rules).

## Code

Files: `features/code-mode/` (`code-sync.svelte.ts`, `code-error-list.svelte` new), `commands/`, `state/core-session.svelte.ts`, `shell/diagram-editor.svelte`, `features/design-preview/`.

1. **`CodeSync`** (a state class with its own unit tests): collects typing, sends one `dbml.edit` after 300 ms, sends what waits before a canvas edit, a save, a view change and leaving the page, and applies `dbml.edits` without moving the cursor or adding to the editor's own history.
2. **Undo**: inside the editor its own, outside the diagram's (CM-03.5, CM-06.4); an undo of the diagram updates the text.
3. **Errors**: underline, gutter mark, message on hover, the list with `line:column`, the count in the header, a screen reader told once per change; notices look different from errors.
4. **While there are errors** schema commands are disabled with the criterion's sentence; moving, resizing, selecting and view settings are not (CM-04.7).
5. **Saving with errors** keeps the text as typed and the last good schema; opening it again shows both, with the errors, and does not write the text again (CM-03.7 means a text that reads well to another schema).
6. **The preview** follows the same steps through the real reader and writer.
7. **Tests**: `code-mode-sync.spec.ts` and `code-mode-errors.spec.ts` on both pages, and typing in the 2,000 table text without a task over 50 ms (CM-03.6).
8. **A timing test that fails by the runner**: VH-05.1 in `document-diff-equal-results.test.ts` took 6.6 s of its 5 on a commit that changed only a README. Its limit stays; make the time it measures its own, for example by running that file apart from the others.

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
