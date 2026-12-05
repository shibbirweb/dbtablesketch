# Part 6: Import clashes and drop

## Goal

The import dialog lists tables whose names clash with existing ones and offers Keep both (imported tables renamed) or Override existing, then Import applies everything as one undo step (IM-03.1); a file dropped on the open editor opens the dialog with the file loaded (IM-01.2). On both pages.

## Read first

- `README.md`, and Handoff from part 5.
- `docs/plans/acceptance/03-import-export.md` lines 10 to 31.
- `apps/web/src/lib/features/diagrams/file-drop-target.svelte`.

## Known facts

- `import.apply` goes through `objects.paste` with Keep both or Override, is one undo step and is refused while read-only (HISTORY.md, Core handoff); IM-03.2 and IM-03.3 are ticked (#359).
- `file-drop-target.svelte` handles drops on the list page (PG-09.1), checked 2026-12-06.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Add the clash list and choice, and apply, as the Code section says.
3. A file dropped on the open editor (both pages) opens the dialog with that file loaded; a drop on the list page still opens it as a diagram.
4. Add IM-03.1 and IM-01.2 tests to `apps/web/tests/e2e/import-dialog.spec.ts` for both sides (Keep both renames, Override replaces, one Undo removes the whole import, a dropped `.sql` loads the dialog).
5. Unit tests; `bun run check`.
6. Commit (`feat:[#123] ...`) with Status and Handoff, push, wait for CI.

## Done when

- IM-03.1 and IM-01.2 tests pass on both sides in CI; every other check passes.

## Review before ending

- Import on a read-only diagram is refused with a message, not a silent failure.
- Tick this part in README Status and rewrite README Handoff.
