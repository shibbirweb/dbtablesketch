# Part 4: End-to-end tests and ready

## Goal

`apps/web/tests/e2e/performance-memory-panel.spec.ts` with tests naming PF-02.1 to PF-02.3, the CHANGELOG line, every check green (performance and CodeQL too), the pull request description and `gh pr ready`.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- Handoff from part 3; `docs/plans/acceptance/07-platform.md` lines 54 to 56.
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/memory-panel`.
2. Follow the Code section.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#257] ...` or `test:[#257] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
