# Part 1: Issues and History tabs

## Goal

The right panel holds Issues and History as tabs on both pages, one at a time, and remembers which (NV-04).

## Read first

1. This plan's README.
2. NV-04 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `LayoutState` (`apps/web/src/lib/state/layout-state.svelte.ts`) is shared by both pages and remembers `isRightPanelOpen`; the left panel's tab is `leftPanelTab` with `setLeftPanelTab` and `showLeftPanelTab`.
- Both pages draw the panel's `<aside data-editor-region="issues">` themselves with the same classes (`diagram-editor.svelte`, `preview-editor.svelte`); `issues-panel.svelte` has the heading, the count and the close button in its own top row.
- Issues are opened from the status bar (`editor-status-bar.svelte`), a table's badge (`openIssues` in `diagram-editor.svelte`, `onIssueClick` in `preview-canvas.svelte`); the toggle is in `editor-top-bar.svelte`, `editor-commands.ts` and `preview-editor.svelte`.
- Existing tests look for the name "Toggle the issues panel", the region "Issues" and pixel comparisons of the panel (`design-parity-issues-panel.spec.ts`).

## Code

Files: `apps/web/src/lib/features/shell/right-panel.svelte` (new), `issues-panel.svelte`, `layout-state.svelte.ts`, `command-registry.ts`, `editor-commands.ts`, `menu-bar.svelte`, `diagram-editor.svelte`, `preview-editor.svelte`, `en.ts`, and the callers above.

1. **`LayoutState`**: `rightPanelTab: "issues" | "history"` (default `issues`), remembered with the layout; `setRightPanelTab(tab)`, `showRightPanelTab(tab)` (sets and opens). A remembered value that is neither is `issues`.
2. **`right-panel.svelte`**: the `<aside>` moves here from both pages, with a `tablist` as `left-panel.svelte` has (arrow keys, roving `tabindex`, `aria-controls`), the issue count on the Issues tab and one close button at the right. Snippets `issuesTab` and `historyTab`. Only the open tab's panel is mounted for History; Issues keeps its list as it is. The region's value becomes `right-panel` and its label names the panel; F6 reaches it on either tab.
3. **Callers**: the toggle opens the last tab used and is named "Toggle the right panel"; the status bar's count and a table's badge call `showRightPanelTab("issues")`; a new command `file.versionHistory`, "Version history", in the File menu after Make a copy and in both command palettes, calls `showRightPanelTab("history")`. In presentation mode the panel stays hidden.
4. **History's content** for now: `apps/web/src/lib/features/version-history/history-panel.svelte`, loaded with `import()`, with the empty state "No versions yet." Part 2 fills it.
5. **Tests**: Vitest for `LayoutState`; `right-panel-tabs.spec.ts` on both pages, `NV-04.1` with a reload, `NV-04.2`, `NV-04.3` at 800 px with F6 on either tab; NV-04.1 on the server build too. Bring the tests that name the old label or region up to date, and the screenshots only where the tabs changed them.

## Steps

1. `git pull` on `feat/version-history`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The three criteria of NV-04 have tests on both pages, and NV-04.1 on both builds.
- The issues list behaves as before.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the first load is within its budget.
- Tick this part in README Status and rewrite README Handoff.
