# Part 2: Viewport and detail

## Goal

PF-01.1 and PF-01.2 gaps from `coverage.md` closed as the design preview does them, with unit tests naming them.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part N" list for this part).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1: PF-01.1 (the viewport path, the patched light index) and PF-01.2's cut-offs and keys level already work; only tests are missing. The name-only level differs from the design preview, which draws its Table names only card there; D3 (the recommended option of Q1, accepted by the adviser) makes the real canvas draw that form below 25%.

## Code

Files: `features/canvas/canvas-geometry.test.ts`, `features/canvas/flow-elements.test.ts`, `state/diagram-index.svelte.test.ts` (or `core-session.svelte.test.ts`), `state/render-cache.svelte.test.ts`, `features/canvas/flow-elements.ts`, `features/canvas/diagram-canvas.svelte`, `coverage.md`.

1. `coverage.md` "For part 2" items 1 to 4 (unit tests for what already works), one commit.
2. Item 5 (D3): the name-only level as the preview's Table names only form, with its unit test, one commit.
3. After the push, read the commit's own checks: the `performance` job (PF-01.4, PF-01.6) and both parity shards must pass; if the performance numbers move past a budget, do not raise it: write the numbers in Handoff and end blocked.
4. Fill Result in `coverage.md` for the rows closed.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/canvas src/lib/state`, `bun run check`.

## Steps

1. `git pull` on `feat/large-diagram-rendering`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#256] ...` or `test:[#256] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
