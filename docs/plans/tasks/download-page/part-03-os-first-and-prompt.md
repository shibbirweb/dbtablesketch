# Part 3: the visitor's OS first and the Install with AI prompt

## Goal

The visitor's OS group comes first among the binaries (macOS `aarch64` before `x86_64` unless the browser reports an x86 CPU), the manifest's order with an unknown user agent or without JavaScript, Docker always above (WS-07.5). The Install with AI prompt from one source file shows on `/download/` and the getting started page only with a release (D3), and a test checks the two are the same text and every command in it appears on `/download/` (WS-07.7, WS-05.2).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/08-distribution-website.md`, WS-07.5, WS-07.7 and WS-05.2.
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

- When the WS-07.5, WS-07.7 and WS-05.2 tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or token in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
