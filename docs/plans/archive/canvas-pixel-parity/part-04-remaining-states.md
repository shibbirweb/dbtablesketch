# Part 4: Remaining states

## Goal

The rest of part 1's list, the same way, so every CV-19.4 state and every built preview feature has a comparison that passes.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 4" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1's "For part 4" in `coverage.md` is the spec (C18 the presenting canvas, C19 its drawings): present on both pages as `apps/web/tests/e2e/design-parity-presentation.spec.ts:33` to `:38` does; both fit the diagram to the view when presenting, so each side's origin and zoom must be measured again before comparing.
- (2026-12-11, adviser) The helpers are in `design-parity-pages.ts` (`openBoth`, `compareEveryObject`, `compareRect`, `screenPoint`, `CanvasSide`, and since part 3 `pointOnLine` and `setComparisonStyleOff`); `openPreview` and `openRealEditor` show how a side's origin and zoom are first measured (re-find with `grep -n`).
- (2026-12-11, adviser) D6: online shop only. CV-20.2: zoom keys work while presenting, so Ctrl/Cmd+0 can put both pages at 100% if the fit lands at a different fraction of a pixel.

## Code

Files: `apps/web/tests/e2e/design-parity-pages.ts` (one new helper), `design-parity-presentation-drawings.spec.ts` (new), and on the real side only where a comparison shows a difference: the presentation components in `features/canvas-ui/presentation/` (shared) or `features/canvas/`; `coverage.md`.

1. `remeasureSide(side: CanvasSide, sampleId: SampleId): Promise<CanvasSide>` in `design-parity-pages.ts`: reads the first table's box and the zoom with the same selectors `openPreview` and `openRealEditor` use, and returns a new `CanvasSide`. If the two pages fit at different sub-pixel zooms, press Ctrl/Cmd+0 on both and measure again.
2. Test 1, C18: present on both, `remeasureSide` both, hide the presentation bar on both (it is compared by CV-20.1), `compareEveryObject` on every table, group, note and line. Title: `CV-19.4 every table, group, note and line while presenting matches the design preview in the ${theme} theme`.
3. Test 2, C19: present on both, then with the bar's Pen, Highlighter, Arrow, Box and Text tools draw the same strokes at the same diagram points on both (`page.mouse` moves from `screenPoint`), in two colors and two sizes, and compare the drawings' area with `compareRect` (margin 8). Leave the laser out unless reduced motion stops its fade (note which in `coverage.md`). Title: `CV-19.4 presentation mode with pen, highlighter, arrow, box and text drawings matches the design preview in the ${theme} theme`.
4. Push and read the parity shards. Where pixels differ, change the real side to the preview's markup and classes, never the preview; a difference only the preview could close goes to `coverage.md` with a recommended option and its test is `test.fixme` with a comment naming the row.
5. Fill Result in `coverage.md` for C18 and C19.

Local checks: `bun run check` (the specs are Playwright: CI runs them).

## Steps

1. `git pull` on `feat/canvas-pixel-parity`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#384] ...`, `fix:[#384] ...` or `test:[#384] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
