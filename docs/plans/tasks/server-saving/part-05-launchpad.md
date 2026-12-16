# Part 5: the launchpad

## Goal

New diagram on the server build's start page opens a dialog with the name, the dialect (MySQL by default) and how to start (Empty, Import SQL, Open a file); Create stays disabled while the name is empty after trimming; Create with Empty creates the document on the server (`POST`, revision 1) before the editor opens `/d/<id>`, which shows the "Start your diagram" card unless it was hidden in that browser; a failed create keeps the dialog open with the reason and the values (DM-07.1, DM-07.2, DM-07.6).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-07.1, DM-07.2, DM-07.6 and CV-24.1; `docs/plans/11-ui-architecture.md` (Dialogs and flows: New diagram).
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The static start page's New diagram (`create-new-diagram.ts`, the new diagram dialog) asks for a place; in server mode the launchpad replaces that dialog (D2).
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-saving`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web` (and the changed packages), `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the server build's Playwright tests) and fix what this part broke.

## Done when

- When the DM-07.1, DM-07.2 and DM-07.6 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
