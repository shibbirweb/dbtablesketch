# Part 6: The code editor

## Goal

Canvas, Code and Split work on both pages, and the editor shows the diagram's DBML with colors and folding.

## Read first

1. This plan's README and part 5's Handoff.
2. CM-01, CM-02 and CM-06 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`), Design tokens and Inspector in `docs/plans/11-ui-architecture.md`.
3. The files the Code section names.

## Known facts

- `EditorView` is in `state/layout-state.svelte.ts`, the disabled switch in `shell/editor-top-bar.svelte`; the inspector and the left panel are the pattern for a divider with a remembered width.
- CodeMirror 6 and Lezer are MIT. `bun.lock` changes: the licenses check and the exact versions apply.
- Checks and schemas (#994) is merged, so the inspector, the Tables list and the table card may be changed again. Sharing (#1014) is about to be merged: it adds a Share button and a badge to `editor-top-bar.svelte`, and takes the first load from 209,194 to 164,598 bytes. When `develop` has it, merge it in before the last push; until then the first load has about 800 bytes left here.
- Whether a content security policy stops CodeMirror's style element has to be looked at in both builds: #1014's server sends `frame-ancestors` alone.

## Code

Files: `apps/web/src/lib/features/code-mode/` (new), `shell/editor-top-bar.svelte`, `state/layout-state.svelte.ts`, `shell/diagram-editor.svelte`, `features/design-preview/`, `scripts/bundle-size.ts`, `performance-budgets.json`, `i18n/code-mode-messages.ts` (new).

1. **The grammar**: Lezer, for colors and folding only, reading every valid fixture without an error node; token colors from design tokens in both themes, with enough contrast.
2. **The editor component** with line numbers, bracket matching, folding, find and replace, comment toggle, indentation; read-only mode with its words (CM-02.4). It loads with the first Code or Split (CM-01.4), and the `codeEditor` budget is set in CI.
3. **The views**: the switch, the View menu and the command palette; Split's divider with 280 px a side and a remembered width; collapse; what the canvas and the editor had when they come back (CM-01.3). On a phone Split is not offered.
4. **The text** comes from `dbml.get`; this part shows it and does not send edits yet, so the editor is read-only until part 7.
5. **Accessibility**: the editor has a name, Escape leaves it, F6 reaches it, axe in both themes.
6. **Tests**: `code-mode-views.spec.ts` on both pages, `design-parity-code-mode.spec.ts`.
7. **The whole reading has a budget too** (D38): the `dbmlSync` test also fails when an edit that takes the whole text passes 300 ms, a second number in `performance-budgets.json`; the edit of one table keeps 250.

## Steps

1. `git pull` on `feat/code-mode`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CM-01.1 to CM-01.4, CM-02.1 to CM-02.4, CM-06.1 and CM-06.3 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A first load in Canvas view fetches nothing of the editor.
- Tick this part in README Status and rewrite README Handoff.
