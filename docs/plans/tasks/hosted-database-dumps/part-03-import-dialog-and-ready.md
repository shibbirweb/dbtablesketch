# Part 3: Import dialog and ready

## Goal

An e2e test (real page, a spec file of its own) that a hosted dump opened in the import dialog shows the detected dialect and imports; the CHANGELOG line; every check green; the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `dump-shapes.md` (its "For part 3" list) and Handoff from part 2.
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/hosted-database-dumps`.
2. Follow the Code section.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`test:[#52] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready <pull request>`.

## Done when

- The e2e test names DB-03.1 and the pull request is ready.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
