# Part 5: Save a linked file

## Goal

On the real editor, a diagram opened from a `.dbts.json` file or saved with Save to file is linked to it (PG-09.5); Save (Mod+S) on a linked diagram writes browser storage and the file (PG-09.6); the write permission (on the folder's handle when the link has one, D9) is asked on the click itself, before the diagram is serialized, and the recovery draft stays until the file is written (PG-09.9). A refused permission or a missing file still saves browser storage and says the file was not written, offering Save to file. The changed on disk check and Unlink file come in part 6.

## Read first

- `README.md` and Handoff from part 4.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 37, 38 and 41.
- `apps/web/src/lib/storage/file-storage.ts` lines 100 to 175.
- `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` lines 110 to 290.
- `apps/web/src/lib/features/diagrams/create-diagram-commands.ts` lines 40 to 100.

## Known facts

- `FileStorage.save` asks permission inside `canWrite` only after the bytes are made (`file-storage.ts:102` to `:131`, `:150` to `:161`); the controller's `saveToFile` serializes first (`diagram-storage-controller.svelte.ts:256` to `:289`). Checked 2026-12-06 on `acba9b1`.
- `fileHandle` lives only in the controller's memory today (`diagram-storage-controller.svelte.ts:58`), so a reload loses the link.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section: the permission step, the controller's linked save and link keeping, the commands' messages, with unit tests; run the touched folders' vitest.
3. `saving-linked-files.spec.ts` with the Code section's tests (a faked File System Access API); `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#248] Save writes a linked file too, asking permission on the click`) with Status and Handoff, push, wait for CI.

## Done when

- PG-09.5, PG-09.6 and PG-09.9 have passing tests in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
