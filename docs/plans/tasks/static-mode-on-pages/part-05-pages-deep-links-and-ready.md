# Part 5: Pages deep links and ready

## Goal

Tests named PG-10.1 in the Pages site's e2e: the static app loads under `/dbtablesketch/app/`, and deep links to `/dbtablesketch/app/d/<id>` load the editor, on a fresh load and a reload. Then every check is green, the pull request has its description and is marked ready.

## Read first

- `README.md` (rules) and Handoff from part 4.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 68 (PG-10.1).
- `website/tests/e2e/site.spec.ts` lines 1 to 95 (the deep link helper and the WS-01.1 and WS-01.3 tests to copy).

## Known facts

- Checked 2026-12-06 on `7867c66`: `website.yml` builds the site with the app under `/dbtablesketch/app/` (`scripts/build-pages-site.ts`) and runs `website/tests/e2e/` with `bun run test:e2e`, served as GitHub Pages serves it. `site.spec.ts:28` to `:46` creates a diagram named "Deep link diagram" in the app to get an id; `:72` to `:93` reload a deep link (WS-01.3).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/static-mode-on-pages`.
2. Follow the Code section; `bun run check`.
3. Commit (`test:[#249] name the Pages deploy and deep link tests PG-10.1`) with Status and Handoff, push, wait for every check (performance, the website jobs and CodeQL too) and fix what this part broke.
4. Write the pull request description (summary, the criteria now fully tested: PG-09.4, PG-10.1 to PG-10.3, test plan as plain bullets) and run `gh pr ready`.

## Done when

- The PG-10.1 tests pass in the `website build` job; every check on the head commit passes; the pull request is ready.

## Review before ending

- Handoff lists each criterion with the tests that cover it, for ticking at the fold.
- Tick this part in README Status and rewrite README Handoff.
