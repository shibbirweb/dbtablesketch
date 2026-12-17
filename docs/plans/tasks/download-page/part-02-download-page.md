# Part 2: the /download/ page: Docker and the binaries

## Goal

`/download/` exists only when the shown release does: the version, release date and a link to its notes; the Docker command first with its tag from the manifest, a Copy button that puts exactly that command on the clipboard, and `http://localhost:8080` to open (WS-07.3); then one entry per archive grouped by OS with file name, size, download link and SHA-256, one link to `SHA256SUMS` with the check command for each OS and the command that starts the binary (WS-07.4). D2's fixture builds join the website's Playwright.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/08-distribution-website.md`, WS-07.3 and WS-07.4.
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

- When the WS-07.3 and WS-07.4 Playwright tests pass in CI on the `with-release` build, the main build has no `/download/` page and every check on the head commit passes.

## Review before ending

- No secret or token in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
