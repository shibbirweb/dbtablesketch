# Part 4: the landing page's Self-host button and quick start tabs

## Goal

When the shown release has a Docker image, the hero has a Self-host button next to Open the app that opens `/download/`, and the quick start gains a Docker tab with WS-07.3's command from the same source and a Binaries tab linking `/download/`; without one, neither, and no link to `/download/` anywhere, so WS-02.1 stays true (WS-07.9, tested on D2's builds with and without a release).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/08-distribution-website.md`, WS-07.9 (and WS-02.1, which must stay true).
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

- When the WS-07.9 tests pass in CI on both fixture builds and the landing page tests still pass and every check on the head commit passes.

## Review before ending

- No secret or token in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
