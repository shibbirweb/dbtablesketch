# Part 8: First visit and keeping storage

## Goal

On the first visit, before anything is saved, the app asks where new diagrams are saved (This device, Browser or Decide later), remembers the answer, lets Preferences change it and turn the question off (PG-11.4, D6); new diagrams follow the answer (D5). The first save asks the browser to keep the app's storage (`navigator.storage.persist()`), and when the browser says no the diagram list shows a short note suggesting a file (PG-08.8).

## Read first

- `README.md` (D5, D6) and Handoff from part 7.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 26 and 53.
- `apps/web/src/lib/features/diagrams/create-new-diagram.ts` and `new-diagram-dialog.svelte`.
- `apps/web/src/routes/+page.svelte`.
- The files part 3's Handoff names (the question and Preferences).

## Known facts

- A new diagram is saved to browser storage right away by `createNewDiagram` (`create-new-diagram.ts:22` to `:39`). Checked 2026-12-06 on `acba9b1`.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section, with unit tests; run the touched folders' vitest.
3. `saving-first-visit.spec.ts` and `saving-keep-storage.spec.ts` with the Code section's tests; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#409] ask where new diagrams are saved, Preferences, and keep the app's storage`) with Status and Handoff, push, wait for CI.

## Done when

- PG-11.4 and PG-08.8 have passing tests in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
