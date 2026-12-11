# Part 3: Publish and stable

## Goal

The publish workflow (a merged release pull request publishes the pre-release with the section word for word) and the stable promote and stable publish workflows with their dry runs, with tests naming DR-04.2's body rule and DR-04.3.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `release-design.md` (its "For part 3" list).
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
