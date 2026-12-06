# Part 6: Changed on disk and Unlink

## Goal

Before writing a linked file, Save compares the file with the stamp kept at the last read or write; when it changed, part 3's question asks Overwrite, Open the file's version or Cancel, and nothing is overwritten silently (PG-09.7). A linked diagram shows its file name in the diagram list and at the top of the File menu, File > Unlink file stops writing to it, and Save to file to another file moves the link (PG-09.8), as approved on the preview.

## Read first

- `README.md` and Handoff from part 5.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 39 and 40.
- The files part 5's Handoff names, and part 2's and 3's components for the menu items and the question.

## Known facts

- The diagram list's card is `features/diagrams/saved-diagram-card.svelte`; the list state is `features/diagrams/diagram-list-state.svelte.ts`. Checked 2026-12-06 on `acba9b1`.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section, with unit tests; run the touched folders' vitest.
3. Add the Code section's tests to `saving-linked-files.spec.ts`, on both pages where the preview has the behavior; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#248] a file changed on disk is never overwritten silently; Unlink file`) with Status and Handoff, push, wait for CI.

## Done when

- PG-09.7 and PG-09.8 have passing tests in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
