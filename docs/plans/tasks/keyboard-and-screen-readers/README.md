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
- [x] Part 5 Axe and ready (2026-12-11: `axe-every-screen.spec.ts` with the list, the editor in five states on both pages, presentation mode and 11 dialogs and tabs in both themes; one real finding fixed in the Link column dialog; CHANGELOG line; `coverage.md` Result for the 3 TH-04.4 rows)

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

- Done: part 5, TH-04.4. (1) `apps/web/tests/e2e/axe-every-screen.spec.ts` (new): `expectNoAxeViolations` (every default rule, waits for closing menus to be gone), `inBothThemes`, `checkDialog`. Tests: the diagram list; the editor on both pages (plain, a selected table, comments shown, Issues panel, relationship popup); presentation mode (both pages); shortcuts sheet and command palette, About (both pages); Diagram settings and Link column (real page only, the preview has neither dialog); Reset all positions (preview); New diagram; Delete diagram; Leave without saving (one test per theme); a read-only tab. (2) The three existing axe tests now start with "TH-04.4". (3) One real axe finding fixed, invisibly: `features/tables-panel/link-column-dialog.svelte` had its hint `li` inside the `role="listbox"` (`aria-required-children`, `listitem`); the listbox now renders only with matches and the hint is a `p`. No other violations; nothing needed `test.fixme`. (4) CHANGELOG line under Added. (5) `coverage.md` Result for the 3 TH-04.4 rows.
- Left: nothing in this plan. The adviser checks CI on the head commit, closes #603, merges #604 and folds the plan. For the owner (D9): field and card outlines and focus ring contrast (WCAG 1.4.11) as a follow-up.
- CI: the performance job's PF-01.4 and PF-01.5 at 2,000 tables at 15% missed once on `f9aaac2`, a known near-flake that also misses on `develop`; the final head commit's result is in the end report. No budget was raised.
- Decisions: none new.
- Files: `apps/web/tests/e2e/axe-every-screen.spec.ts` (new), `app-shell.spec.ts`, `diagram-list.spec.ts`, `open-and-save.spec.ts` (titles), `features/tables-panel/link-column-dialog.svelte`, `CHANGELOG.md`, `coverage.md`, this README.
- Open questions: none.
