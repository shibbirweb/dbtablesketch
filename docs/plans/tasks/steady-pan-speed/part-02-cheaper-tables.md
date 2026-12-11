# Part 2: Cheaper tables

## Goal

The name-only table below 25% mounts and paints less, as `findings.md` "For part 2" lists, measured on CI, with the pixels at 10% and 25% unchanged.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `findings.md`: the table rows and "For part 2".
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1 (`findings.md` F1 to F16): a name-only table is 9 elements and 16 text nodes (13 of them spaces between the card's blocks), about 10 Svelte anchors, a Lucide chevron turned by `-rotate-90` with a transition, an `sr-only` label, and an `XYDrag` built for every mounted node, also while presenting. The lasso release at 15% is a 95 to 127 ms task of its own (F14: `onpointerup` 82 to 109 ms of script, the class of every selected `table-collapsed` node changed, 990 to 2,919 elements styled); it alone failed PF-01.5 lasso at 500 tables in the traced run, and untraced the lasso 2,000 scenario misses with 59 ms (F16). The trace roughly doubles long tasks (F16): judge a change by the untraced run.
- (2026-12-11, adviser) D4: C2 changes the collapsed form of the shared `TableCard` (markup yes, pixels no). The parity comparisons of the name-only level are in `design-parity.spec.ts` (the 10% and 25% levels, `comparisonLevels`) and `design-parity-*.spec.ts` for collapsed tables (TB-13.1) and Table names only (CV-22.1); they must stay green.

## Code

Files: `apps/web/tests/performance/canvas-speed-pages.ts` (the lasso release profile, behind `CANVAS_PROFILE=1`), `.github/workflows/ci.yml` (one diagnosis run, on then off), then `apps/web/src/lib/features/canvas/canvas-view.svelte` and `flow-elements.ts` (the selection path), `features/canvas-ui/table-card/table-card.svelte`, `features/canvas/nodes/table-collapsed-node.svelte`, `patches/@xyflow%2Fsvelte@2.0.3.patch` (`dist/actions/drag/index.js`, `package.json`'s `patchedDependencies` already lists it), tests for what changes, `findings.md` Result.

1. C5, the lasso release, first. Profile: behind `CANVAS_PROFILE=1`, record a CPU profile (`Profiler.start` / `Profiler.stop` over CDP, as `d68af8b` did for the pan; `git show d68af8b --stat` then the diff) around the lasso's pointer release in `lassoThenPan`, and print the top 10 functions by self time with their URL and line. Turn it on for one CI run (`ci:[#617] ...`), read it, turn it off in the next commit. Then fix the cause in the selection path: the release must change only the selected tables' and lines' `selected` flag and their marks, not rebuild or remount every node (for example reuse the node objects in `flow-elements.ts` whose data did not change, keep their identity so Svelte Flow's `adoptUserNodes` and the keyed `{#each}` skip them, and check `elevateNodesOnSelect` and the `IdFlags` lasso signals). A Vitest test in `flow-elements.test.ts` that a selection change keeps the identity of the unselected nodes, named `PF-01.5 ...`. Measure: the PF-01.5 lasso lines at 500 and 2,000 tables at 15% (the `lasso` frame and the longest task).
2. C2 (D4): `TableCard`'s collapsed form renders the header only with nothing it never shows (no comment line, no rows block, the resize edges and corners only when selected), no whitespace text nodes between its blocks (Svelte keeps text between tags: put the tags edge to edge or in `{#if}` blocks without spaces), and the chevron as an inline `<svg>` with the path `m9 18 6-6-6-6` (the same pixels as Lucide's chevron-down turned -90 degrees; keep the Lucide icon and its rotation for the expanded card's toggle). Measure: the printed elements and text nodes per table (F11: 9.0 and 16.0 now).
3. C3: at the name-only level the accessible name goes on Svelte Flow's node (`ariaLabel` in `flow-elements.ts`, `NodeWrapper` sets `aria-label`), and the card's `sr-only` span is left out there; the name must stay the `tableAccessibleLabel` text (the e2e tests and `screen-reader-names.spec.ts` that find tables by name, and axe's `label-content-name-mismatch`, which made TH-04 use the span: if axe fails, revert C3 and note it).
4. C4: in the patch, build the node's `XYDrag` on its first `pointerdown` (or only while it is draggable), not on mount; regenerate the patch with `bun patch` (`bun patch @xyflow/svelte`, edit `node_modules/@xyflow/svelte/dist/actions/drag/index.js`, `bun patch --commit`), keeping the existing patch hunks. The drag tests (TB, SE, the CV-19 behavior tests on both pages) stay green.
5. C6 only where pixels stay equal: `transition-[box-shadow,opacity]` and the chevron's `transition-transform` may go at the name-only level; the shadow stays (it shows at 25%).
6. One commit per candidate (`fix:[#617] ...`), each pushed and measured on CI from the untraced `performance` lines; revert one that does not help and write it in Result.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/canvas src/lib/features/canvas-ui`, `bun run check` (never Playwright on the laptop).

## Steps

1. `git pull` on `fix/steady-pan-speed`.
2. Follow the Code section, one candidate per commit (`fix:[#617] ...`), each pushed and measured on CI; revert one that does not help.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Fill Result in `findings.md` for each candidate tried, with the commit and run id.
5. Tick this part in Status, rewrite Handoff, commit and push; wait for CI on the head commit and fix what this part broke.

## Done when

- Each "For part 2" candidate is kept with a measured saving or reverted, with its Result in `findings.md`.
- The parity shards and every e2e shard pass on the head commit.

## Review before ending

- `git diff origin/develop -- performance-budgets.json` is empty.
- Tick this part in README Status and rewrite README Handoff.
