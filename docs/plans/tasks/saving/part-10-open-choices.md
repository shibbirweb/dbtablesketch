# Part 10: Open choices

## Goal

On the real editor, File > Open offers This device... (Mod+O) and Browser... with part 2's saved diagrams dialog (D7); with unsaved changes, opening asks This window (Save, Don't save or Cancel first) or New window; a file dropped with Shift held opens in a new tab (PG-09.10). The preview's behavior tests run on both pages.

## Read first

- `README.md` (D7) and Handoff from part 9.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 42.
- `apps/web/src/lib/features/diagrams/open-file-command.ts` and `opened-files.ts`.
- The files part 2's Handoff names.

## Known facts

- An opened file reaches a new editor page through `OpenedFileHandOff` (`features/diagrams/opened-files.ts`), which lives in this page's memory, so a new tab cannot take it; a file for a new window must travel another way (for example a short-lived IndexedDB record or a `BroadcastChannel`). Checked 2026-12-06 on `acba9b1`.
- A drop on an open diagram goes to the import dialog (core-handoff D15); Shift+drop is the new tab exception.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section, with unit tests; run the touched folders' vitest.
3. `saving-open-choices.spec.ts` with the Code section's tests; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#248] Open from this device or the browser, in this window or a new one`) with Status and Handoff, push, wait for CI.

## Done when

- PG-09.10 has passing tests in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
