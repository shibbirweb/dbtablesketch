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
- [x] Part 3 Read-only presenting (2026-12-05)
- [x] Part 4 Pen, shapes and eraser (2026-12-05)
- [x] Part 5 Laser and text (2026-12-05)
- [ ] Part 6 Bar and cleanup tests
- [ ] Part 7 Command palette
- [ ] Part 8 Parity, speed and ready

## Decisions

- D1 (2026-12-05): parts 1 and 6 run on Sonnet, the rest on Opus. Reason: the owner's usage trial; both are mechanical with checkable ends (a move with unit tests, tests from listed steps).
- D2 (2026-12-05): the presentation parts move into `apps/web/src/lib/features/canvas-ui/presentation/` and the palette into `canvas-ui/`, rendered by both editors. Reason: AGENTS.md, the real canvas is built from the preview's own components.

## Handoff

Each part replaces this section when it ends.

- Done: part 5. `drawingColorTokens` and the `TextDraft` type now live in `canvas-ui/presentation/presentation-drawing.svelte.ts`; the layer, the bar (it had a third copy) and the preview import them. The preview's text box moved unchanged into `canvas-ui/presentation/presentation-text-field.svelte` (props `draft`, `zoom`, `onInput`, `onSave`, `onCancel`, bindable `field`; classes `nopan nodrag nowheel` added), rendered by both canvases. In `canvas/canvas-view.svelte`: the laser follows the pointer (`onpointermove` on the container, `moveLaser` plus a `requestAnimationFrame` fade loop that stops when the trail is empty, cancelled in `onDestroy`), the layer gets `now={laserClock}` and `editingStrokeId`; the Text tool opens or edits a text in `handlePresentationPointerDown`, a press anywhere saves an open text first, presses inside `[data-text-draft]` pass through; `ondblclickcapture` edits a text with any tool. The text box sits in its own front `ViewportPortal` (not `aria-hidden`, unlike the drawings' portal, so the focused box stays in the accessibility tree) and a style rule gives it pointer events back. E2e `tests/e2e/presentation-laser-text.spec.ts` (6 tests per side). CHANGELOG line extended. `bun run check` and the presentation and preview vitest pass; CI result is in the commit's checks on #445.
- Left: parts 6 to 8, in order. CV-20 coverage so far, for part 6: CV-20.1 `presentation-start-stop.spec.ts`; CV-20.2 `presentation-read-only.spec.ts`; CV-20.3 and CV-20.6 `presentation-drawing.spec.ts`; CV-20.4 and CV-20.5 `presentation-laser-text.spec.ts`; CV-20.9 partly in `presentation-start-stop.spec.ts` (the full screen toggle); CV-20.7 and CV-20.8 have no test yet.
- Decisions: D1, D2. No new ones.
- Files: `apps/web/src/lib/features/canvas-ui/presentation/presentation-drawing.svelte.ts`, `presentation-layer.svelte`, `presentation-bar.svelte`, `presentation-text-field.svelte` (new), `apps/web/src/lib/features/design-preview/canvas/preview-canvas.svelte`, `apps/web/src/lib/features/canvas/canvas-view.svelte`, `apps/web/tests/e2e/presentation-laser-text.spec.ts`, `CHANGELOG.md`.
- Open questions: none. Deviations from the part file: the text box takes an `onInput` prop instead of mutating its `draft` prop; it renders in its own portal rather than the drawings' `aria-hidden` one; the laser test reads the dot and trail in one `page.evaluate` right after the move (both fade within 600 ms) and also checks the dot is gone afterwards.
