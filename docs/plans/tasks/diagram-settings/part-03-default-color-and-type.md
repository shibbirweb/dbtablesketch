# Part 3: default table color and default column type

## Goal

Default table color offers Auto and the 12 table colors of TB-04.1, and after Apply the next new table takes it (TB-04.3); default column type offers the dialect's types with their params (`varchar(100)`, `decimal(10, 2)`), after Apply a new column and a new table's `id` column use it (CO-18.2, TB-02.1), and params the type does not allow (`varchar(0)`) show a message under the field and keep Apply disabled (DM-05.3, DM-05.4).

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

- When the DM-05.3 and DM-05.4 tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
