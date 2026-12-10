# arrange-and-undo Arrange and undo for every change (SE-10, SE-04)

Delivers SE-10.1 and SE-04.1 for the 0.1.0 milestone: with several tables selected, Arrange (inspector and context menu) aligns edges, centers, tops, middles or bottoms or spaces three or more evenly, as one undo step, leaving locked tables; every change (move, edit, add, delete, import, paste) undoes with Ctrl/Cmd+Z and redoes with Ctrl/Cmd+Shift+Z. Both exist in part: `features/canvas-ui/arrange-tables.ts`, the several-tables inspector and the canvas context menu (`several-tables-inspector.svelte`, `canvas-context-menu-view.svelte`), and the core's history (`core/ts-core/history.ts`, SE-04.2 to SE-04.4 ticked). The canvas task of this batch: no other canvas task runs beside it.

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue arrange-and-undo part N from docs/plans/tasks/arrange-and-undo/README.md.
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
| Worktree | `worktrees/arrange-and-undo` (runs beside the other 0.1.0 tasks; independent, owner 2026-12-11) | 2026-12-11 |
| Branch | `feat/arrange-and-undo` from `origin/develop` at `91f8589`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#N] summary`, `#N` the feature issue of the criterion the commit serves: SE-10 #399, SE-04 #88 | 2026-12-11 |
| Pull request | #577 (draft; part 3 marks it ready) | 2026-12-11 |
| CI | every part | 2026-12-11 |
| Issues | #399, #88; part sub-issues #574 to #576 (label `part`) under #399, in the Parts table | 2026-12-11 |
| Criteria | SE-10.1, SE-04.1 in `docs/plans/acceptance/01-canvas-editor.md` (SE-04 at line 711, SE-10 at line 755) | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/arrange-and-undo`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- The design preview (`/d/online-shop`, `features/design-preview/`) is the reference: the real editor matches it in look and behavior; where a criterion and the preview disagree, the preview wins: write it in `coverage.md` for the adviser, never change the preview without the owner's approval (ask through a Q in `coverage.md`).
- UI code reaches the core only through `CoreClient` and `CoreSession`.
- Never run Playwright or the performance suite locally; CI runs them. RL-09.2 (`relationships.spec.ts`) and PF-01.5 at 2,000 tables are known near-flakes: re-run them, do not change them here.
- No em-dash characters in any file.
- Do not touch the theme files (`packages/ui/src/theme.css`, the theme toggle) or the commands' key matching (`commands/shortcuts.ts`): the `light-and-dark-theme` and `keyboard-layouts` tasks change them.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `coverage.md` | part 1 writes, parts 2 and 3 fill Result | One row per criterion part: `| Criterion | What it asks | What exists (path:line) | What the design preview does | Gap | Planned in | Result |`; Gap `none` when the code already meets it and only a test is missing |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-audit.md` | opus | #574 | `coverage.md`: SE-10.1 (each align and space action, from the inspector and the context menu, one undo step, locked tables) and SE-04.1 (each change kind: move, edit, add, delete, import, paste, undo and redo by key) against the code and the preview, with the gaps |
| 2 | `part-02-arrange-and-history.md` | sonnet | #575 | The gaps closed as the preview does them, with unit tests naming SE-10.1 and SE-04.1 (arrange geometry, one history step per action, every change kind recorded) |
| 3 | `part-03-e2e-and-ready.md` | opus | #576 | E2e tests on both pages naming SE-10.1 and SE-04.1, the CHANGELOG line if users see a change, every check green, the pull request ready |

The parts run one at a time, in order: 2 and 3 follow part 1's `coverage.md`.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Audit (2026-12-11, `coverage.md`)
- [x] Part 2 Arrange and history (2026-12-11, 3 unit test files)
- [ ] Part 3 E2e and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/arrange-and-undo`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): the plan starts with an audit against the code and the design preview. Reason: much of the editor is built under other features; tests for what exists are cheaper than rebuilding it.
- D3 (2026-12-11): all three parts run on Opus. Reason: canvas behavior and preview parity.
- D4 (2026-12-11, adviser, after part 1): part 2 runs on Sonnet. Reason: part 1 found no code gap; part 2 writes unit tests from `coverage.md`'s exact list and changes code only if a test shows a difference (then it stops and reports, rather than designing a fix).

## Handoff

Each part replaces this section when it ends.

- Done: part 2. Three new unit test files, all passing, no code changed: `lib/features/canvas-ui/arrange-tables.test.ts` (4 tests: six aligns, equal gaps across and down, fewer than three), `lib/commands/table-actions.svelte.test.ts` (4 tests on the real `alignTables` and `distributeTables` over the core worker: one undo step named "3 tables aligned" or "3 tables spread evenly", undo restores, a locked table stays, two tables change nothing), `lib/core/ts-core/history-acceptance.test.ts` (2 tests: move, table rename, column edit, added table, added column, delete, paste and import each one entry that undo reverses and redo repeats exactly; three changes walked back and forth). `coverage.md` Result is filled for all 17 rows with a unit-test line.
- Left: part 3 (e2e in `selection-arrange.spec.ts` and `selection-undo-redo.spec.ts`, "For part 3" in `coverage.md`, then `gh pr ready 577`).
- Decisions: D1 to D4. Finding: no test showed a difference from the criterion, so no code changed and the CHANGELOG needs no line. The locked-table test confirms a locked table counts in the geometry (the others line up with the furthest right edge, not the locked table's).
- Files: the three test files, `coverage.md`, this README. A fresh worktree needs `bunx --bun svelte-kit sync` in `apps/web` before vitest runs.
- Open questions: none. For the adviser: part 3's Code still has to name the preview's column name field and Add column control (see the note in the earlier Handoff).
