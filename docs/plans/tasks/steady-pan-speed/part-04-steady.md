# Part 4: Steady

## Goal

The `performance` job passes on 3 runs of the head commit with no task over 50 ms at 2,000 tables and no budget changed, every check green, the CHANGELOG line, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `findings.md` (the Result column of parts 2 and 3).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) The adviser adds facts here from parts 2 and 3 just before this part.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `fix/steady-pan-speed`.
2. Follow the Code section.
3. Read the `performance` job on 3 runs of the head commit (the push and two `gh run rerun <run id> --failed` or full re-runs); write the three runs' 2,000 tables at 15% lines in `findings.md`.
4. CHANGELOG line under `## [Unreleased]`, `### Changed`, if users notice (a smoother pan on very large diagrams zoomed out counts).
5. Every check on the head commit green (29 check runs); the pull request description (Summary bullets, a Test plan of plain bullets, no checkboxes, no closing keywords); tick this part in Status, rewrite Handoff, commit and push; `gh pr ready <n>`.

## Done when

- The `performance` job passes on 3 runs of the head commit with no task over 50 ms at 2,000 tables, and `findings.md` holds the three runs' lines.
- Every check passes on the head commit, and the pull request is ready.

## Review before ending

- `git diff origin/develop -- performance-budgets.json` is empty.
- Tick this part in README Status and rewrite README Handoff.
