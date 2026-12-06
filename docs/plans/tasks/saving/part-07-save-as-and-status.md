# Part 7: Save as and the save status

## Goal

On the real editor, File > Save as (Mod+Shift+S) replaces Save to file and opens part 1's dialog (PG-11.1): This device asks for a folder and writes the named file in it, asking to Replace an existing one, then links it and shows the folder and file in the top bar (D9, part 3b), Browser saves to browser storage, Download keeps it in the browser and downloads (D4). The place used last is selected next time and saving moves the diagram's save place (PG-11.2). The top bar's status says unsaved or saved and where, and a click saves, or opens Save as for a diagram never saved (PG-11.3). The behavior tests from part 1 run on both pages.

## Read first

- `README.md` and Handoff from part 6.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 44 to 52.
- `apps/web/src/lib/features/shell/diagram-editor.svelte` lines 225 to 260 and 505 to 530.
- The files parts 1, 5 and 6's Handoff names.

## Known facts

- Many e2e tests read the status text exactly (`toHaveText("saved now")` in `canvas.spec.ts`, `tables.spec.ts`, `columns.spec.ts`) and choose File > Save to file (`canvas.spec.ts`, `tables.spec.ts`, `columns.spec.ts`, `relationships.spec.ts`, `indexes.spec.ts`); they change with the new text and menu. Checked 2026-12-06 on `acba9b1`.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section: the save place on the controller, Save as, the status, with unit tests; run the touched folders' vitest.
3. Update the existing e2e tests the Known facts name; move part 1's e2e tests onto both pages in `saving-save-as.spec.ts`; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#409] Save as with This device, Browser or Download, and a save status that saves`) with Status and Handoff, push, wait for CI.

## Done when

- PG-11.1 to PG-11.3 have passing tests on both pages in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
