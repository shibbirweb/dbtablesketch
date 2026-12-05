# presentation-and-palette Presentation mode and the command palette

The real editor gets the design preview's presentation mode (CV-20: the
canvas alone, read-only, with drawing tools) and its command palette
(NV-03, Ctrl/Cmd+K), looking and behaving exactly as on `/d/online-shop`.
It does not change the preview's look or behavior, and saving is a later
task.

The work is split into 9 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue presentation-and-palette part N from docs/plans/tasks/presentation-and-palette/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/presentation-and-palette` | 2026-12-05 |
| Branch | `feat/presentation-and-palette`, from `origin/develop` at `7a454c4`; every part pulls it first | 2026-12-05 |
| Pull request | #445 (a draft the adviser opens; part 8 marks it ready) | 2026-12-05 |
| Issues and criteria | #388 CV-20 (CV-20.1 to CV-20.9), #96 NV-03 (NV-03.1) in `docs/plans/acceptance/01-canvas-editor.md`; part sub-issues #437 to #444 (label `part`) | 2026-12-05 |
| Commits | `feat:[#388] summary` for presentation, `feat:[#96] summary` for the palette, `test:` for test-only parts | 2026-12-05 |

The preview (`apps/web/src/lib/features/design-preview/`) is the reference: read it to copy behavior, never to change it, except where a part moves a component into `canvas-ui/` with its look and behavior unchanged.

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- The real canvas matches the preview exactly: look, cursors, hover areas, shortcuts, menus (AGENTS.md, The design preview). Where a criterion and the preview disagree, the preview wins: say so in Handoff under Open questions; do not reword criteria yourself.
- Behavior tests run the same steps on both pages: loop over `sides` from `apps/web/tests/e2e/canvas-behavior-pages.ts` (`openSample(page, side)`), and name the criterion in the test title (`test("CV-20.1 ...")`).
- New e2e tests go in the spec file the part names, never in `editor-design-preview.spec.ts` or `canvas-behavior.spec.ts`.
- Never close or edit the part issues; the adviser closes each one when it has checked the part.
- No em-dash characters in any file.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-shared-presentation-parts.md` | sonnet | #437 | Presentation model, layer, bar and tooltip moved to `canvas-ui/presentation/`, the preview unchanged, unit tests for the drawing model |
| 2 | `part-02-present-and-stop.md` | opus | #438 | Present button, the presenting layout and Stop on the real editor, full screen (CV-20.1, CV-20.9) |
| 3 | `part-03-read-only-presenting.md` | opus | #439 | Presses pan or draw and editor shortcuts do nothing while presenting on the real canvas (CV-20.2) |
| 4 | `part-04-pen-shapes-eraser.md` | opus | #440 | Pen, highlighter, arrow, box, colors, sizes, eraser, Clear all, drawing undo on the real canvas (CV-20.3, CV-20.6) |
| 5 | `part-05-laser-and-text.md` | opus | #441 | Laser pointer and the Text tool on the real canvas (CV-20.4, CV-20.5) |
| 6 | `part-06-bar-and-cleanup-tests.md` | sonnet | #442 | Tests for drawings never saved, bar tooltips and full screen on both pages (CV-20.7, CV-20.8, CV-20.9) |
| 7 | `part-07-command-palette.md` | opus | #443 | The command palette on the real editor, shared with the preview: actions and tables (NV-03.1) |
| 7b | `part-07b-palette-columns.md` | opus | #446 | Columns in the palette search: the core's qualified search with column types (NV-03.1) |
| 8 | `part-08-parity-speed-ready.md` | opus | #444 | The palette keeps a chosen column's cursor (D5), pixel comparisons of the bar and the palette, every check green, the pull request ready |

## Status

- [x] Plan drafted 2026-12-05.
- [x] Part 1 Shared presentation parts
- [x] Part 2 Present and stop
- [x] Part 3 Read-only presenting (2026-12-05)
- [x] Part 4 Pen, shapes and eraser (2026-12-05)
- [x] Part 5 Laser and text (2026-12-05)
- [x] Part 6 Bar and cleanup tests (2026-12-05)
- [x] Part 7 Command palette (2026-12-05)
- [x] Part 7b Palette columns (2026-12-06)
- [x] Part 8 Parity, focus fix and ready (2026-12-06)

## Decisions

- D1 (2026-12-05): parts 1 and 6 run on Sonnet, the rest on Opus. Reason: the owner's usage trial; both are mechanical with checkable ends (a move with unit tests, tests from listed steps).
- D2 (2026-12-05): the presentation parts move into `apps/web/src/lib/features/canvas-ui/presentation/` and the palette into `canvas-ui/`, rendered by both editors. Reason: AGENTS.md, the real canvas is built from the preview's own components.
- D3 (2026-12-05): part 7 split; columns move to part 7b. Reason: the real palette needs a core change (a qualified search rule with column types) to list columns as the preview does, too much for one session with the shared palette.
- D4 (2026-12-06): the column test checks what both pages do after Enter on a column (the palette closed, the table selected on the canvas and open in the Tables list with the column's name field shown), not that the name field has focus. Reason: on the preview no element has focus once the palette closes (CI on `46a30b8`, preview side only), the preview wins, and the preview may not change without the owner.
- D5 (2026-12-06): after Enter on a column in the command palette the cursor stays in the column's name field, on both pages; the shared palette runs the chosen entry after the dialog closes and keeps its focus. Reason: the owner's answer to part 7b's question (the preview's own comment intends it).
- D6 (2026-12-06): no presentation speed scenario. Reason: the layer draws only strokes, the laser loop is idle when its trail is empty, and presenting turns pointer events off for the diagram, so a pan does no more work than PF-01.4 measures.

## Handoff

Each part replaces this section when it ends.

- Done: part 8, the last part. The shared palette (`apps/web/src/lib/features/canvas-ui/command-palette.svelte`) keeps the chosen entry in `pendingEntry` and runs it from `handleCloseAutoFocus` (the dialog's `onCloseAutoFocus`, which Bits UI 2.21 calls after the focus trap's listeners are gone), preventing the focus return, so going to a column leaves the cursor in its name on both pages (D5). `command-palette.spec.ts`: the column test expects the `id` name field focused; test 2's existing expectations (the palette closed, the columns hidden) already prove actions still run after the delay, so it is unchanged. New `apps/web/tests/e2e/design-parity-presentation.spec.ts`: the presentation bar (laser pointer, blue thick pen) and the palette (empty search, `orders.`) against the preview, light and dark, all passing. The parity pages' shared style (`tests/e2e/design-parity-pages.ts`, `hiddenStyles`) hid every canvas toolbar, so it now leaves out `[data-presentation-bar]`. Every check on `5d19264` passed (26) after a re-run, CodeQL and performance too. #445 has its description; it is marked ready once CI passes on this commit.
- Left: for the adviser: merge #445, close #444, tick CV-20.1 to CV-20.9 and NV-03.1 (all covered, specs listed in the pull request), fold the plan.
- Decisions: none new.
- Files: `apps/web/src/lib/features/canvas-ui/command-palette.svelte`, `apps/web/tests/e2e/command-palette.spec.ts`, `apps/web/tests/e2e/design-parity-presentation.spec.ts`, `apps/web/tests/e2e/design-parity-pages.ts`, `apps/web/tests/e2e/presentation-drawing.spec.ts`, this README.
- Open questions: for the adviser, not blocking. `presentation-drawing.spec.ts` `CV-20.6 the eraser removes a whole stroke, and Clear all removes every drawing` (preview side) failed on `5d19264` and `91ec376` (2 drawings left after the eraser drag). The trace's screencast shows why: on the preview the whole diagram shifts about 40 px right roughly 1.4 s after presenting starts, after `present()`'s `waitUntilStill` has passed, so the strokes drawn before the shift move away from the fixed point the eraser dragged through. The test now drags the eraser down through the middle of the first stroke's box as drawn, so it no longer depends on where the view is. The late shift itself is on the preview only (the real side passed every run) and its cause was not found (the preview's fit is not animated: `editor-preview-state.svelte.ts` `startPresenting`, `preview-canvas.svelte` `fitBounds`); the preview is not changed without the owner.
