# Part 4: From the editor

## Goal

The docs open from the editor with what is not saved yet, and lead back to where the person was.

## Read first

1. This plan's README and part 3's Handoff.
2. DC-01.3 and DC-07 in `docs/plans/acceptance/03-import-export.md` (`grep -n`), CO-16 and CV-08 in `docs/plans/acceptance/01-canvas-editor.md`.
3. The files the Code section names.

## Known facts

- `shell/diagram-editor.svelte` makes the core session, the tab lock, the storage controller and every state, and ends them when its page is left: with another route in the same tab all of it would close.
- Leaving the editor with unsaved changes asks first (PG-17); going to the docs must not.
- Code mode (#1005) changes `diagram-editor.svelte`, `editor-top-bar.svelte` and `editor-commands.ts` at the same time and is merged first or second, nobody knows yet: put what is new in files of its own and touch those with few lines.
- With code mode the open document is serialized only after its text has followed (up to 3 seconds): read what the docs need from the session without a save.
- `docs-page.svelte` reads the document once: from the editor it has to describe the diagram again when it changed, which costs about 10 ms for 2,000 tables.

## Code

Files: `routes/d/[id]/`, `routes/draw/d/[id]/`, `shell/diagram-editor.svelte`, `shell/editor-top-bar.svelte`, `canvas-ui/` (the table menu), `features/tables-panel/`, `features/docs/`, `features/design-preview/`.

1. **One session for both** (DC-01.3): the smallest change that keeps the editor's session, lock and autosave alive while the docs show, for example the editor's page staying mounted under a layout and hidden; decide by what an open editor costs while hidden, and say it in Decisions.
2. **The ways in** (DC-07.1, DC-07.2): Docs beside the view switch, View > Docs, View docs in the table's menu.
3. **The ways back**: Back to diagram at the same place, Show on canvas for a table and a column (DC-07.3, CO-16).
4. **CO-16**: Copy link in the column's More actions menu.
5. **Tests**: `docs-from-editor.spec.ts` on both pages: a rename seen before saving, the change still unsaved afterwards, undo still there, autosave while the docs show.

## Steps

1. `git pull` on `feat/docs-view`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DC-01.3, DC-07.1 to DC-07.3 and CO-16 have tests on both pages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- An editor that never opens the docs loads and does nothing more than today.
- Tick this part in README Status and rewrite README Handoff.
