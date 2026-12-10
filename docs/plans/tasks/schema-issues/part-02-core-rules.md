# Part 2: Core rules

## Goal

The core's gaps from `coverage.md` closed, and one unit test per issue code naming EX-12.1: the code is reported with its object ids after a change, and cleared after the fix.

## Read first

- `README.md` (rules, decisions) and the Handoff from part 1.
- `coverage.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/schema-issues`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the core's Vitest tests for the files changed, and `bun run check`.
4. Commit (`feat:[#245] ...` or `test:[#245] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- Every EX-12.1 row in `coverage.md` has a Result naming its test.
- CI passes on the head commit.

## Review before ending

- Re-read the EX-12.1 line against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
