# canvas-lines-and-detail Lines that cross the view, and the Optimized view switch (#3 CV-03.3, #827 CV-25)

The owner found two canvas problems on 2026-12-18. First, a relationship line vanishes when its two tables are far apart: select it, zoom in and scroll along it, and once both tables are outside the view the line is gone (CV-03.3, reworded and unticked). Second, zooming out hides table rows (the levels of detail, PF-01.2, and the rectangles, PF-01.6), which the owner does not want by default: tables keep every row at every zoom, and a new Optimized view switch in Preferences, off by default, turns today's behavior on for large diagrams (CV-25). The speed checks of PF-01.4 to PF-01.6 run with Optimized view on; the default view gets a lighter speed check of its own (CV-25.4).

The criteria are in `docs/plans/acceptance/01-canvas-editor.md` (CV-03.3, CV-25) and `07-platform.md` (PF-01.2, PF-01.4 to PF-01.6, reworded to say "with Optimized view on"). The design preview (`/d/online-shop`) gets the switch first and the owner looks at it before the real canvas follows (D1). A second task, relationship line colors, follows this one (both change the canvas).

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue canvas-lines-and-detail part N from docs/plans/tasks/canvas-lines-and-detail/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/canvas-lines-and-detail` (the only feature worktree) | 2026-12-18 |
| Branch | `feat/canvas-lines-and-detail` from `origin/develop` at `9cf38856`; each part pulls it first | 2026-12-18 |
| Commits | `<type>:[#827] summary` (`#3` for part 1's CV-03.3 commits) | 2026-12-18 |
| Pull request | #832 (draft; part 4 marks it ready) | 2026-12-18 |
| CI | every part | 2026-12-18 |
| Issues | #3 (CV-03), #827 (CV-25), #256 (PF-01); part sub-issues #828 to #831 (label `part`) | 2026-12-18 |
| Criteria | CV-03.3, CV-25.1 to CV-25.4 (tests name them; the adviser ticks them at the fold); PF-01.2, PF-01.4 to PF-01.6 reworded, still ticked | 2026-12-18 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/canvas-lines-and-detail`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): RL-09.2, SE-10.1, SE-04.1, WS-02.3, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and `rust (macos-latest)` waiting for a runner until it is cancelled. Stop pushing commits that change only this README to dodge a flake; say so in Handoff.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Design preview parity: the preview is the owner's reference; the real canvas matches it. The preview changes only as D1 says. Behavior tests run the same steps on both pages where both have the feature.
- Speed: PF-01.4 to PF-01.6 must keep passing with Optimized view on (their specs switch it on); no budget changes but CV-25.4's new one.
- Rust: fmt, clippy (`--workspace --all-targets --locked -- -D warnings`), `cargo test -p dbtablesketch-core --locked`, then `cargo clean`; the TypeScript reference core changes with the Rust core and the conformance suite proves both. App: the changed package's Vitest and `bun run check`. Never run Playwright locally.
- No user-visible change until part 4, which adds the `CHANGELOG.md` lines. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/canvas-lines-and-detail/`.

## Shared result files

- `crates/dbtablesketch-core/src/viewing/viewport.rs`, `src/rendering/render_scope.rs` and the TypeScript reference core's viewing requests, if the core is the cause (part 1).
- `apps/web/src/lib/features/canvas/` (`canvas-geometry.ts` `detailForZoom`, `isRectanglesDrawing`, `canvas-view.svelte`, `diagram-canvas.svelte`).
- `apps/web/src/lib/features/diagrams/preferences-dialog.svelte` and a new view preference state class.
- `apps/web/tests/e2e/canvas-lines-in-view.spec.ts`, `canvas-optimized-view.spec.ts`; `apps/web/tests/performance/canvas-speed.spec.ts`; `performance-budgets.json`.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-lines-crossing-the-view.md` | opus | #828 | A failing test first (zoomed in on the middle of a long line, both tables out of view, selected and not), then the cause found and fixed so a line crossing the view stays drawn on both canvases (CV-03.3) |
| 2 | `part-02-optimized-view-switch.md` | opus | #829 | The view preference (remembered in this browser), the Preferences View section with Optimized view on both canvases and in server mode, the design preview following it; then the owner's look (D1) (CV-25.1, the preview half of CV-25.2 and CV-25.3) |
| 3 | `part-03-real-canvas-follows.md` | opus | #830 | The real canvas keeps every row at every zoom with the switch off and uses the levels of detail and rectangles with it on, at once; the PF-01.4 to PF-01.6 specs switch it on (CV-25.2, CV-25.3) |
| 4 | `part-04-default-speed-and-ready.md` | opus | #831 | A speed check for the default view (500 tables at 100%, 35%, 15%) with budgets from its CI measurements, the CHANGELOG lines and the pull request ready (CV-25.4) |

## Status

- [x] Plan drafted 2026-12-18.
- [x] Part 1 Lines crossing the view (CV-03.3), 2026-12-18
- [ ] Part 2 Optimized view switch, then the owner's look (CV-25.1)
- [ ] Part 3 Real canvas follows (CV-25.2, CV-25.3)
- [ ] Part 4 Default speed and ready (CV-25.4)

## Decisions

- D1 (2026-12-18, the owner): the design preview gets the Optimized view switch (in its Preferences) first; part 2 ends at a gate: the adviser shows the owner the preview and starts part 3 only after the owner approves or their changes are made. The owner approved changing the preview for this when describing the feature ("yes. these are correct"). The preview does not switch levels by zoom today, so with the switch off it stays as it is.
- D2 (2026-12-18, adviser, the owner agreed): Optimized view lives in Preferences, per browser, not in Diagram settings, since it is about how fast this computer draws. The server build has no Preferences today (saving there needs none); it gets the dialog with only the View section.
- D3 (2026-12-18, adviser, the owner agreed): the existing speed checks (PF-01.4 to PF-01.6) run with Optimized view on, as their budgets were set for the levels of detail and rectangles; the default view gets its own lighter check (CV-25.4) whose budgets come from its CI measurements by #694's rule (the worst measured plus about 10%).

## Handoff

- Done: part 1. Cause: the core's viewport scope (`objects_in_rect` in `crates/dbtablesketch-core/src/rendering/render_scope.rs`, `objectsInRect` in `apps/web/src/lib/core/ts-core/render-data.ts`) took only relationships touching a table in the rectangle, so a line with both tables outside was never sent. Fix: it now also takes every relationship whose span (the box around both tables and its stored runs, grown by a 64 px route reach and the bend's larger offset, the same box as the canvas's `plainLineBounds`) meets the rectangle; `render_objects`/`renderObjects` with stubs then send that line with both tables as stubs. The `changed` path uses the same set, so an edit to such a line reaches the view. Second cause, for bent and hand-shaped lines only: Svelte Flow culls an edge by its two nodes' box; the `@xyflow/svelte` patch now reads an edge's `data.visibleSpan` (margin, run xs and ys; `visibleSpanOf` in `flow-elements.ts`, set only for a line with a bend or route) and keeps it while that larger box meets the view. `onlyRenderVisibleElements` stays on. Third change, from CI: on `88bcf132` CV-03.1 and PF-01.1 failed because Svelte Flow mounts both end nodes of every visible edge, so the grid's row-long lines (each row's first table links to the row above's last), now crossing the view, mounted cards far outside it. A first fix (`031f0716`, never mounting edge ends) broke about 20 real-canvas tests that click tables mounted as edge ends, so it was narrowed: edges get `data.isBetweenStubs` (both tables are stubs, which the core never sent before this part), and the patch skips mounting the ends of those edges only. Every other edge mounts its ends as before; every table node brings its own `handles`, so the edge is placed without its nodes in the page.
- Tests: Rust `viewport_set_sends_a_line_crossing_the_rectangle_with_both_tables_as_stubs` (`// AC: CV-03.3`, `viewing/tests.rs`); conformance check "viewport.set sends a line crossing the rectangle ..." in `viewing-checks.ts`, added to `passing-checks.txt`; Vitest `CV-03.3` in `flow-elements.test.ts`; e2e `apps/web/tests/e2e/canvas-lines-in-view.spec.ts` (selected at 100%, not selected at 100%, 35% and 15%, a hand-shaped line's far run; each pans along the line). Real canvas only: the design preview draws every line at all times. The tests were not pushed alone first to see them fail.
- Local checks: `cargo fmt --check`, clippy, `cargo test -p dbtablesketch-core` and the native conformance run pass, `cargo clean` ran; canvas and ts-core Vitest pass; `bun run check` passes except the two missing `wasm-modules` imports, and 18 Vitest files fail locally for the same reason (no `wasm-bindgen` on this laptop to build the WASM core); CI builds it.
- CI: every check on this part's head commit is read before the session ends; the end report line gives the result, and a failure this part caused is fixed in a later commit on the branch.
- Left: parts 2 to 4. Part 3 builds on this: the stubs of a crossing line are compact nodes Svelte Flow mounts with the edge, at every level.
- Decisions: none new.
- Files: `crates/dbtablesketch-core/src/rendering/render_scope.rs`, `src/session/mod.rs` (doc), `src/viewing/tests.rs`, `crates/dbtablesketch-core-harness/passing-checks.txt`, `apps/web/src/lib/core/ts-core/render-data.ts`, `packages/core-protocol/conformance/checks/viewing-checks.ts`, `patches/@xyflow%2Fsvelte@2.0.3.patch` (`dist/store/visibleElements.js`), `apps/web/src/lib/features/canvas/flow-elements.ts` and its test, `apps/web/tests/e2e/canvas-lines-in-view.spec.ts`, this README.
- Open questions: none.
