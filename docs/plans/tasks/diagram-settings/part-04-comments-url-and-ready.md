# Part 4: comments collapsed, the URL on rename, and the pull request ready

## Goal

Table comments collapsed on makes the diagram open with View > Show comments off for everyone who opens it, whatever their remembered choice; off keeps the remembered choice; applying it changes the canvas at once (DM-05.5). Renaming never changes the diagram's URL: `/d/<id>` still opens it after a rename (DM-05.7, the server build). The CHANGELOG line; the pull request description and `gh pr ready`.

## Read first

1. This plan's README (Rules, Decisions D3 and D5, Handoff: what part 3 left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-05.5 and DM-05.7.
3. `git show --stat f71e6f9a` (autosave added `autosave_seconds` to `diagram.summary`): the exact file list to copy for `comments_collapsed`.
4. `apps/web/src/lib/state/layout-state.svelte.ts` (`areCommentsShown` line 80, read at 138, `setCommentsShown` 254, `rememberLayout` 301) and its test.
5. `apps/web/src/lib/features/shell/diagram-editor.svelte` lines ~636 to 662 (the open effect sends `view.set` before the index loads; `setCommentsShown`).
6. `apps/web/src/lib/state/core-session.svelte.ts` (`autosaveSeconds` at 77, `#refreshSummary` at 475).
7. `tests/e2e/diagram-settings.spec.ts` and `diagram-settings-steps.ts` (`applyWithEnter`), `tests/server/diagram-settings.spec.ts`; for showing comments: the `CO-12.3` tests in `tests/e2e/canvas-behavior.spec.ts`.

## Known facts

1. The dialog already writes `settings.comments_collapsed` (part 2), but nothing reads it: `diagram.summary` returns name, dialect, `relationship_style` and `autosave_seconds` only, so the editor never learns it.
2. Show comments is a remembered layout choice: `layout.setCommentsShown` sets `areCommentsShown` and calls `rememberLayout`, and `rememberLayout` writes every field, `areCommentsShown` included, on any layout change (a panel width, the grid). So forcing `areCommentsShown = false` alone would get written to the remembered choice by the next unrelated change.
3. The core sizes tables with comments shown or not (`view.set { show_comments }`, `session.setCommentsShown`), then the index reloads and the render cache refreshes (`diagram-editor.svelte` `setCommentsShown`).
4. `#refreshSummary` runs before `openCount` goes up and after every change, undo and redo, so a value kept from the summary is current in the open effect and follows Apply and undo at once.
5. The URL is `/d/<id>` (the id, never the name); nothing in the controller rewrites the URL on rename. DM-05.7 most likely needs only its test.
6. `CHANGELOG.md` has no line for the Diagram settings dialog as a whole; line 22 covers autosave in it (DM-05.6).
7. D5: the design preview's dialog shows the switch but the preview's own canvas does not follow it (as D3 for the defaults).

## Code

1. Core, copied from `f71e6f9a`: `comments_collapsed: bool` in `diagram.summary`.
   - Rust `protocol/request_types.rs` `DiagramSummaryResult` (doc: "Whether the diagram opens with comments hidden for everyone (DM-05.5)") and `session/requests.rs` `diagram_summary_request`.
   - TS `core/ts-core/requests/session-requests.ts`.
   - Regenerate `packages/core-protocol/src/generated/DiagramSummaryResult.ts` with the `export_bindings_*` tests (`cargo test -p dbtablesketch-core --features typescript export_bindings`, `.cargo/config.toml` sets the folder).
   - A conformance check in `packages/core-protocol/conformance/checks/session-checks.ts` beside the autosave one: a new document's summary has `comments_collapsed: false`, and after `settings.update { comments_collapsed: true }` it is `true`.
   - Then `cargo fmt`, `cargo clippy`, `cargo test`, `cargo clean`.
2. `state/core-session.svelte.ts`: `areCommentsCollapsed = $state(false)`, set in `#refreshSummary` from `summary.comments_collapsed`, and reset wherever `autosaveSeconds` is reset.
3. `state/layout-state.svelte.ts`:
   - New `#rememberedCommentsShown` (read at construction like `areCommentsShown`); `rememberLayout` writes `areCommentsShown: this.#rememberedCommentsShown`.
   - `setCommentsShown(isShown)` sets both and remembers (a person's own toggle is still their remembered choice, even on a collapsed diagram).
   - New `showCommentsAsDiagramSays(areCommentsCollapsed: boolean)`: `this.areCommentsShown = areCommentsCollapsed ? false : this.#rememberedCommentsShown;` without remembering.
   - Vitest in `layout-state.svelte.test.ts`: `DM-05.5 a collapsed diagram hides comments without changing the remembered choice` (remembered on, `showCommentsAsDiagramSays(true)`, then another layout change: storage still says on), and `DM-05.5 off brings back the remembered choice`.
4. `features/shell/diagram-editor.svelte`:
   - In the open effect, before `session.setCommentsShown(layout.areCommentsShown)`: `layout.showCommentsAsDiagramSays(session.areCommentsCollapsed);`.
   - A new effect for Apply and undo: read `session.areCommentsCollapsed` (and `session.openCount`, return when 0); skip the first run after each open (the open effect handled it; keep the last seen open count and value in plain variables); otherwise, in `untrack`, `layout.showCommentsAsDiagramSays(collapsed)`, then `session.setCommentsShown(layout.areCommentsShown)`, `index.load(session)` and `renderCache.requestRefresh()`, as `setCommentsShown` does. Pull those three lines into one `redrawWithComments()` helper used by both, rather than copying them.
5. E2E in `tests/e2e/diagram-settings.spec.ts` (real editor; add steps to `diagram-settings-steps.ts`):
   - `DM-05.5 comments collapsed hides comments at once and on every opening, whatever the remembered choice`:
     - open the blog, turn View > Show comments on (remembered), check a comment shows;
     - Diagram settings, Table comments collapsed on, `applyWithEnter`: comments hide at once and the Show comments button reads not pressed;
     - save, reload: still hidden although the remembered choice is on.
   - `DM-05.5 collapsed off keeps the remembered choice`: on the same kind of diagram, the switch off, Apply: comments come back (the remembered choice was on).
6. Server, `tests/server/diagram-settings.spec.ts`: `DM-05.7 a rename keeps the diagram's URL, so a link copied before still opens it`:
   - open `/d/<id>`, keep the URL;
   - rename in Diagram settings, Apply, save;
   - the URL is unchanged, and a new page at the kept URL shows the new name.
7. `CHANGELOG.md`, `[Unreleased]` > Added, one line written for users: File > Diagram settings in the editor sets the name, description, line notation, default table color, default column type (with its params checked) and whether table comments start hidden for everyone, all applied as one undo step.
8. The pull request: rewrite #801's description (summary of DM-05.1 to DM-05.7 and DM-08.3's Diagram settings half, decisions D1 to D5, a plain bullet test plan; no closing keywords for #112, no AI references), then `gh pr ready 801`.
## Steps

1. `git pull` on `feat/diagram-settings`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`; Rust only if the core changed (fmt, clippy, tests, `cargo clean`). Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the DM-05.5 and DM-05.7 tests pass in CI, every check on the head commit passes and the pull request is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
