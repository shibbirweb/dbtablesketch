# Part 1: Measure

## Goal

`findings.md`: what each mounted name-only table and line below 25% costs and what the base frame at about 800 tables is made of, from the markup and one CI diagnosis run, with the candidates ranked by expected saving and parity effect, and the lists for parts 2 and 3.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `docs/plans/archive/canvas-pixel-parity/README.md` D9 and D10 (`grep -n "^- D9\|^- D10"`) and `coverage.md` row P1 (`grep -n "^| P1"`); not the rest of that folder.
- `docs/plans/archive/large-diagram-rendering/README.md` D3, D8, D12 (`grep -n "^- D3\|^- D8\|^- D12"`).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) At 15% with 2,000 tables the view builds 507 to 829 tables and 478 to 777 lines (the presenting scenario has the most). Part 6's trace of a 71.8 ms task at 829 tables: script 20.0 ms, Paint 16.3 ms, Layerize 10.5 ms, GC 7.6 ms, Layout 4.8 ms, style 4.0 ms, hit testing 1.9 ms; at 35% Paint and Layerize were 5 to 10 ms, at 100% 1 to 3 ms. Only inserted and removed elements were restyled (234 to 762 a task). Each pan mounts about 2,500 text nodes and 880 `svelte-flow__edge-wrapper` SVGs.
- (2026-12-11, adviser) Below 25% every table is the `table-collapsed` node (`features/canvas/nodes/table-collapsed-node.svelte`, 57 lines), which renders the full shared `TableCard` (`features/canvas-ui/table-card/table-card.svelte`, 397 lines) with `isCollapsed: true`: the card has `shadow-sm`, `hover:shadow-md`, `transition-[box-shadow,opacity]`, rounded corners, a 3 px colored top border, an `sr-only` label, the column count, an issue badge, a lock badge and the collapse toggle (`grep -n "shadow\|{#if" table-card.svelte`). Every line is `features/canvas/edges/relationship-edge.svelte` (519 lines) around `features/canvas-ui/relationship-line.svelte` (123 lines; ends as `<text>` or marker `<path>` and optional `<circle>` while `showsEnds`), plus `LineLabel` when labelled; below 25% the hit area path is left out (`isPickable`), and from 500 lines built the ends are left out too (D12).
- (2026-12-11, adviser) On `2a6fa68` (before #614) the 2,000 table runs had 5.9 to 8.2% dropped and one 52 ms task; on `a3d4815` 6.2 to 32% dropped by runner, so the runners vary a lot and the margin is small. #614 changed the Tables list and the open table, not the canvas nodes; check that no Tables list work runs during a pan (for example `linkCountOfTable` or `attachedLinksOf` per table on a viewport change) and write it as a row either way.
- (2026-12-11, adviser) The diagnosis run: `CANVAS_PROFILE=1` in `canvas-speed-pages.ts` (`isProfiling`, `longestTaskWorkOf`, `workInTask`) prints the two longest tasks' work per pan; part 6 turned it on in CI for one run with a `ci:` commit on the performance job's env and off again with the next commit (`git log --oneline --all -S CANVAS_PROFILE -- .github` finds them).

## Code

Files: `findings.md` (new), and for one diagnosis run `.github/workflows/ci.yml` (the performance job's env, on then off) and, only if needed to count elements, `apps/web/tests/performance/canvas-speed-pages.ts` (a printed count, kept if useful).

1. From the markup (no browser): count the elements and text nodes one name-only table mounts (the Svelte Flow node wrapper, `TableCard` with `isCollapsed`, each `{#if}` that is true at the name-only level) and one line below 25% (the edge wrapper SVG, the path, the ends while `showsEnds`, the label), and the reactive work each runs on mount and per pan step (`$derived`, `$effect`, store reads such as `canvas.zoom`, `canvas.isInLasso`, `canvas.isDimmed`, `issueCountByTable`; the route math in `relationship-edge.svelte`). One row per item.
2. Paint and layer cost per element kind at 15%: shadows, transitions, rounded corners with borders, `sr-only` content, SVG markers, each line in its own SVG; which of these Chromium repaints per pan step when the viewport has no layer of its own (part 6 D9: giving it a layer was worse).
3. One diagnosis run: if the counts and the trace lines already in `coverage.md` P1 do not split the 30 to 45 ms base frame from the mount cost, add to the printed lines in `canvas-speed-pages.ts` the number of DOM elements under `.svelte-flow__nodes` and `.svelte-flow__edges` at each measured zoom (one `page.evaluate`, kept), turn `CANVAS_PROFILE=1` on for one CI run (`ci:[#617] ...`), read the 2,000 tables at 15% lines, and turn it off again in the next commit.
4. Candidates, ranked by expected saving, each with its parity effect (pixels the same at 10% and 25%, or which comparison could move): for tables, for example a leaner name-only card that draws only the header box, name and count (no shadow or transition below 25% if the pixels at 10% stay equal, the badges and toggle only when they show), fewer reactive reads per card; for lines, for example the ends drawn once per line without per-end elements, the edge component doing less route work below 25%, fewer SVG elements per line; and anything the trace shows in Svelte Flow itself (`patches/` holds our `@xyflow` patches). Mark each as (verify) until a run shows it.
5. Under the table: "For part 2" (tables), "For part 3" (lines), each with the files, the change and how to measure it; questions as Q1, Q2 with a recommended option each.

Pattern to copy: `docs/plans/archive/canvas-pixel-parity/coverage.md` (rows with evidence and a Planned in).

Local checks: `bun run check` (only if a `.ts` file changed); `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `fix/steady-pan-speed`.
2. Follow the Code section; write `findings.md` (clean stop point: after any row group).
3. Commit (`docs:[#617] measure what each mounted table and line costs below 25%`, plus the `ci:` and `test:` commits of the diagnosis run), push, wait for CI on the head commit and fix what this part broke.
4. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- `findings.md` holds the per-table and per-line counts, the base frame split, the Tables list check, and ranked candidates with evidence, parity effect and Planned in, and the lists for parts 2 and 3.
- The diagnosis trace is off again in CI, and CI passes on the head commit apart from the known `performance` misses this task is for (name them in Handoff).

## Review before ending

- `git diff origin/develop -- performance-budgets.json` is empty.
- Tick this part in README Status and rewrite README Handoff.
