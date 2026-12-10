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
- [ ] Part 2 Fixes and unit tests
- [ ] Part 3 E2e and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/notes-export-and-tooltips`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): the plan starts with an audit against the code and the design preview, as the dialect and schema issue plans did. Reason: much of the editor is built under other features; tests for what exists are cheaper than rebuilding it.
- D3 (2026-12-11): part 1 on Opus, parts 2 and 3 on Sonnet. Reason: both criteria are small; once the audit lists the exact gaps, the fixes and tests are mechanical (the adviser may move part 2 to Opus if the audit finds a design question).
- D4 (2026-12-11, owner, Q1 of `coverage.md`, option A): one shared `InfoTooltip` for the linked file badge and the table card's table and column comment icons, on both pages; the owner approves these shared components changing on the design preview too. The `AI`, `=` and enum markers keep their native `title`. Behavior: hover opens as today, a click or Enter/Space on focus toggles, Escape, a click outside or blur closes; a click on an icon never selects or drags its table.
- D5 (2026-12-11, adviser): part 2 runs on Opus, not Sonnet (D3 allowed it). Reason: D4 puts focus and clicks inside a canvas node, and the parity comparisons must stay green.

## Handoff

Each part replaces this section when it ends.

- Done: part 1. `coverage.md` audits SN-05.1 (SVG, PNG, SQL, plus DBML, JSON and scoped images outside the criterion) and NV-06.1 (the linked file badge, the table card's comment icons and markers, the elements that are not info icons, the memory summary) against the code and the design preview, with `path:line` evidence, a "For part 2" list and a "For part 3" list. SN-05.1 is met in code: images draw every note, SQL never writes one, and a unit test named SN-05.1 already covers SQL for MySQL and PostgreSQL (`export.test.ts:358`); only tests are missing (MariaDB in that loop, an SVG unit test, e2e). NV-06.1 is not met: no element opens a tooltip on click or Enter or Space (the linked file badge's Bits tooltip opens on hover and focus and closes on click; the card's comment icons are hover-only native `title`s). No code changed.
- Left: Q1 answered by the adviser (and the owner, since every info element is shared with the design preview), then part 2 (items 1 and 2 of its list hold whatever Q1 says), then part 3.
- Decisions: D1 to D3; D4 (owner, option A) and D5 (part 2 on Opus) added after part 1. Suggestion in Q1: option A (linked file badge and the card's comment icons through one shared `InfoTooltip`), which makes part 2 canvas behavior, so Opus instead of Sonnet (D3 allows the move); option B keeps part 2 on Sonnet.
- Files: `coverage.md` (new), this README.
- Open questions: Q1 in `coverage.md`: which elements count as NV-06.1's info icons (A, B or C) and whether the owner approves the shared components changing on the design preview too.
