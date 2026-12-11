# Part 2: Prepare release

## Goal

`.github/workflows/prepare-release.yml` and its script under `scripts/release/` (refusal checks, REL-N, the pull request body from `[Unreleased]`, `dry_run`), with tests naming DR-04.1 and DR-04.4.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `release-design.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `ci/release-workflows`.
2. Follow the Code section; fill Result in `release-design.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#275] ...` or `test:[#275] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `release-design.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
