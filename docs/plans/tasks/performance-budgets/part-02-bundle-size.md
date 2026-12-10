# Part 2: Bundle size

## Goal

A script that measures the built app's JavaScript (the start page's first load and the total, gzip), its budgets in `performance-budgets.json`, a CI step that fails over budget, and tests naming PF-03.1.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `performance-budgets.json` and Handoff from part 1.
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/performance-budgets`.
2. Follow the Code section.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`ci:[#258] ...` or `test:[#258] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The bundle budgets are checked in CI with tests naming PF-03.1.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
