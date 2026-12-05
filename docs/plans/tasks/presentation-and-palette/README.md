# presentation-and-palette Presentation mode and the command palette

The real editor gets the design preview's presentation mode (CV-20: the
canvas alone, read-only, with drawing tools) and its command palette
(NV-03, Ctrl/Cmd+K), looking and behaving exactly as on `/d/online-shop`.
It does not change the preview's look or behavior, and saving is a later
task.

The work is split into 8 short parts. Run each part in its own new session so the context stays small.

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
| 7 | `part-07-command-palette.md` | opus | #443 | The command palette on the real editor, shared with the preview (NV-03.1) |
| 8 | `part-08-parity-speed-ready.md` | opus | #444 | Pixel comparisons for presenting and the palette, the speed check, every check green, the pull request ready |

## Status

- [x] Plan drafted 2026-12-05.
- [x] Part 1 Shared presentation parts
- [x] Part 2 Present and stop
- [ ] Part 3 Read-only presenting
- [ ] Part 4 Pen, shapes and eraser
- [ ] Part 5 Laser and text
- [ ] Part 6 Bar and cleanup tests
- [ ] Part 7 Command palette
- [ ] Part 8 Parity, speed and ready

## Decisions

- D1 (2026-12-05): parts 1 and 6 run on Sonnet, the rest on Opus. Reason: the owner's usage trial; both are mechanical with checkable ends (a move with unit tests, tests from listed steps).
- D2 (2026-12-05): the presentation parts move into `apps/web/src/lib/features/canvas-ui/presentation/` and the palette into `canvas-ui/`, rendered by both editors. Reason: AGENTS.md, the real canvas is built from the preview's own components.

## Handoff

Each part replaces this section when it ends.

- Done: part 2. The presenting state is shared: `isPresenting`, `presentation` (one `PresentationDrawing`) and `stopPresenting()` (reset drawings, leave full screen) moved from `EditorPreviewState` into `LayoutState` (`state/layout-state.svelte.ts`); the preview keeps its own `startPresenting()`. The real editor starts with the new command `view.present` (`commands/editor-commands.ts`: clears the selection, sets `layout.isPresenting`, fits after the canvas's resize observer has run, two animation frames after `tick()`). The Present button sits in `EditorTopBar`'s `afterViewSwitch` slot in `shell/diagram-editor.svelte`, markup copied from the preview. While presenting the editor hides the top bar, the recovery and read-only banners, both panels and the status bar; `canvas/diagram-canvas.svelte` reads `layout.isPresenting` (through `useLayoutState()`) and renders `PresentationBar` instead of the add toolbar, tips, minimap and controls. Escape stops in the editor's `handleShortcut` before the command registry. Unit tests `state/layout-state.svelte.test.ts` (2); e2e `tests/e2e/presentation-start-stop.spec.ts` (CV-20.1 twice, CV-20.9, both sides). CHANGELOG line under Added.
- Left: parts 3 to 8, in order. Part 3: while presenting, every other key still reaches `commands.runShortcut` (only Escape is caught) and presses on the real canvas still select and move; part 3 copies the preview's `handlePresentationShortcut` into the real editor's `handleShortcut` and stops canvas presses. Drawing undo keys come with part 4; the canvas has no `PresentationLayer` yet.
- Decisions: D1, D2. No new ones.
- Files: `state/layout-state.svelte.ts`, `state/layout-state.svelte.test.ts`, `design-preview/editor-preview-state.svelte.ts`, `commands/command-registry.ts`, `commands/editor-commands.ts`, `shell/diagram-editor.svelte`, `canvas/diagram-canvas.svelte`, `tests/e2e/presentation-start-stop.spec.ts`, `CHANGELOG.md`.
- Open questions: none.
