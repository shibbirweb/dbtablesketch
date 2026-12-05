# Part 8: Parity, speed and ready

## Goal

The pixel comparison covers presenting (the bar, a drawing) and the open palette on both pages; the speed check covers presenting if it adds work per frame; every check on the pull request is green and the pull request is marked ready.

## Read first

- `README.md`, and Handoff from part 7.
- `apps/web/tests/e2e/design-parity-pages.ts` and one small comparison as the pattern, for example `design-parity-column-templates.spec.ts`.
- `apps/web/tests/performance/canvas-speed.spec.ts` (`grep -n "test(\|scenario" `).

## Known facts

- Each canvas slice adds its new states to the pixel comparison and its features to the PF-01.5 speed scenarios (PROGRESS.md, Next up, checked 2026-12-05).
- `design-parity-*.spec.ts` files run in CI's `parity` project shards by name.

## Steps

1. Write `apps/web/tests/e2e/design-parity-presentation.spec.ts` following the pattern: presenting with the bar (laser tool, nothing drawn), presenting with one pen stroke and one box drawn at fixed points, and the open command palette, each compared between the preview and the real page.
2. If a comparison differs, fix the real side to match the preview (never the preview), within what parts 2 to 7 built.
3. Speed: if presenting adds per-frame work (the laser loop, the drawing layer), add a presenting pan scenario to `canvas-speed.spec.ts` with the same budget style as the others; otherwise write in Handoff why none is needed.
4. Push, then wait for every check (e2e shards, performance, CodeQL and the rest) on the head commit; fix failures this task caused.
5. Write the pull request description: a short summary, the criteria now fully tested (CV-20.1 to CV-20.9, NV-03.1, each with its spec file), and a test plan as plain bullets. Then `gh pr ready <n>`.

## Done when

- `design-parity-presentation.spec.ts` passes in CI, and every check on the head commit is green.
- The pull request is ready for review, and its description lists each criterion with its test.

## Review before ending

- `gh pr checks <n>` shows no failing or pending check.
- Tick this part in README Status and rewrite README Handoff (criteria to tick, anything left open), and end with the pull request number.
