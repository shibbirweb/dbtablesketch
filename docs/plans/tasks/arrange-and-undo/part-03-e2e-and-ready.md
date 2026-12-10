# Part 3: E2e and ready

## Goal

E2e tests on both pages naming SE-10.1 and SE-04.1, the CHANGELOG line if users see a change, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 3" list).
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/arrange-and-undo`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#399] ...` or `test:[#399] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 577`.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
