# Part 3: Driver link and ready

## Goal

`/app/?driver=pgsql` and `driver=mysql` start a new diagram of that dialect, an unknown value MySQL with a notice (DB-05.1); e2e tests for the criteria the UI shows (from `coverage.md`); the CHANGELOG line; every check green; the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` and Handoff from part 2.
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/dialect-criteria`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#N] ...` or `test:[#N] ...`, `#N` from Base), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
