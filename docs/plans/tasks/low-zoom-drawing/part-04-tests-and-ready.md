# Part 4: Tests and ready

## Goal

The PF-01.6 speed test (5,000 tables at 10% within the PF-01.4 budgets, replacing the measuring spec), e2e tests of the switch (rectangles below the cut-off with many tables, nodes above it, never on the design preview's samples), the final numbers in `measurements.md`, the CHANGELOG line, every check green and the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- Handoff from part 3; `docs/plans/acceptance/07-platform.md` line 49.
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/low-zoom-drawing`.
2. Follow the Code section.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#256] ...` or `test:[#256] ...`), push, wait for CI on the commit (the `performance` job too) and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with its tests.
- PF-01.4 and PF-01.5 still pass; CI passes on the head commit.

## Review before ending

- Re-read D3 and D11 against what was built.
- Tick this part in README Status and rewrite README Handoff.
