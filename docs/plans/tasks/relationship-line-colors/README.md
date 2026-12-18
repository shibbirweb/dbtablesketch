# relationship-line-colors A color for each relationship line (#836 RL-13)

The owner asked on 2026-12-18 for a color per relationship line: by default a line keeps today's color, and the expanded relationship popup offers a color choice, so the lines of many tables are easier to tell apart. A new feature, RL-13, with three criteria in `docs/plans/acceptance/01-canvas-editor.md`. The design preview (`/d/online-shop`) gets the choice first and the owner looks at it before the real canvas follows (D1).

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue relationship-line-colors part N from docs/plans/tasks/relationship-line-colors/README.md.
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
| Worktree | `worktrees/relationship-line-colors` (the only feature worktree) | 2026-12-18 |
| Branch | `feat/relationship-line-colors` from `origin/develop` at `f562dc0e`; each part pulls it first | 2026-12-18 |
| Commits | `<type>:[#836] summary` | 2026-12-18 |
| Pull request | #840 (draft; part 3 marks it ready) | 2026-12-18 |
| CI | every part | 2026-12-18 |
| Issues | #836 (RL-13); part sub-issues #837 to #839 (label `part`) | 2026-12-18 |
| Criteria | RL-13.1 to RL-13.3 (tests name them; the adviser ticks them at the fold) | 2026-12-18 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/relationship-line-colors`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): RL-09.2, SE-10.1, SE-04.1, WS-02.3, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and `rust (macos-latest)` waiting for a runner until it is cancelled. Never push a commit that changes only this README to dodge a flake; say so in Handoff.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Design preview parity: the preview is the owner's reference; the real canvas matches it. The preview changes only as D1 says. Behavior tests run the same steps on both pages.
- No core or file format change (D2): `relationship.color` and `relationship.update`'s `color` exist in both cores. If a part finds otherwise, it stops and says so.
- Speed: PF-01.4 to PF-01.6 and CV-25.4 keep passing with no budget change.
- App: the changed package's Vitest and `bun run check`. Never run Playwright locally.
- No user-visible change until part 3, which adds the `CHANGELOG.md` line. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/relationship-line-colors/`.

## Shared result files

- `apps/web/src/lib/features/canvas-ui/relationship-popup-view.svelte`, `relationship-line.svelte`, a new `line-colors.ts` (the choices).
- `apps/web/src/lib/features/design-preview/` (`preview-diagram.svelte.ts`, `canvas/relationship-popup.svelte`, `canvas/preview-canvas.svelte`).
- `apps/web/src/lib/features/canvas/` (`relationship-popup.svelte`, `edges/relationship-edge.svelte`, `plain-lines-layer.svelte`).
- `apps/web/src/lib/features/canvas-ui/image-export/svg-lines.ts`, `diagram-svg.ts`.
- `apps/web/tests/e2e/relationships-line-colors.spec.ts`, `design-parity-line-colors.spec.ts`.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-preview-line-colors.md` | opus | #837 | The design preview's popup offers Default and the 12 table colors in its expanded details, and the preview draws a colored line (RL-13.1, RL-13.2 on the preview); then the owner's look (D1) |
| 2 | `part-02-real-canvas-line-colors.md` | opus | #838 | The real canvas: the popup's choice through `relationship.update` as one undo step, saved, drawn on Svelte Flow's lines and the plain lines; behavior tests on both pages and a parity comparison (RL-13.1, RL-13.2) |
| 3 | `part-03-image-export-and-ready.md` | opus | #839 | Image export draws each line in its color (PNG and SVG, both styles), the CHANGELOG line, the pull request ready (RL-13.3) |

## Status

- [x] Plan drafted 2026-12-18.
- [ ] Part 1 Preview line colors, then the owner's look (RL-13.1, RL-13.2): code pushed (`509086d5`), RL-13 tests green in CI; blocked on two parity comparisons of the expanded popup (see Handoff, Open questions)
- [ ] Part 2 Real canvas line colors (RL-13.1, RL-13.2)
- [ ] Part 3 Image export and ready (RL-13.3)

## Decisions

- D1 (2026-12-18, the owner): the design preview gets the line color choice first; part 1 ends at a gate: the adviser shows the owner the preview and starts part 2 only after the owner approves or their changes are made. The owner approved changing the preview for this when describing the feature ("yes. these are correct").
- D2 (2026-12-18, adviser): no core or file format change. A relationship has had `color` (hex or null, DBML ref `color`) since format version 1; both cores' `relationship.update` and `objects.recolor` take it, render data carries it, and the DBML writer already writes it. The choices are the 12 table colors (the owner's choice), stored as the palette's hex as tables store theirs and drawn with the theme token of the same name (`tableColorStyle`), so they read well in both themes; a color from elsewhere is drawn as it is.
- D3 (2026-12-18, adviser default, the owner sees it at the gate): a colored line keeps its color when hovered or selected; its highlight stays the wider stroke, the moving dashes and the highlighted columns. A line with no color keeps today's look in every state (muted, blueprint when highlighted).
- D4 (2026-12-18, adviser default, the owner sees it at the gate): the choice sits in the popup's expanded details under on delete and on update, labeled "Line color", as a row of round swatches like the group color choice: Default first (today's line color, with a slash or ring), then the 12 colors in the palette's order, each with its name as its accessible label and tooltip.

## Handoff

- Done: part 1's code, not ticked (blocked, see Open questions). The shared popup (`canvas-ui/relationship-popup-view.svelte`) takes optional `lineColor` (palette name or null) and `onLineColorChange`; given the callback, its expanded details show a "Line color" fieldset (`data-line-color-choice`) under on delete and on update: radios named `relationship-line-color`, Default first (a muted circle with a slash), then the 12 colors (`lineColorChoices` in the new `canvas-ui/line-colors.ts`, with `PopupLineColor`), each with an sr-only label and a `title`; 13 swatches of 22px fit one row. The shared line (`relationship-line.svelte`) and the line label (`line-label.svelte`) take an optional `color` (a CSS color): set, the `<g>` (and the label) use `style="color: ..."` and `data-line-color` instead of the muted or blueprint class in every state (D3); width, dashes and dimming as before. The ends and the crow's foot circle stroke already follow `currentColor`. The preview: `SampleRelationship.color`, `PreviewDiagram.setRelationshipColor` (one undo step, nothing when unchanged, null deletes the field), passed by `canvas/relationship-popup.svelte` and drawn by `canvas/preview-canvas.svelte` (`lineColorOf`, on the line and its label). The preview's document round trip carries it too (`preview-document.ts` writes the palette hex, `preview-objects.ts` reads a palette hex back). The real canvas passes none of the new props, so it looks as before.
- Drift from the Code section: the preview's own `TableColorName` (`sample-schema.ts`) has only six colors, so the field and `setRelationshipColor` use the palette's 12-color `TableColorName` from `canvas/table-colors.ts`, imported as `PaletteColorName`. `line-label.svelte` gained the `color` prop the Code section implied ("the same color to the line's label").
- Tests: Vitest `RL-13.1` in `line-colors.test.ts` (12 choices in the palette's order) and in `preview-diagram.svelte.test.ts` (set, unchanged, undo, redo, Default clears). Playwright `relationships-line-colors.spec.ts`, preview only (`lineColorSides = ["preview"]`; part 2 adds `"real"`): RL-13.1 (13 radios, Teal recolors the line, undo, redo, Default) and RL-13.2 (selected, resting and hovered keep the color with the wider stroke when highlighted, an uncolored selected line is blueprint, dark theme uses the dark token). Locally: the changed files' Vitest passes and `bun run check` passes except the two unbuilt WASM module imports (this worktree has no WASM build); `diagram-svg.test.ts`, `preview-dialect-switch.test.ts` and `preview-import-source.test.ts` need that build too and fail locally for that reason only.
- Left: the gate (D1), the adviser shows the owner the preview's popup and a colored line; then part 2 (real canvas: pass `lineColor`, `onLineColorChange` and `color` with `tableColorName` and `tableColorStyle`, `relationship.update` with `color` as hex; the plain lines layer; add `"real"` to `lineColorSides`; a parity comparison). Part 2 note: `isLineHighlighted` in `canvas-behavior.spec.ts` reads the `text-blueprint` class, which a colored line does not carry.
- Decisions: D1 to D4 hold; none added.
- Files: `apps/web/src/lib/features/canvas-ui/line-colors.ts`, `line-colors.test.ts`, `relationship-popup-view.svelte`, `relationship-line.svelte`, `line-label.svelte`; `design-preview/sample-schema.ts`, `preview-diagram.svelte.ts`, `preview-diagram.svelte.test.ts`, `preview-document.ts`, `preview-objects.ts`, `canvas/relationship-popup.svelte`, `canvas/preview-canvas.svelte`; `apps/web/src/lib/i18n/en.ts`; `apps/web/tests/e2e/relationships-line-colors.spec.ts`.
- CI on `509086d5`: every check passed (the RL-13 tests in the app shards, performance, CodeQL) except `e2e (parity 2/2)` and so `passed`: `design-parity.spec.ts:582` (a selected line's popup, expanded) and `:697` (RL-12.5 hand-shaped line's expanded popup and menu), both themes, after a retry. The expanded popup is 352 by 323 on the preview and 352 by 271 on the real canvas: the Line color row, which the real canvas's popup gets only in part 2. The second test's "hand-shaped line menu: 8 of 35168 pixels" is most likely the taller popup showing at the menu's edge (it passed on `a0c08cc2`).
- Open questions: (1) Part 1's Done when asks that the real canvas's parity comparisons still pass unchanged, which cannot hold while only the preview's popup has the row. Options for the adviser: (a, recommended) accept these two comparisons red until part 2, whose Done when requires them green again (the pull request is a draft, nothing reaches `develop` before part 3); (b) have the two comparisons hide `[data-line-color-choice]` until part 2 (a test change that part 2 reverts); (c) move the real canvas's popup wiring into part 1 (changes D1's order). (2) The preview's end labels (Labels notation, `.relationship-label` text) have no fill rule on the preview, only on the real canvas (`canvas-view.svelte` ~2633), so they may inherit the board svg's `fill="none"` (verify at the gate); on the real canvas they follow the line's color.
