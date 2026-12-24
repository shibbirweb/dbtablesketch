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
- The app's content security policy forbids inline styles without a nonce in the server build; CodeMirror adds a style element (`EditorView.cspNonce`). Check both builds.

## Code

Files: `apps/web/src/lib/features/code-mode/` (new), `shell/editor-top-bar.svelte`, `state/layout-state.svelte.ts`, `shell/diagram-editor.svelte`, `features/design-preview/`, `scripts/bundle-size.ts`, `performance-budgets.json`, `i18n/code-mode-messages.ts` (new).

1. **The grammar**: Lezer, for colors and folding only, reading every valid fixture without an error node; token colors from design tokens in both themes, with enough contrast.
2. **The editor component** with line numbers, bracket matching, folding, find and replace, comment toggle, indentation; read-only mode with its words (CM-02.4). It loads with the first Code or Split (CM-01.4), and the `codeEditor` budget is set in CI.
3. **The views**: the switch, the View menu and the command palette; Split's divider with 280 px a side and a remembered width; collapse; what the canvas and the editor had when they come back (CM-01.3). On a phone Split is not offered.
4. **The text** comes from `dbml.get`; this part shows it and does not send edits yet, so the editor is read-only until part 7.
5. **Accessibility**: the editor has a name, Escape leaves it, F6 reaches it, axe in both themes.
6. **Tests**: `code-mode-views.spec.ts` on both pages, `design-parity-code-mode.spec.ts`.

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
