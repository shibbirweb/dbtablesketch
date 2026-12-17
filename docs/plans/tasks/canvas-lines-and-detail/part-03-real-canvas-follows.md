# Part 3: the real canvas follows Optimized view

## Goal

With Optimized view off the real canvas keeps every row at every zoom (no levels of detail, no rectangles); with it on, today's PF-01.2 levels and PF-01.6 rectangles, switching at once without a reload; the PF-01.4 to PF-01.6 speed specs switch it on (D3) (CV-25.2, CV-25.3).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/01-canvas-editor.md` CV-25 and `07-platform.md` PF-01.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/canvas-lines-and-detail`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`; Rust only if the core changed (fmt, clippy, tests, `cargo clean`). Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the CV-25.2 and CV-25.3 tests and the PF-01.4 to PF-01.6 speed checks pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
