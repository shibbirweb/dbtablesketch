# Part 2: the real dialog renders the preview's

## Goal

The real editor's Diagram settings renders the same view, filled from the document; Apply writes every changed field (`name`, `description`, `settings`) through the core as one undo step, so one Ctrl/Cmd+Z restores them all; the diagram then has unsaved changes, and after a save and a reload the dialog shows the new values, in static mode and on the server build; autosave stays server only; Apply stays disabled while the name is empty after trimming spaces, with "A diagram needs a name." under the field (D2) (DM-05.1, DM-05.2, the Diagram settings half of DM-08.3).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-05.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/diagram-settings`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`; Rust only if the core changed (fmt, clippy, tests, `cargo clean`). Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the DM-05.1 and DM-05.2 Playwright tests pass in CI on both builds and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
