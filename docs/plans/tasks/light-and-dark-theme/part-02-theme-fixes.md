# Part 2: Theme fixes

## Goal

The gaps from `coverage.md` closed (View > Theme as the preview does it; the colors the owner approved where contrast fails), with a unit test naming TH-01.2 that checks every palette pair's contrast ratio.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1: TH-01.1 is met on both pages (mode-watcher defaults to System and stores the choice; View > Theme with System, Light and Dark is in the shared menu bar): only tests are missing (part 3). TH-01.2: 298 palette pairs computed; failing are the light `--warning` on tinted surfaces, `--destructive` on its own tint, an imported near white table color in dark, and field borders (not text).
- (2026-12-11, owner, D4) Q1 yes (`--warning` light `#975406`), Q2 yes (`--destructive` light `#b91c1c`, dark `#fca5a5`, the button's dark tints `/10` and `/20`); the preview and the website change with them. Q3: text only; TH-01.2 reworded accordingly (borders out of scope).

## Code

Files: `apps/web/src/lib/theme/theme-contrast.test.ts` (new), `packages/ui/src/theme.css`, `packages/ui/src/lib/components/ui/button/button.svelte`, `apps/web/src/lib/features/canvas-ui/table-card/table-card.svelte`, `features/canvas-ui/image-export/image-colors.ts` (only if a fallback copies a changed value), `coverage.md`.

Do `coverage.md` "For part 2" items 1 to 4 and 6 exactly as written there (not item 5: Q3 is text only):

1. The contrast test first, committed failing-free only after the fixes (write it, run it, see the failing pairs match the audit, then fix).
2. Items 2 and 3 as D4 says.
3. Item 4: an outside-palette table color's header mixes it at 10%, with its unit cases.
4. Item 6: the image export's fallback colors updated if they copy `--warning` or `--destructive`.
5. Commit the test with the fixes, so CI never sees a failing commit; then fill Result in `coverage.md`.

After the push, read the `e2e (parity ...)` shards: both pages change alike, so the comparisons must still match; the website's jobs too (it shares `theme.css`).

Local checks: `cd apps/web && bunx --bun vitest run src/lib/theme src/lib/features/canvas-ui`, `bun run check`.

## Steps

1. `git pull` on `feat/light-and-dark-theme`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#259] ...` or `test:[#259] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
