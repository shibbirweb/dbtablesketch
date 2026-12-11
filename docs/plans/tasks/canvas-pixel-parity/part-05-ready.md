# Part 5: Ready

## Goal

Every comparison covering CV-19.3 or CV-19.4 names it in its title, the CHANGELOG line if users notice a change, every check green, the pull request ready (`gh pr ready`).

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 5" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1's "For part 5" in `coverage.md` lists the titles to rename and the stale texts; the line numbers there are from before parts 3 and 4, so find each test by its title with `grep -n` instead.
- (2026-12-11, adviser) Title rule: keep the existing ID first and add `CV-19.4` after it, as `e2e/design-parity-column-issues.spec.ts` names two IDs (`CO-09.6 ... and CO-03.3 ...`). Example: `TB-13.1 and CV-19.4 a collapsed table and the lines meeting its header match the design preview in the ${theme} theme`. Change titles only, nothing else in those tests.
- (2026-12-11, adviser) D7: the index list comparison stays `test.fixme`; leave it. Two CHANGELOG lines already exist from parts 2 and 3; add one only if part 4 changed something users see and left no line.

## Code

Files: `apps/web/tests/e2e/design-parity.spec.ts`, `design-parity-column-attributes.spec.ts`, `design-parity-mysql-enums.spec.ts`, `design-parity-enum-values.spec.ts`, `design-parity-postgresql-enums.spec.ts`, `design-parity-presentation.spec.ts` (titles only), `design-parity-pages.ts` (the left-out comment only), `docs/plans/11-ui-architecture.md` (Design preview parity), `coverage.md`, this README.

1. Rename these titles to name `CV-19.4` after their own ID: in `design-parity.spec.ts` the tests starting `TB-13.1`, `TB-14.1`, `CV-23.1`, `RL-04.3`, `RL-12.5`; in `design-parity-column-attributes.spec.ts` both `CO-04.3` tests; `CO-09.4` in `design-parity-mysql-enums.spec.ts`; `CO-09.3` in `design-parity-enum-values.spec.ts`; `CO-09.5` in `design-parity-postgresql-enums.spec.ts`; `CV-20.1` in `design-parity-presentation.spec.ts`.
2. In `design-parity-pages.ts`, correct the comment listing what the comparison leaves out (find it with `grep -n "left out\|leaves out\|hidden" design-parity-pages.ts`) so it names only what `hiddenStyles` hides today (the grid, issue badges, the canvas toolbar and controls, the real minimap) and where each is compared, as `coverage.md` C1 and C2 say.
3. In `docs/plans/11-ui-architecture.md`, Design preview parity: the same correction, and add the new comparison files to its list of states: `design-parity-open-table-header.spec.ts`, `design-parity-hand-shaped-line.spec.ts`, `design-parity-context-submenus.spec.ts`, `design-parity-canvas-controls.spec.ts`, `design-parity-presentation-drawings.spec.ts`; and one line for D7 (the index rows, a difference recorded for the owner).
4. Run `bun scripts/acceptance.ts` and `bun run check`; both pass. Fill Result in `coverage.md` for the For part 5 rows.
5. Tick part 5 in Status, rewrite Handoff, commit (`test:[#384] the parity comparisons name CV-19.4 where they cover it`) and push.
6. Wait for CI on the head commit; read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs`, 29 runs, every one success; re-run a known near-flake once with `gh run rerun <run id> --failed`).
7. Write the pull request description with `gh pr edit 614 --body-file <file in ~/prefetch/dbtablesketch/canvas-pixel-parity/>`: Summary bullets (CV-19.3 and CV-19.4, CO-12.4 and RL-08.2, the real fixes from parts 2 to 4, D4 #615 and D7 in one line each), a Test plan of plain bullets naming the new spec files, no checkboxes, no tool or model names, no closing keywords. Then `gh pr ready 614`.

Local checks: `bun scripts/acceptance.ts`, `bun run check` (never Playwright on the laptop).

## Steps

1. `git pull` on `feat/canvas-pixel-parity`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#384] ...`, `fix:[#384] ...` or `test:[#384] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
