# Part 3: The side of the editor

## Goal

A person who wants the code on the right has it there.

## Read first

1. This plan's README and part 2's Handoff.
2. CM-01 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `features/code-mode/code-split.svelte` places the editor, and its divider belongs to the editor's region (F6).
- `setOptimizedView` in `features/diagrams/view-preferences.svelte.ts` writes the whole stored object with its one field: a second preference would be lost, so it has to write all of them.
- `preferences-dialog.svelte` is shared by both pages and shows View in the server build too.

## Code

Files: `features/code-mode/code-split.svelte`, `features/diagrams/view-preferences.svelte.ts` with its test, `preferences-dialog.svelte`, `shell/diagram-editor.svelte`, `features/design-preview/preview-editor.svelte`, `version-history/version-page.svelte` when it has Split, `apps/web/tests/e2e/code-mode-side.spec.ts`.

1. **`codeEditorSide`** (`left`, `right`) in `ViewPreferences`; anything else that is stored reads as `left`.
2. **The order on the page is the order in the document**, not CSS `order`, so Tab and F6 follow the eye. The canvas's element stays where it is and the editor is shown before or after it, so the canvas is never made again; the editor gets its cursor and scroll position back as after a collapse (CM-01.3).
3. **On the right** the divider and the border are on the editor's left edge, and pointer and arrow keys count the other way.
4. **What stands at the editor's side** (the collapse button's icon, the canvas controls, the panels) fits on both.
5. **Tests** on both pages: change it with Split open, reload, drag, arrow keys, F6, 360 px, both themes.

## Steps

1. `git pull` on `feat/code-syntax`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CM-01.5 and CM-01.6 have tests on both pages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- With Left every pixel comparison passes unchanged.
- Tick this part in README Status and rewrite README Handoff.
