# Part 5: the release starts the site build, axe and links, ready

## Goal

Once `release.yml` has uploaded a release's assets, it starts `website.yml` on `develop`, so `/download/` shows the new release with no new commit, checked by a workflow test (WS-07.6); axe finds no violations on `/download/` and the WS-10.1 link check covers it (WS-07.8). The CHANGELOG line, the pull request description and `gh pr ready`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/08-distribution-website.md`, WS-07.6 and WS-07.8.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/download-page`; `bun install` if `bun.lock` changed.
2. Follow the Code section; in `website/`: `bun test ./scripts ./lib`, `bun run typecheck`; at the root `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the WS-07.6 and WS-07.8 tests pass in CI and the pull request is ready for review and every check on the head commit passes.

## Review before ending

- No secret or token in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
