# keyboard-and-screen-readers Keyboard and screen reader support (TH-04)

Delivers TH-04.1 to TH-04.5 for the 0.1.0 milestone: every action is reachable by keyboard with visible focus; on the canvas Tab moves between tables (panning to ones out of view), arrow keys move the selected table one grid step (Shift larger) as one undo step per run, Enter opens it in the inspector; canvas objects have accessible names and actions are announced; axe finds no violations on the diagram list, the editor and every dialog; focus is never trapped (Escape returns to the canvas region, F6 and Shift+F6 cycle the regions). Parts of this exist: nudge (SE-11, arrow keys move selected tables), the card's role and name on the preview, axe on several screens (`app-shell.spec.ts`, `theme-light-and-dark.spec.ts` and others), the `InfoTooltip` reachable by Tab (NV-06). Field and card outlines (WCAG 1.4.11) were left here by TH-01.2 (theme D4). The audit (part 1) runs beside the PF-01 canvas task; parts 2 to 5 change the canvas and start only after `large-diagram-rendering` (#591) merges, so two canvas tasks never run at once.

The work is split into 5 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue keyboard-and-screen-readers part N from docs/plans/tasks/keyboard-and-screen-readers/README.md.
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
| Worktree | `worktrees/keyboard-and-screen-readers` (a canvas task; part 1 runs beside PF-01, parts 2 to 5 after #591 merges; owner 2026-12-11) | 2026-12-11 |
| Branch | `feat/keyboard-and-screen-readers` from `origin/develop` at `bacc6da`; every part pulls it first; the adviser merges `develop` in before part 2 | 2026-12-11 |
| Commits | `<type>:[#262] summary` (TH-04 is #262) | 2026-12-11 |
| Pull request | #604 (draft; part 5 marks it ready) | 2026-12-11 |
| CI | every part | 2026-12-11 |
| Issues | #262; part sub-issues #599 to #603 (label `part`) under #262, in the Parts table | 2026-12-11 |
| Criteria | TH-04.1 to TH-04.5 in `docs/plans/acceptance/07-platform.md` (TH-04 at line 74) | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/keyboard-and-screen-readers`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke; read the commit's own checks (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs`) before writing that CI is green.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- The design preview (`/d/online-shop`) is the reference: the real editor matches it in look and behavior; where a criterion and the preview disagree, the preview wins: write it in `coverage.md` with a recommended option (the adviser takes it), never change the preview's look without the owner. Invisible accessibility changes to shared components (roles, names, focus order, `aria-*`) are allowed on both pages when the parity comparisons stay green (owner's approval of such changes for NV-06, D6 of the archived `notes-export-and-tooltips`).
- Never run Playwright or the performance suite locally; CI runs them. RL-09.2, PF-01.5 at 2,000 tables and PF-03.1 are known near-flakes: re-run them.
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `coverage.md` | part 1 writes, parts 2 to 5 fill Result | One row per criterion part (each screen and dialog for TH-04.1 and TH-04.4, each canvas key for TH-04.2, each object kind and action for TH-04.3, each region for TH-04.5): `| Criterion | What it asks | What exists (path:line) | What the design preview does | Gap | Planned in | Result |` |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-audit.md` | opus | #599 | `coverage.md`: TH-04.1 to TH-04.5 against the code and the preview on both pages (keyboard reach and focus per screen and dialog, the canvas keys, names and announcements, axe per screen and dialog, regions and traps), with the gaps and the lists for parts 2 to 5 |
| 2 | `part-02-reach-and-regions.md` | opus | #600 | TH-04.1 and TH-04.5: every action reachable by keyboard with visible focus, no trap, Escape to the canvas region, F6 and Shift+F6 cycling the regions, with tests |
| 3 | `part-03-canvas-keys.md` | opus | #601 | TH-04.2: Tab between tables (panning to ones out of view), arrows one grid step (Shift larger) as one undo step per run, Enter to the inspector, with tests |
| 4 | `part-04-names-and-announcements.md` | opus | #602 | TH-04.3: accessible names for canvas objects and announced actions (a live region), with tests |
| 5 | `part-05-axe-and-ready.md` | sonnet | #603 | TH-04.4: axe with every rule on the list, the editor and every dialog in both themes, the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order; part 2 starts only after #591 (PF-01) merges and `develop` is merged into this branch.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Audit (2026-12-11: `coverage.md`, 22 rows, lists for parts 2 to 5, Q1 to Q6)
- [x] Part 2 Reach and regions (2026-12-11: F6 region cycle, Escape and Tab out of the canvas, Edit link on the real page, table width keys, 9 e2e tests on both pages, `coverage.md` Result for 11 rows)
- [x] Part 3 Canvas keys (2026-12-11: Tab and Shift+Tab between tables in reading order with a pan, Enter and Space open a table in the Tables list, Shift+Enter and Shift+Space pick several, Space selects a note, 5 e2e tests on both pages, `coverage.md` Result for 4 rows)
- [x] Part 4 Names and announcements (2026-12-11: real table nodes are buttons with `aria-pressed`, named by the card's hidden label as on the preview; one `Announcer` and live region says every change by its undo label, a nudge run once, Undone and Redone; 4 e2e tests on both pages, 7 Vitest tests, `coverage.md` Result for 4 rows)
- [ ] Part 5 Axe and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/keyboard-and-screen-readers`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): parts 1 to 4 on Opus, part 5 on Sonnet; the plan starts with an audit. Reason: canvas behavior, focus and screen reader semantics need care; part 5 is axe tests from listed screens.
- D3 (2026-12-11): parts 2 to 5 wait for #591 (PF-01) to merge. Reason: both change the canvas; one canvas task at a time (AGENTS.md, memory).
- D4 (2026-12-11, adviser, Q1, recommended): Enter (and Space) on a focused table selects it and opens it in the Tables list, as the design preview does; TH-04.2 is reworded to "opens it in the Tables list". The owner may change it.
- D5 (2026-12-11, adviser, Q2, recommended): the keyboard behavior (Tab order, Escape to the region, F6 and Shift+F6, the canvas help text) goes on both pages through shared helpers; invisible accessibility changes to shared components, as the owner approved for NV-06; the preview's look stays the same.
- D6 (2026-12-11, adviser, Q3, recommended): lines stay out of the Tab order with no name; a relationship is reached by keyboard through its column's "Edit link to ..." (part 2); TH-04.3 is reworded to "Tables, groups and notes on the canvas have accessible names".
- D7 (2026-12-11, adviser, Q4, recommended): Shift+Enter and Shift+Space on a focused table add it to or take it out of the selection, on both pages.
- D8 (2026-12-11, adviser, Q5, recommended): Alt+ArrowLeft and Alt+ArrowRight narrow and widen the selected table one grid step, Alt+Shift+ArrowRight fits it to its content, one undo step per run, on both pages, listed in the shortcuts sheet.
- D9 (2026-12-11, adviser, Q6, recommended): field and card outlines and focus ring contrast (WCAG 1.4.11) stay out of this task: raising them changes the look of both pages; recorded for the owner as a follow-up in PROGRESS.md.

## Handoff

Each part replaces this section when it ends.

- Done: part 4, TH-04.3 on both pages. (1) Real table nodes (`features/canvas/flow-elements.ts`, `tableNodeFor`): `ariaRole: "button"`, `domAttributes` `aria-pressed` from the selection and no `aria-roledescription`, at every level (full, keys, collapsed, compact, stub). (2) `state/announcer.svelte.ts`: `Announcer` (`message`, `say`: clears, then sets on the next turn with `setTimeout(0)`, so a repeat is read again and several says in one turn leave the last), `setAnnouncerContext`, `useAnnouncer`; Vitest `announcer.svelte.test.ts` (3 tests). (3) `CoreSession` takes it as a second constructor argument (default a new one) and exposes `session.announcer`; `apply` says its label once per `mergeKey` run (`null` always says and ends a run), `applyImport` says the history's undo label ("Import"), `layOutDiagram` its label, `undo` and `redo` say "Undone: <label>" and "Redone: <label>" from the history read after pending edits settle; Vitest "TH-04.3 an applied change is announced by its undo label", "a nudge run is announced once", "undo and redo are announced" in `core-session.svelte.test.ts`. (4) The four action classes dropped `announcement` and call `session.announcer.say(...)` after the apply (their richer wording wins); `index-row.svelte` uses `useAnnouncer()`; `diagram-editor.svelte` has one `sr-only` `aria-live="polite"` paragraph on `announcer.message`. (5) `e2e/screen-reader-names.spec.ts`, 4 tests on both pages. (6) `coverage.md` Result for the 4 TH-04.3 rows.
- Changed from the Code section: (a) Undone and Redone reuse the existing `messages.undoFeedback.undone` and `redone` (same wording, used by the undo toast) instead of new `history.undone` and `history.redone`. (b) The announcer reaches the action classes through `session.announcer` (every class already takes the session), so their Dependencies did not change. (c) The real table node is named by its content, not `ariaLabel`: an `aria-label` on a button whose card shows column text fails axe `label-content-name-mismatch` (`open-and-save.spec.ts:225`; axe counts the shown text even where it is `aria-hidden`, checked on `3a6435b`, where the label came back with the handles hidden and the rule still failed), so `tableAccessibleLabel(table)` (exported from `flow-elements.ts`) goes to the shared card's `accessibleLabel` (its `sr-only` span, as the preview does) in `nodes/table-node.svelte` and `table-collapsed-node.svelte`, and to an `sr-only` span in `table-compact-node.svelte` (its visible name `aria-hidden`). The Vitest checks role, `aria-pressed`, no `ariaLabel` and the label text. (d) Svelte Flow's `Handle` is a `role="button"` "Handle" with `tabindex="-1"`; inside the table's button it failed axe `nested-interactive` and `no-focusable-content` and put "Handle" in the name, so `nodes/table-node.svelte` passes `role`, `aria-label` and `tabindex` as undefined and `aria-hidden="true"` to every `Handle` (its `{...rest}` comes last; no patch). The dots stay pointer only; the keyboard links columns with Edit link to (part 2).
- Left (part 5 in progress: Link column dialog axe finding fixed; spec timeouts and Leave dialog close corrected, Leave dialog test split per theme, CI pending): part 5 (axe on every screen and dialog, CHANGELOG line, pull request ready). Part 4 checked by the adviser (29 of 29 checks on `cd50083`, #602 closed); part 5 (#603) has its Code section (2026-12-11).
- CI: on `136c858` the 8 new e2e tests passed and `open-and-save.spec.ts:225` (axe) failed; `8482da3` (named by content, handles hidden) passed every e2e shard; `3a6435b` tried the node's `aria-label` again (to rule out the `sr-only` span as a cost) and failed axe, so the next commit restores `8482da3`'s canvas files. The performance job missed PF-01.4 and PF-01.5 at 2,000 tables at 15% (and PF-03.1, the SQL import, once) on every commit from `59e8f4c`, with and without the span (2,000 tables at 15%: 9 to 17% dropped frames without it, 12 to 20% with it on comparable runs, up to 33% on a slow one); part 3 recorded the same near-flakes. For the adviser: if they keep failing on re-runs, compare with `develop` before merging. CI on that commit: see the end report.
- Decisions: none new.
- Files: `state/announcer.svelte.ts`, `announcer.svelte.test.ts` (new), `state/core-session.svelte.ts`, `core-session.svelte.test.ts`, `commands/table-actions.svelte.ts`, `column-actions.svelte.ts`, `relationship-actions.svelte.ts`, `index-actions.svelte.ts`, `features/shell/diagram-editor.svelte`, `features/tables-panel/index-row.svelte`, `features/canvas/flow-elements.ts`, `flow-elements.test.ts`, `features/canvas/nodes/table-node.svelte`, `table-collapsed-node.svelte`, `table-compact-node.svelte`, `apps/web/tests/e2e/screen-reader-names.spec.ts` (new), `coverage.md`, this README.
- Open questions: none.
