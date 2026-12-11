# canvas-pixel-parity The real canvas matches the design preview pixel for pixel (CV-19)

Delivers CV-19.3 and CV-19.4 for the 0.1.0 milestone: both preview samples (the 17-table online shop on PostgreSQL and the Blog on MySQL), opened in the real editor from fixtures, look the same as the preview in element screenshots of every table, group, note and line, light and dark, with only anti-aliased edge pixels differing (CV-19.3); and the same comparison covers every state the preview has (CV-19.4: hover and selection, several tables and the lasso, a selected group, a selected and a hovered line with its handles and popup, a hand-shaped line, enums and badges on both dialects, collapsed and locked tables, issue badges, context menus, the 50% and 25% levels, presentation with drawings, and each preview feature the real canvas has built since). Much of it exists: `apps/web/tests/e2e/design-parity.spec.ts` and the `design-parity-*.spec.ts` files compare both samples at 100% and at the levels of detail, and many states under CV-19.4 and other criteria' IDs. The audit (part 1) finds what is still missing or differs, including the preview's open table header buttons (Show comment fields, Show link details) the real Tables list lacks.

The work is split into 5 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue canvas-pixel-parity part N from docs/plans/tasks/canvas-pixel-parity/README.md.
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
| Worktree | `worktrees/canvas-pixel-parity` (a canvas task; the only feature worktree) | 2026-12-11 |
| Branch | `feat/canvas-pixel-parity` from `origin/develop` at `2a6fa68`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#384] summary` (CV-19 is #384) | 2026-12-11 |
| Pull request | #614 (draft; part 5 marks it ready) | 2026-12-11 |
| CI | every part | 2026-12-11 |
| Issues | #384; part sub-issues #609 to #613 (label `part`) under #384, in the Parts table | 2026-12-11 |
| Criteria | CV-19.3 and CV-19.4 in `docs/plans/acceptance/01-canvas-editor.md` (CV-19 at line 141); the parity rules in `docs/plans/11-ui-architecture.md`, Design preview parity | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/canvas-pixel-parity`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke; read the commit's own checks (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs`) before writing that CI is green.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- The design preview (`/d/online-shop`) is the reference: when the real canvas differs, change the real canvas (or the shared component in `features/canvas-ui/` when both render it and the preview's look stays the same). Never change the preview's look; a difference only the preview could fix goes to `coverage.md` with a recommended option for the adviser.
- New comparisons go in `design-parity-<feature>.spec.ts` files of their own (the `parity` project and its two shards pick them up by name), built from the helpers in `design-parity-pages.ts` (`openBoth`, `compareEveryObject`, `expectNoDifferences`, `themes`, `paritySamples`); each test opens its own pages; never stored baseline images; never a looser threshold than the anti-aliased edge rule.
- Never run Playwright or the performance suite locally; CI runs them. RL-09.2, PF-01.4 and PF-01.5 at 2,000 tables and PF-03.1 are known near-flakes: re-run them once, never raise a budget.
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `coverage.md` | part 1 writes, parts 2 to 5 fill Result | One row per CV-19.3 object kind and per CV-19.4 state, and one per preview feature the real canvas has built: `| Criterion | State or object | Comparison today (spec:line, test title) | What differs or is missing | Planned in | Result |`, then the lists for parts 2 to 4 and the questions for the adviser |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-audit.md` | opus | #609 | `coverage.md`: CV-19.3 and every CV-19.4 state against the existing comparisons, what `compareEveryObject` leaves out, the preview features without a comparison, the real gaps, and the lists for parts 2 to 4 |
| 2 | `part-02-open-table-header.md` | opus | #610 | The preview's open table header buttons (Show comment fields, Show link details) on the real Tables list, with behavior tests on both pages and a comparison |
| 3 | `part-03-missing-states.md` | opus | #611 | The CV-19.4 states and preview features part 1 lists as without a comparison (first half), each with a comparison, and the real canvas fixed where they differ |
| 4 | `part-04-remaining-states.md` | opus | #612 | The rest of part 1's list, the same way, so every CV-19.4 state has a comparison |
| 5 | `part-05-ready.md` | sonnet | #613 | Test titles naming CV-19.3 and CV-19.4 where they cover them, the CHANGELOG line if users notice a change, every check green, the pull request ready |

The parts run one at a time, in order. Parts 3 and 4 split part 1's list; the adviser may move items between them in their Code sections.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Audit (2026-12-11, `coverage.md`)
- [x] Part 2 Open table header (2026-12-11, F34 in `coverage.md`)
- [x] Part 3 Missing states (2026-12-11, C9, C17, F30, F33, F36 in `coverage.md`; Q5 open)
- [ ] Part 4 Remaining states
- [ ] Part 5 Ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/canvas-pixel-parity`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): parts 1 to 4 on Opus, part 5 on Sonnet; the plan starts with an audit. Reason: pixel parity and the canvas states need care; part 5 is titles, the changelog and checks.
- D3 (2026-12-11, adviser, Q1, recommended): the open table header buttons get criteria of their own, CO-12.4 (Show comment fields) and RL-08.2 (link count and Show link details), added to `docs/plans/acceptance/01-canvas-editor.md`; part 2's tests name them, and its comparison names CV-19.4. The owner may change it.
- D4 (2026-12-11, adviser, Q2, recommended): the preview's link suggestion under a column ("Link to ...") stays out of this plan, as #615 (a criterion, the real feature and a comparison of its own).
- D5 (2026-12-11, adviser, Q3, recommended): the Color submenu compares the 6 colors both pages have, one element each; the real menu's extra colors stay the accepted difference.
- D6 (2026-12-11, adviser, Q4, recommended): the CV-19.4 states run on the online shop only; the levels of detail and the enums and badges keep running on both samples.
- D7 (2026-12-11, adviser, Q5, recommended, for the owner): the real index rows (kind, columns, name, grip, `...`; IX-02 to IX-05) stay as they are, a recorded difference from the preview's simpler rows (columns, Unique, Delete); the index list comparison stays `test.fixme` (`design-parity-open-table-header.spec.ts`). The owner may accept it, bring the preview up to the real rows, or ask for the real rows redrawn.

## Handoff

- Done: part 3. New comparisons, each passing in both parity shards: `e2e/design-parity-hand-shaped-line.spec.ts` (C9, both samples, 4 corners), `e2e/design-parity-context-submenus.spec.ts` (C17: Move to group and Arrange whole, the 6 shared colors one `menuitem` each, D5), `e2e/design-parity-canvas-controls.spec.ts` (F30 and F33: canvas toolbar, controls, zoom menu, `...` menu, shown by inline `visibility: visible !important` so the grid and badges stay hidden) and a second test in `e2e/design-parity-open-table-header.spec.ts` (F36: `orders`' Templates, Add index and Add column row and its distance below the columns). `pointOnLine`, `setComparisonStyleOff` and `headerPoint` moved to `design-parity-pages.ts` (exported, imported by `design-parity.spec.ts`). Real fixes: the zoom menu lost Reset all positions (only the `...` menu has it, as the preview); `IndexList` is rendered inside `column-list.svelte` between the columns and the buttons (removed from `table-list-item.svelte`), the buttons `mt-3`, Add index with the preview's classes and list icon. Two CHANGELOG lines under Changed. C9, C17 and F33 needed no real change.
- Left: parts 4 and 5. The index list (F36) is `test.fixme` (`design-parity-open-table-header.spec.ts:133`, on `reviews`) pending Q5. CI: every e2e shard passed on `4e8b307`; `performance` failed once on PF-01.5 at 2,000 tables presenting (a listed near-flake, no presenting or drawing code changed) and was re-run; read the head commit's checks before closing the part.
- Decisions: D1 to D6; none new. Notes: the Color submenu items are `menuitem`, not `menuitemradio` as part 1 wrote; the button row test's title drops "index list" because `orders` has none on either side.
- Files: `apps/web/tests/e2e/` (`design-parity-pages.ts`, `design-parity.spec.ts`, `design-parity-hand-shaped-line.spec.ts`, `design-parity-context-submenus.spec.ts`, `design-parity-canvas-controls.spec.ts`, `design-parity-open-table-header.spec.ts`), `apps/web/src/lib/features/canvas/canvas-controls.svelte`, `apps/web/src/lib/features/tables-panel/` (`column-list.svelte`, `table-list-item.svelte`), `CHANGELOG.md`, `coverage.md`, this README.
- Open questions: none; Q5 taken as D7 by the adviser (2026-12-11), for the owner. Part 3 checked by the adviser (29 of 29 checks on `a018090`, #611 closed); part 4 (#612) has its Code section (2026-12-11).
