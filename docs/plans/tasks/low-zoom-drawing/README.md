# low-zoom-drawing Tables as rectangles on one canvas below the name-only cut-off (PF-01.6)

Delivers PROGRESS.md Next up 1: D11's open point, decided by the owner on 2026-12-10. Below the name-only cut-off (about 12% zoom), when many tables are in view, the canvas draws tables as plain colored rectangles on one `<canvas>` from the light index (like the minimap), and Svelte Flow holds no table nodes. The cut-off and the table count are measured first (part 1) and kept in `performance-budgets.json`; diagrams the size of the design preview's samples never switch. Not in this plan: a lower minimum zoom (CV-01.2 keeps 10%), a GPU renderer, the Rust core's `viewport.set` budget.

The work is split into 4 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue low-zoom-drawing part N from docs/plans/tasks/low-zoom-drawing/README.md.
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
| Worktree | `worktrees/low-zoom-drawing` | 2026-12-10 |
| Branch | `feat/low-zoom-drawing` from `origin/develop` at `976727d`; every part pulls it first | 2026-12-10 |
| Commits | `<type>:[#256] summary` (#256 is the PF-01 feature issue) | 2026-12-10 |
| Pull request | #529 (draft; part 4 marks it ready) | 2026-12-10 |
| CI | every part; the `performance` job runs on every change under `apps/web/src/lib/features/canvas*`, `state`, `core` and `tests/performance` (`scripts/ci/changes.ts:41`) | 2026-12-10 |
| Issues | feature #256 PF-01; part sub-issues in the Parts table (label `part`) | 2026-12-10 |
| Criteria | PF-01.6 in `docs/plans/acceptance/07-platform.md` (line 49); D11 in `docs/plans/04-decisions.md` ("Drawing below about 12% zoom") | 2026-12-10 |

The design preview (`apps/web/src/lib/features/design-preview/`, `/d/online-shop`, `/d/blog`) is never changed and never switches: its samples have 17 tables or fewer, far under any table count part 1 can propose.

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/low-zoom-drawing`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit (the `performance` job too) and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- The canvas stays within the PF-01.4 and PF-01.5 budgets at 500 and 2,000 tables; a part that makes them fail fixes it before it ends.
- Never run Playwright or the performance suite on the laptop: push and read the `performance` job (`gh run view --job <id> --log | grep "tables at"`).
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `measurements.md` | part 1, part 4 adds the final run | The `performance` job's numbers per scenario (tables, zoom, drawn tables, dropped share, fps, long tasks, longest task) and the proposed cut-off zoom and table count |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-measure.md` | opus | #525 | Shared speed helpers, a report-only scenario at 5,000 tables at 15%, 12% and 10% (and 2,000 at 10%), CI numbers in `measurements.md`, the proposed cut-off and table count |
| 2 | `part-02-rectangles-layer.md` | opus | #526 | A `<canvas>` layer that draws the tables in view as colored rectangles (and the lines as hairlines) from the light index under the viewport, with unit-tested geometry; not switched on yet |
| 3 | `part-03-switching.md` | opus | #527 | Below the cut-off with more tables in view than the budgets file sets: Svelte Flow holds no table nodes and the layer draws them; selection and double-click per D3; back to nodes above it |
| 4 | `part-04-tests-and-ready.md` | sonnet | #528 | The PF-01.6 speed test enforcing the budgets at 10%, e2e tests of the switch (on, off, never for the preview's samples), the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order. Part 1 can stop the plan (D5).

## Status

- [x] Plan drafted 2026-12-10.
- [x] Part 1 Measure (2026-12-10: the saved view bug fixed first, D6; cut-off 15%, 500 tables in view)
- [x] Part 2 Rectangles layer (2026-12-10: `table-rectangles.ts` with 4 unit tests, `table-rectangles-layer.svelte`, not wired)
- [ ] Part 3 Switching (2026-12-10: switch, budgets numbers and the layer wired, pushed; waiting for CI)
- [ ] Part 4 Tests and ready

## Decisions

- D1 (2026-12-10): every part commits and pushes to `feat/low-zoom-drawing`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync, the project's standing choices (`docs/plans/tasks/README.md`) and the owner's standing merge-on-green permission (2026-11-29).
- D2 (2026-12-10): parts 1 to 3 run on Opus, part 4 on Sonnet. Reason: measuring, drawing and switching are canvas speed and behavior; part 4 writes tests from listed steps.
- D3 (2026-12-10, adviser; the owner may change it): in the rectangles drawing a click on a rectangle selects its table (the Inspector shows it), a double-click zooms to it (as Zoom to selection), and a drag pans the view; tables are not moved or resized there, and the lasso, hover cards and context menus are off until the view is back above the cut-off. Lines are drawn as straight hairlines between table centres in the line color; labels stay hidden (as at the lowest level today). The minimap is unchanged. Reason: at about 10% with a thousand or more tables in view, a move is not precise, and keeping only select, zoom and pan keeps the layer small and fast.
- D4 (2026-12-10): PF-01.6 is tested at the lowest zoom, 10%, not 5%: the canvas zooms no lower (CV-01.2, `minimumZoom` in `apps/web/src/lib/state/viewport-state.svelte.ts:16`). The criterion was reworded in this plan's first commit.
- D5 (2026-12-10): if part 1 finds the real canvas already within the PF-01.4 budgets at 10% with 5,000 tables, it ends `Part 1 blocked` and the adviser asks the owner whether to build the rest. Reason: SPIKE-01 measured a spike build; the real canvas has changed since.
- D6 (2026-12-10, adviser, after part 1 was blocked): part 1 also fixes the bug it found, before it measures: on the real canvas a diagram of about 5,000 tables opens at x 0, y 0, 100% instead of its saved view and overwrites the stored view (2,000 tables keep theirs). The fix goes in `canvas-view.svelte` (the saved view restore), with an e2e test of its own (`apps/web/tests/e2e/canvas-large-saved-view.spec.ts`: a generated 5,000-table diagram with a saved view at 12% opens there) and a CHANGELOG line under Fixed. Then the probe and the view-after line go and part 1 finishes steps 3 to 5. Reason: the measurement needs the saved view, users lose their view on large diagrams, and the part 1 session already has the probe and the cause in hand.

## Handoff

Each part replaces this section when it ends.

- Done: part 2, as the Code section names it. `apps/web/src/lib/features/canvas/table-rectangles.ts` (pure: `tablesInView`, `screenRectangle`, `tableAtPoint`, `lineEnds`, types `RectangleTable`, `ScreenView`, `RectangleLine`) with 4 passing PF-01.6 unit tests in `table-rectangles.test.ts`. `table-rectangles-layer.svelte` takes the props the Code section lists and draws on one `<canvas data-testid="table-rectangles" aria-hidden="true">` (absolute, inset 0, `pointer-events-none`), one animation frame per change: hairlines (1 px, `--muted-foreground` at 0.7 alpha, between table centres) under the tables, then each table in view in index order as `color-mix(in oklab, <tableColorStyle> 55%, var(--card))` (the minimap's mix), then a 2 px `--blueprint` outline on selected tables. `data-drawn-tables` holds the count drawn in the last frame. Colors resolve once per CSS value through a hidden probe `<span>` read back from a 1x1 canvas pixel (so `oklab(...)` works), and again when `<html>`'s `class` changes. Not wired into `diagram-canvas.svelte` or `canvas-view.svelte`.
- Pointer (for part 3): the canvas takes no pointer events, so a drag pans Svelte Flow's pane beneath. `click` and `dblclick` are read from listeners the layer adds to its canvas's parent element and only count when the target is inside `.svelte-flow__pane` (the pattern `canvas-view.svelte` uses); a click whose pointer moved more than 4 px since `pointerdown` is a pan and is ignored. The hit test uses the last frame's tables and view, with the point relative to the canvas's box. So part 3 must place the layer inside an element that also contains the Svelte Flow pane and covers the same box as the viewport (the `view` x, y are relative to that box). Part 3 also needs: the pane's own click clears the selection before the layer's listener selects (bubble order: pane first), so check selection ends as the clicked table; `canvas-view.svelte` has `ondblclick={handleDoubleClick}` on its wrapper (near `:2122`) that must not add a table while the rectangles drawing is on.
- Left: parts 3 and 4.
- Decisions: none new.
- Files: `apps/web/src/lib/features/canvas/table-rectangles.ts`, `table-rectangles.test.ts`, `table-rectangles-layer.svelte`.
- Open questions: none. CI passed on `6e6107d` (run 48532691280, every job and CodeQL; PF-01.4 and PF-01.5 within budgets, as nothing renders the layer yet).
