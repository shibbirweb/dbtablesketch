# Part 9: Autosave

## Goal

A diagram saved to the browser or a linked file saves itself about a second after editing stops and at least every 20 seconds while editing goes on, shown in the save status (PG-17.1); on by default, switched in the File menu and Preferences, remembered in this browser (PG-17.2); never asks for file permission by itself (PG-17.3); never overwrites a file changed on disk, pauses while read-only and is off for a diagram never saved (PG-17.4). With Download as the place it writes only browser storage (D4).

## Read first

- `README.md` (D4) and Handoff from part 8.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 55 to 64.
- `apps/web/src/lib/storage/recovery-drafts.ts` (`DraftWriter`, the debounce pattern).
- The files parts 5 to 7's Handoff names.

## Known facts

- `DraftWriter` writes a recovery draft a short delay after the last change (`recovery-drafts.ts`), scheduled by `controller.noteChange()` (`diagram-storage-controller.svelte.ts:132` to `:137`). Checked 2026-12-06 on `acba9b1`.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section: the autosave timer class with fake-timer unit tests, the controller and menu wiring; run the touched folders' vitest.
3. `saving-autosave.spec.ts` with the Code section's tests; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#415] autosave for diagrams in the browser or a linked file`) with Status and Handoff, push, wait for CI.

## Done when

- PG-17.1 to PG-17.4 have passing tests in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
