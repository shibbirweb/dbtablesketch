# Part 3: Budgets green and ready

## Goal

The landing page meets every WS-10.3 budget in CI without changing what it shows, every check on the head commit passes, and the pull request has its description and is marked ready.

## Read first

- `README.md` (rules) and Handoff from part 2 (the scores and the costly audits).
- Only the landing page files the costly audits point to.

## Known facts

- None yet.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/website-tests`.
2. Follow the Code section; `bun run check` and `cd website && bun run test` pass.
3. Commit with Status and Handoff, push, wait for every check (performance, the website jobs and CodeQL too) and fix what this part broke.
4. Write the pull request description (summary, the criteria now fully tested: WS-10.1 to WS-10.3, test plan as plain bullets) and run `gh pr ready`.

## Done when

- The WS-10.3 test passes in `website build` with every median at least 90; every check on the head commit passes; the pull request is ready.

## Review before ending

- Handoff lists each criterion with the tests that cover it, for ticking at the fold.
- Tick this part in README Status and rewrite README Handoff.
