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
- [x] Part 2 Optimized view switch, then the owner's look (CV-25.1), 2026-12-18; waiting for the owner's look (D1)
- [x] Part 3 Real canvas follows (CV-25.2, CV-25.3), 2026-12-18
- [ ] Part 4 Default speed and ready (CV-25.4); in progress 2026-12-18: the CV-25.4 check is pushed with measuring-stage budgets while CI measures it

## Decisions

- D1 (2026-12-18, the owner): the design preview gets the Optimized view switch (in its Preferences) first; part 2 ends at a gate: the adviser shows the owner the preview and starts part 3 only after the owner approves or their changes are made. The owner approved changing the preview for this when describing the feature ("yes. these are correct"). The preview does not switch levels by zoom today, so with the switch off it stays as it is. Closed 2026-12-18: the owner looked at the preview's switch and approved ("approved").
- D2 (2026-12-18, adviser, the owner agreed): Optimized view lives in Preferences, per browser, not in Diagram settings, since it is about how fast this computer draws. The server build has no Preferences today (saving there needs none); it gets the dialog with only the View section.
- D3 (2026-12-18, adviser, the owner agreed): the existing speed checks (PF-01.4 to PF-01.6) run with Optimized view on, as their budgets were set for the levels of detail and rectangles; the default view gets its own lighter check (CV-25.4) whose budgets come from its CI measurements by #694's rule (the worst measured plus about 10%).

## Handoff

- Part 4 in progress (2026-12-18): `measurePan` takes an options object (`beforeMeasuring`, `tracePath`, `isOptimizedViewOn`, default on); `CV-25.4` in `canvas-speed.spec.ts` pans 500 tables with it off and prints lines starting `Optimized view off, 500 tables at <zoom>%`; `canvas.defaultViewBudgetsByZoom` holds temporary budgets (10000 ms, 1.0) that cannot fail while the `performance` job is re-run for measurements. If this session stops, the next one reads the measurements from those lines and finishes Code steps 4 to 6.

- Done: part 3. `detailForZoom(zoom, isOptimizedViewOn)` returns `"full"` when off and `isRectanglesDrawing(zoom, tablesInView, isOptimizedViewOn)` returns false when off (`canvas-geometry.ts`); the preview's `shown-column-display.ts` passes `true` (its own gate is unchanged). `diagram-editor.svelte` passes `isOptimizedViewOn={viewPreferences.isOptimizedViewOn}` (the same `ViewPreferences` the Preferences dialog uses) to `DiagramCanvas`, which passes it to `CanvasView` and uses it for the minimap's name-only boxes. `canvas-view.svelte` gives it to every `detailForZoom` and `isRectanglesDrawing` call (`detail`, `isDrawingRectangles`, `isViewCovered`, `requestViewport`), and a new effect asks the core for the new level when the switch changes (CV-25.3, no reload); the rectangles follow `isDrawingRectangles` at once. With the switch off `tablesInViewCount` is never read.
- Tests: Vitest `canvas-geometry.test.ts` (`CV-25.2` off for both functions; the PF-01.2 and PF-01.6 tests now name CV-25.3 and pass `true`). E2e `canvas-optimized-view.spec.ts`: CV-25.2 and CV-25.3 now run on both sides (`sides` loop; the real side also checks `data-detail`), plus two real-canvas tests with 600 generated tables at 10% on a 1600 by 1000 view: off draws table nodes with rows, no rectangles; turning it on in Preferences draws the rectangles at once and off brings the nodes back. A shared `withOptimizedView(page)` in `canvas-diagrams.ts` (an init script writing `{"isOptimizedViewOn":true}` under `dbtablesketch.view-preferences`) switches it on for: PF-01.2 in `canvas-large-diagram.spec.ts`, `canvas-plain-lines.spec.ts`, every test in `canvas-rectangles-drawing.spec.ts` (`beforeEach`), `canvas-large-saved-view.spec.ts` (5,000 tables at 12%), the real side of the parity levels with `isKeysLevel` or `isNameOnlyLevel` (`openRealEditor` in `design-parity-pages.ts`, so CV-19.4 at 25% and PF-01.2 at 10%), and `measurePan` in `canvas-speed-pages.ts` (PF-01.4 to PF-01.6, D3; no budget changed). CV-03.3: `canvas.spec.ts`'s level test runs off (ends at `full`) and on (ends at `compact`); `canvas-lines-in-view.spec.ts`'s 35% and 15% cases run off and on.
- Local checks: `canvas-geometry` and `shown-column-display` Vitest pass; `bun run check` passes except the two missing `wasm-modules` imports (no `wasm-bindgen` here); the core-backed Vitest files (`diagram-svg`, `preview-dialect-switch`, `preview-import-source`) fail locally for the same reason. No Rust change.
- CI: read on the head commit before the session ends; the end report line gives the result.
- Left: part 4. `measurePan` now always switches Optimized view on; part 4's default-view check (CV-25.4) needs a way to leave it off (for example an `isOptimizedViewOn` option on `measurePan`, default true) and its own budgets in `performance-budgets.json`. CV-16.1 and CV-16.2 in `canvas.spec.ts` (1,000 tables at 15%) now run with the switch off, so they draw full tables in batches; they were left as they are.
- Decisions: none new.
- Files: `apps/web/src/lib/features/canvas/canvas-geometry.ts` and its test, `canvas-view.svelte`, `diagram-canvas.svelte`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `design-preview/canvas/shown-column-display.ts`, `apps/web/tests/e2e/canvas-diagrams.ts`, `canvas-optimized-view.spec.ts`, `canvas-large-diagram.spec.ts`, `canvas-large-saved-view.spec.ts`, `canvas-lines-in-view.spec.ts`, `canvas-plain-lines.spec.ts`, `canvas-rectangles-drawing.spec.ts`, `canvas.spec.ts`, `design-parity-pages.ts`, `apps/web/tests/performance/canvas-speed-pages.ts`, this README.
- Open questions: none.
