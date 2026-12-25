# Part 2: Drawing

## Goal

Everything a person can do on the canvas and in the panels is written.

## Read first

1. This plan's README and part 1's Handoff.
2. The seven pages in `docs/wiki/editor/` and `docs/plans/acceptance/01-canvas-editor.md` (ticked ones, `grep -n`).
3. The files the Code section names.

## Known facts

- The pages are mostly right but from before schemas, checks, enums' values, line colors, Optimized view, Present and the command palette.
- Use the pages and the feature list in Handoff as the frame; the tone of `getting-started.md` is the one to keep.
- Run the tests as D4 says: `cd website && bun run test`, and `bun test scripts/ci` from the root. Never build Rust or the WebAssembly modules for this.
- The pages in `editor/` that exist were written for the design preview: check each sentence against `apps/web/src/lib/features/` and `i18n/`, and take out what only the preview does.
- The shortcuts test compares the page with the list the app itself shows (Help > Keyboard shortcuts), Mac and other keys both.
- Begin with the check runs of the branch's newest commit (the handover after `04f6ae2a`; its push cancels the run of the one before).

## Code

Files: `docs/wiki/editor/` (`canvas.md`, `tables.md`, `columns.md`, `indexes.md`, `relationships.md`, `selecting-and-editing.md`, new `groups-and-notes.md`, `databases.md`, `issues.md`, `keyboard-shortcuts.md`).

1. **Bring each page up to date**, line by line against the app.
2. **Databases**: the five, choosing one, changing it and what changes with it.
3. **Issues**: what the panel finds and what its buttons do.
4. **Keyboard shortcuts** as a table, with a unit test that compares it with the app's list of shortcuts.

## Steps

1. `git pull` on `docs/user-docs`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The shortcuts test fails when a shortcut is missing on the page.
- `bun test website scripts/ci` and `bun run check` pass.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every name of a menu, button and field was looked up in `i18n/`, not remembered.
- Tick this part in README Status and rewrite README Handoff.
