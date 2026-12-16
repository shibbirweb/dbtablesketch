# Part 2: release.yml builds and smoke-tests every target

## Goal

`release.yml` builds the app and WASM once (D2), then the server in release mode for each of the five targets on its own runner (D1), packs it with part 1's script and smoke-tests the archive there: unpacked, with an empty data folder the binary starts, `/api/health` answers 200 within 30 seconds, `/` answers the app's HTML and one hashed script file answers 200, `--version` prints the tag's version, and the Linux binaries are statically linked; the tag check runs before any build; a pull request that changes `release.yml` or its scripts runs it as a dry run (DR-05.1, DR-05.2, DR-05.3, DR-05.9).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/08-distribution-website.md`, DR-05.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Nothing is published from this branch (Rules); the publish half is proven by the workflow tests and the dry run.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/release-build`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/release`, `bun run check`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the dry run of `release.yml` on this pull request builds and smoke-tests all five targets, the new script tests pass and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
