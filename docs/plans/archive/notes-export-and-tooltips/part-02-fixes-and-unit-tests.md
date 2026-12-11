# Part 2: Fixes and unit tests

## Goal

The gaps from `coverage.md` closed from its exact list (info icons open on click and keyboard; notes in image exports and never in SQL), unit tests naming SN-05.1 for the SQL exporter.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1: SN-05.1 is met in code (images draw every note, SQL never writes one; `ts-core/export/export.test.ts:358` already names SN-05.1 for MySQL and PostgreSQL); only tests are missing. NV-06.1 is not met: the linked file badge's Bits tooltip opens on hover and focus and closes on click; the card's comment icons are hover-only native `title`s.
- (2026-12-11, owner, D4) Option A: the linked file badge and the table card's comment icons get one shared `InfoTooltip`, on both pages; the owner approves the design preview changing with them. Markers (`AI`, `=`, enum) keep `title`.
- (2026-12-11, adviser) The issue badge in the card already stops a click from selecting or dragging its table (`features/canvas-ui/table-card/table-card.svelte:143` to `:157`, `nodrag` and `stopPropagation`): copy that.

## Code

Files: `core/ts-core/export/export.test.ts`, `features/canvas-ui/image-export/diagram-svg.test.ts`, `components/info-tooltip.svelte` (new), `features/diagrams/linked-file-badge.svelte`, `features/canvas-ui/table-card/table-card.svelte`, `i18n/en.ts` (if a label is missing).

Do `coverage.md` "For part 2" items 1 to 5 exactly as written there (option A: not item 6). Commit the two SN-05.1 test items first (items 1 and 2), then the tooltip (items 3 to 5), so a failed CI run points at one of them.

- Item 3's behavior is D4's, the same everywhere; the trigger keeps a visible focus ring only on `focus-visible`, so the parity pixels do not move.
- Item 5: after the push, read the `e2e (parity ...)` shards: the cards must look the same as before on both pages (the change is behavior, not look). If a comparison fails on looks, fix the look, never the comparison.
- Fill Result for the SN-05.1 rows and the NV-06.1 rows closed.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/core/ts-core/export src/lib/features/canvas-ui/image-export`, `bun run check`.

## Steps

1. `git pull` on `feat/notes-export-and-tooltips`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#84] ...` or `test:[#84] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
