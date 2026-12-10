# Low zoom measurements

The `performance` job's numbers for panning at low zoom (part 1), with the PF-01.4 and PF-01.5
rows at 2,000 tables and 15% from the same run for comparison. Budgets (`performance-budgets.json`):
no task over 50 ms; at most 20% dropped frames at 2,000 tables.

## Run 48522722319 on `80bb07d` (CI passed)

| Tables | Zoom | Drawn tables | Dropped | fps | Long tasks | Longest task | Within budget |
|---|---|---|---|---|---|---|---|
| 5,000 | 15% | 28 (view at 100%, see below) | 0.0% | 60 | 0 | 0 ms | not measured |
| 5,000 | 12% | 28 (view at 100%, see below) | 0.0% | 60 | 0 | 0 ms | not measured |
| 5,000 | 10% | 28 (view at 100%, see below) | 0.0% | 60 | 0 | 0 ms | not measured |
| 2,000 | 10% | 821 | 8.6% | 55 | 1 | 56 ms | no (task over 50 ms) |
| 2,000 | 15% (PF-01.4) | 507 | 1.8% | 59 | 0 | 0 ms | yes |
| 2,000 | 15% (PF-01.5, lasso) | 547 | 4.9% | 57 | 0 | 0 ms | yes |

2,000 tables at 10% in the two earlier runs on this branch: run 48519565117 (`197738f`) 821
drawn, 4.3% dropped, 57 fps, 1 long task, longest 50 ms (at the budget); run 48521436581
(`81659fb`) 821 drawn, 4.7% dropped, 57 fps, 2 long tasks, longest 52 ms (over it).

## Finding: a 5,000-table diagram opens at 100%, not at its saved view

The 5,000-table rows did not measure 15%, 12% or 10%. The probe in
`canvas-low-zoom-measure.spec.ts` opens the diagram with the view saved for it (as `saveViewAt`
does for PF-01.4) and reads the view and the stored value right after the open, then 2 s and 5 s
later:

- 5,000 tables, all three zooms: the view is x 0, y 0, zoom 1 at every moment, and the stored
  view (`dbtablesketch.viewport.<id>`) has been overwritten with `{"x":0,"y":0,"zoom":1}`. The
  canvas neither applied the saved view nor fell back to fit to view (which would give 45%).
  Opening took about 3.0 s.
- 2,000 tables at 10%: the view and the stored value are the saved ones (x 350, y -380, zoom
  0.1). Opening took about 2.2 s.

So on the real canvas, opening a diagram this large loses the view saved for it (a user would
see it open at the top-left at 100%). The restore is in `canvas-view.svelte` (the "fresh view"
effect, `flow.setViewport(saved)` near `:2048`); the cause is not known yet (a guess: the
`setViewport` call is overridden while the large first answer is drawn).

## Proposed

Not proposed yet: the 5,000-table scenarios need the saved view to be applied first. What holds
so far:

- The 2,000-table scenario at 10% (821 tables drawn) is at or over the 50 ms task budget in all
  three runs (50, 52 and 56 ms), while 507 to 547 drawn at 15% stay within it. This points at a
  cut-off of about 12% and a table count of about 800, to be confirmed with the 5,000-table rows.
