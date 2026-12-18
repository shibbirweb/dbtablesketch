# Part 2: line colors on the real canvas

## Goal

The real canvas matches the preview: the popup's Line color choice changes `relationship.color` through `relationship.update` as one undo step, saved with the diagram, and every line the real canvas draws (Svelte Flow's lines and the plain lines layer) uses its color in every state (D3). The behavior tests of part 1 run on both pages, and a parity comparison covers a colored line (RL-13.1, RL-13.2).

## Read first

1. This plan's README (Rules, D1 to D4, Handoff: what part 1 built and the owner's answer at the gate).
2. `docs/plans/acceptance/01-canvas-editor.md` RL-13, CV-19.4.
3. `apps/web/src/lib/features/canvas/relationship-popup.svelte`, `edges/relationship-edge.svelte`, `plain-lines-layer.svelte`, `table-colors.ts`, `relationship-kinds.ts` (how popup changes become operations).
4. `apps/web/tests/e2e/relationships-line-colors.spec.ts` (part 1) and an existing small `design-parity-*.spec.ts` to copy.

## Known facts

1. Detailed by the adviser just before this part starts, from part 1's Handoff and the owner's look.

## Code

1. Detailed by the adviser just before this part starts, from part 1's Handoff.

## Steps

1. `git pull` on `feat/relationship-line-colors`; `bun install` if `bun.lock` changed.
2. Follow the Code section; the app's Vitest for the changed files and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the RL-13.1 and RL-13.2 tests pass on both pages in CI, the new parity comparison passes and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
