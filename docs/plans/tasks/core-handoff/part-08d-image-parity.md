# Part 8d: Image parity

## Goal

A Playwright visual test compares the image renderer with the real canvas on the online shop and blog fixtures at 100%, so the two never drift (11-ui-architecture.md, Image export); the renderer is fixed where they differ.

## Read first

- `README.md`, and Handoff from part 8c.
- `apps/web/tests/e2e/design-parity-pages.ts` and one `design-parity-*.spec.ts` (the comparison pattern).
- The files the Code section names.

## Known facts

- Pixel comparisons go in `design-parity-<feature>.spec.ts`, which the `parity` project and its two CI shards pick up by name (AGENTS.md, Small e2e files), checked 2026-12-06.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Write `apps/web/tests/e2e/design-parity-image-export.spec.ts` as the Code section says (the SVG in Online docs style against a screenshot of the canvas at 100%, the same area, the tolerance the other parity tests use).
3. Push and read the parity shards' results; fix the renderer (not the canvas) until it passes, and record any difference left in Handoff.
4. `bun run check`.
5. Commit (`test:[#141] ...`) with Status and Handoff, push, wait for CI.

## Done when

- The image parity test passes in both parity shards; every other check passes.

## Review before ending

- The comparison covers tables, lines with notation and labels, groups and notes.
