# Part 3: Cheaper lines

## Goal

Lines below 25% mount and paint less, as `findings.md` "For part 3" lists, measured on CI, with the pixels at 10% and 25% unchanged.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `findings.md`: the line rows and "For part 3".
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) After part 2 (`8a3b082`, 29 of 29 green) the first run had 2,000 tables at 15% at 3.2% (pan), 5.4% (lasso) and 2.2% (presenting) dropped with no long task, but the adviser's re-run of the `performance` job (job 150107545544) failed PF-01.5 lasso 2,000 at 15%: 9.0% dropped, one 64 ms task, a pan step (`DOMWindow.onmousemove` 31 ms, render 14 ms, style and layout 14 ms). So the pan step's mount cost is still at the edge; C1 is needed.
- (2026-12-11, adviser) Today below 25% with 500 or more lines built, each line is a Svelte Flow edge (`EdgeWrapper`, `relationship-edge.svelte`, `RelationshipLine`, an SVG root each: 4 elements, F4 to F6) with no ends, no hit area (`isPickable` false at `compact`) and no label (D12, `areLineEndsDrawn`, `flow-elements.ts` near `:707`), and Svelte Flow mounts both tables of every line crossing the view, also off the screen (F7). The parity samples have far fewer than 500 lines, so C1's path never shows in the parity comparisons; the speed tests and the e2e tests on large diagrams cover it.
- (2026-12-11, adviser) D5: the layer gives `data-drawn-lines`; the speed tests count `.svelte-flow__edge` today (`canvas-speed-pages.ts` near `:529`, beside `countDrawnTables` near `:488`). `tests/e2e/columns.spec.ts`, `tables.spec.ts` and `canvas.spec.ts` select `.svelte-flow__edge`; check they never run below 25% with 500 lines.

## Code

Files: `apps/web/src/lib/features/canvas/plain-lines-layer.svelte` (new), `canvas-view.svelte` (render it), `flow-elements.ts` and `flow-elements.test.ts` (which lines go to the layer), `apps/web/tests/performance/canvas-speed-pages.ts` (the line count, D5), `findings.md` Result; C7 and C8 only if still needed.

1. C1, the plain lines layer. In `flow-elements.ts`, where `showsEnds` is false and the level is `compact` (the D12 case), split the drawn relationships: a line that is plain (not selected, not highlighted by a selected or hovered table, not with a grip or handles, not dimmed differently from its default, not hand-shaped if that draws differently) goes to a new `plainLines` list of `{ relationshipId, path }` (the SVG `d` from the same `relationshipRoute` / `manualRelationshipRoute` the edge uses, so the shape is identical, and the stroke color and width the edge would use), and gets no Svelte Flow edge; every other line stays an edge as today. Return `plainLines` beside `nodes` and `edges`, reusing the previous list when nothing in it changed (as the nodes reuse `previousNodes`).
2. `plain-lines-layer.svelte`: one `<svg>` in `<ViewportPortal target="back">` (under the edges and nodes, in diagram coordinates, so the viewport transform moves it with no work per pan step), one `<path>` per line with the same stroke, width, linecap and opacity `RelationshipLine` draws for a plain line without ends (copy its classes or attributes), `pointer-events: none`, `data-drawn-lines={plainLines.length}` on the svg. Draw only the lines whose box meets the view plus a margin (as Svelte Flow's `onlyRenderVisibleElements` does), or all of them if that measures better; measure both if unsure.
3. Since the plain lines are no longer edges, Svelte Flow no longer mounts the off-screen tables at their ends: check on CI that the tables mounted at 2,000 tables at 15% drop (507, 547, 829 now) and that the tables in view still show.
4. D5: in `canvas-speed-pages.ts`, `drawnLines` is the edges plus the layer's `data-drawn-lines` (0 when there is no layer), so it counts the same lines.
5. Vitest in `flow-elements.test.ts`, titles `PF-01.5 ...`: below 25% with 500 or more lines, plain lines go to `plainLines` with the edge's path and no edge; a selected line and a line of a selected table stay edges; at 25% and above, or under 500 lines, every line is an edge as before.
6. Push and measure untraced: the elements under the lines (F11), the tables mounted, the long tasks and the dropped share at 2,000 tables at 15%, the 35% control lines, and the parity shards and every e2e shard. Re-run the `performance` job once on the head commit (`gh run rerun <run id> --job <job id>`) to see the margin on a second runner. Revert if it does not help.
7. C7 (presenting base frame) and C8 (Svelte Flow's visible elements reuse) only if a 2,000 table scenario still has a long task after C1; one commit each, measured.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/canvas`, `bun run check` (never Playwright on the laptop).

## Steps

1. `git pull` on `fix/steady-pan-speed`.
2. Follow the Code section, one candidate per commit (`fix:[#617] ...`), each pushed and measured on CI; revert one that does not help.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Fill Result in `findings.md` for each candidate tried, with the commit and run id.
5. Tick this part in Status, rewrite Handoff, commit and push; wait for CI on the head commit and fix what this part broke.

## Done when

- Each "For part 3" candidate is kept with a measured saving or reverted, with its Result in `findings.md`.
- The parity shards and every e2e shard pass on the head commit.

## Review before ending

- `git diff origin/develop -- performance-budgets.json` is empty.
- Tick this part in README Status and rewrite README Handoff.
