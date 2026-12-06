# Part 11: Reopen the last diagram

## Goal

Opening the app without a diagram link reopens the diagram that was open last; the logo and File > Close still go to the diagram list, and a diagram that no longer exists opens the list (PG-08.9).

## Read first

- `README.md` and Handoff from part 10.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 27.
- `apps/web/src/routes/+page.svelte` and `apps/web/src/routes/d/[id]/+page.svelte`.

## Known facts

- The logo links to `resolve("/")` (`features/shell/editor-top-bar.svelte:46`); File > Close goes to the list too (PG-08.7). Checked 2026-12-06 on `acba9b1`.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section, with unit tests; run the touched folders' vitest.
3. `saving-reopen-last.spec.ts` with the Code section's tests; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#247] reopen the last diagram when the app starts`) with Status and Handoff, push, wait for CI.

## Done when

- PG-08.9 has passing tests in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
