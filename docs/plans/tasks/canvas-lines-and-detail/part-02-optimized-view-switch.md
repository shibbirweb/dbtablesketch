# Part 2: the Optimized view switch and the design preview

## Goal

A view preference remembered in this browser, Optimized view, off by default; the Preferences dialog gets a View section with its switch on both canvases, and the server build shows Preferences with only that section (D2); the design preview follows the switch (with it off the preview stays as it is; with it on, levels of detail as PF-01.2 describes). Then the owner looks at the preview (D1) before part 3 (CV-25.1, the preview half of CV-25.2 and CV-25.3).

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

- When the CV-25.1 tests pass in CI on both canvases and in the server build and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
