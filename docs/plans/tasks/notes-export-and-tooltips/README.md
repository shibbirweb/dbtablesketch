# notes-export-and-tooltips Notes in image exports, never in SQL, and info tooltips on click (SN-05, NV-06)

Delivers SN-05.1 and NV-06.1 for the 0.1.0 milestone: notes appear in image and SVG exports and never in SQL export; info icons open their tooltip on click and keyboard activation, not only on hover. The exporters live in `core/ts-core/export/` (SQL, DBML, JSON) and the image export in `features/import-export/` and the shared export dialog (`features/canvas-ui/export-dialog/export-dialog.svelte`); info icons are spread over the UI. Independent of the other tasks running beside it. Not in this plan: new export formats.

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue notes-export-and-tooltips part N from docs/plans/tasks/notes-export-and-tooltips/README.md.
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
| Worktree | `worktrees/notes-export-and-tooltips` (runs beside the other 0.1.0 tasks; independent, owner 2026-12-11: "use multi session with worktree for complete tasks in parallel") | 2026-12-11 |
| Branch | `feat/notes-export-and-tooltips` from `origin/develop` at `9386463`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#N] summary`, `#N` the feature issue of the criterion the commit serves: SN-05 #84, NV-06 #99 | 2026-12-11 |
| Pull request | #572 (draft; part 3 marks it ready) | 2026-12-11 |
| CI | every part | 2026-12-11 |
| Issues | #84, #99; part sub-issues #567 to #569 (label `part`) under #84, in the Parts table | 2026-12-11 |
| Criteria | SN-05.1, NV-06.1 in `docs/plans/acceptance/01-canvas-editor.md` (SN-05 at line 679, NV-06 at line 797) | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/notes-export-and-tooltips`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- The design preview (`/d/online-shop`, `features/design-preview/`) is the reference: the real editor matches it in look and behavior; where a criterion and the preview disagree, the preview wins: write it in `coverage.md` for the adviser, never change the preview.
- UI code reaches the core only through `CoreClient` and `CoreSession`.
- Never run Playwright or the performance suite locally; CI runs them. RL-09.2 (`relationships.spec.ts`) is a known flake: re-run it, do not fix it here.
- No em-dash characters in any file.
- Do not touch `features/shell/menu-bar.svelte`, `left-panel.svelte`, `features/canvas/` or `locateTable` (other tasks change them now).

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `coverage.md` | part 1 writes, parts 2 and 3 fill Result | One row per criterion: `| Criterion | What it asks | What exists (path:line) | What the design preview does | Gap | Planned in | Result |`; Gap `none` when the code already meets it and only a test is missing |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-audit.md` | opus | #567 | `coverage.md`: SN-05.1 (notes in PNG and SVG exports, absent from SQL) and NV-06.1 (every info icon in the UI, how it opens today) against the code and the design preview, with the gaps |
| 2 | `part-02-fixes-and-unit-tests.md` | opus | #568 | The gaps closed from the audit's exact list (one shared info tooltip behavior if the icons differ), unit tests naming SN-05.1 for the SQL exporter |
| 3 | `part-03-e2e-and-ready.md` | sonnet | #569 | E2e tests naming SN-05.1 (an SVG export holds the note, a PNG export is taken with notes shown) and NV-06.1 (click and keyboard open a tooltip), the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order: 2 and 3 follow part 1's `coverage.md`.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Audit (2026-12-11, `coverage.md`; Q1 open for the adviser)
- [ ] Part 2 Fixes and unit tests (stopped after item 4 of `coverage.md` "For part 2": blocked on Q2, item 5 left)
- [ ] Part 3 E2e and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/notes-export-and-tooltips`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): the plan starts with an audit against the code and the design preview, as the dialect and schema issue plans did. Reason: much of the editor is built under other features; tests for what exists are cheaper than rebuilding it.
- D3 (2026-12-11): part 1 on Opus, parts 2 and 3 on Sonnet. Reason: both criteria are small; once the audit lists the exact gaps, the fixes and tests are mechanical (the adviser may move part 2 to Opus if the audit finds a design question).
- D4 (2026-12-11, owner, Q1 of `coverage.md`, option A): one shared `InfoTooltip` for the linked file badge and the table card's table and column comment icons, on both pages; the owner approves these shared components changing on the design preview too. The `AI`, `=` and enum markers keep their native `title`. Behavior: hover opens as today, a click or Enter/Space on focus toggles, Escape, a click outside or blur closes; a click on an icon never selects or drags its table.
- D5 (2026-12-11, adviser): part 2 runs on Opus, not Sonnet (D3 allowed it). Reason: D4 puts focus and clicks inside a canvas node, and the parity comparisons must stay green.
- D6 (2026-12-11, adviser, Q2 of `coverage.md`, option A): the card's comment icons are reachable by Tab: `aria-hidden` moves from the header and rows onto their other children, so only the comment icons (with their labels) are exposed, and the editor's axe tests stay clean. Reason: NV-06.1 asks for keyboard activation, which option B (click only) would not give; the change is invisible, so it stays within D4's approval. The card's look and the parity comparisons must not change.

## Handoff

Each part replaces this section when it ends.

- Done: part 2, items 1 to 4 of `coverage.md` "For part 2". SN-05.1 unit tests: MariaDB added to the SQL loop and the test renamed (`core/ts-core/export/export.test.ts:358`); new "SN-05.1 the SVG draws every note of the diagram with its text" in `features/canvas-ui/image-export/diagram-svg.test.ts` (both fixtures, Online docs and Print), commit `566d6cd`. New shared `components/info-tooltip.svelte` (D4's behavior: hover and focus open as before; click, touch, Enter and Space toggle; Escape, a click outside and blur close; a press stops propagation; the shared tooltip's own pointerdown still runs so a pending hover open never reopens it after a click closed it); `features/diagrams/linked-file-badge.svelte` uses it on both pages, commit `ad9f362`. Handlers are composed by hand, not with `mergeProps`, since `bits-ui` is not a dependency of `apps/web`. Local checks: the two test folders pass, `bun run check` passes; CI passed on `ad9f362` (CI and Website).
- Left: item 5 (the table card's comment icons) after Q2 is answered; then tick part 2. Part 3 follows.
- Decisions: D1 to D5. None new; Q2 asks for one.
- Files: `apps/web/src/lib/components/info-tooltip.svelte` (new), `apps/web/src/lib/features/diagrams/linked-file-badge.svelte`, the two test files above, `coverage.md` (Result for SN-05.1 SVG and SQL and the linked file; Q2).
- Open questions: Q2 in `coverage.md`: the card's header and rows are `aria-hidden`, and comment lines are hidden by default, so a Tab-reachable comment icon fails axe's `aria-hidden-focus` in the editor's axe tests. A (suggested): move `aria-hidden` onto the other children so only the comment icons are exposed and Tab reaches them. B: `tabindex="-1"`, click only, like the card's chevron and issue badge.
