# Part 3: Panel, export and ready

## Goal

The Issues panel lists every core issue and a click locates its object; tables with issues show a badge; the export dialog shows the issue count and exports anyway; issues never block editing or saving (EX-12.2, EX-12.3). E2e tests on both pages where the preview has the feature, the CHANGELOG line, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 3" list) and Handoff from part 2.
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/schema-issues`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#245] ...` or `test:[#245] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push; then `gh pr ready <pull request>`.

## Done when

- EX-12.2 and EX-12.3 have tests naming them, and `coverage.md` Result is filled for every row.
- CI passes on the head commit and the pull request is ready.

## Review before ending

- Re-read the criteria lines against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
