# Part 6: starting from SQL or a file, and dropped files

## Goal

Create with Import SQL creates the empty diagram as Empty does and opens the editor with the Import dialog open; applying fills the diagram, Cancel leaves it empty; Open a file takes a `.dbts.json` file, fills the name and dialect from it and creates it on the server as it is, with a new id when the id exists (409 `diagram_exists`) and the server's reason when it refuses the file; a `.dbts.json` or `.sql` file dropped on the start page opens the launchpad with that start chosen (DM-07.3, DM-07.4, DM-07.5).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-07.3 to DM-07.5 and IM-01.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The start page already has a file drop target (`file-drop-target.svelte`) for static mode's open.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-saving`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web` (and the changed packages), `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the server build's Playwright tests) and fix what this part broke.

## Done when

- When the DM-07.3, DM-07.4 and DM-07.5 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
