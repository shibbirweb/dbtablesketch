# Part 3: One file and ready

## Goal

A test naming PF-03.2 that every performance test and the bundle script read their budgets from `performance-budgets.json`, its `$comment` up to date, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `performance-budgets.json` and Handoff from part 2.
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/performance-budgets`.
2. Follow the Code section.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`test:[#258] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready <pull request>`.

## Done when

- PF-03.2 has a test and the pull request is ready.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
