# Part 8: Export dialog on the editor

## Goal

On the real editor, File > Export with its format submenu and Mod+E open the shared export dialog from part 7: scope first (whole diagram, selected objects, a group), then the format, then its options (EX-01.1); SQL (MySQL, PostgreSQL), JSON and DBML are written by the core's `export` for the chosen scope and downloaded. Code and docs formats show what the preview shows (D4); image formats download from part 8c (D14).

## Read first

- `README.md` (D4, D14, D16), and Handoff from part 7b, and from part 7 (the props, in `export-source.ts`).
- `docs/plans/acceptance/03-import-export.md` lines 61 to 80.
- `apps/web/src/lib/features/shell/menu-bar.svelte` lines 100 to 200 (the export submenu).
- `apps/web/tests/e2e/export-design-preview.spec.ts` (steps to reuse).

## Known facts

- `menu-bar.svelte` already draws the export submenu for a `file.export` command (`:113`, `:141` to `:190`), but the real editor registers no `file.export` (`editor-commands.ts`), checked 2026-12-06.
- The core's `export` request takes `{ format: "sql" | "json" | "dbml", scope: "all" | { ids }, options }` and cuts the scope like a copy (relationships to tables outside it left out) (`requests.ts:176`, `ts-core/export/export-scope.ts`).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Register `file.export` and Mod+E on the real editor and render the shared dialog as the Code section says.
3. Write the file through `CoreSession` (a new export method named in Code) and download it with the core's `filename` and `mime`.
4. Write `apps/web/tests/e2e/export-dialog.spec.ts`: for both sides, EX-01.1 (scope first, then format, then options); on the real side, the downloaded SQL, JSON and DBML hold only the scope's tables.
5. Unit tests; `bun run check`; CHANGELOG line (export SQL, JSON and DBML).
6. Commit (`feat:[#135] ...`) with Status and Handoff, push, wait for CI.

## Done when

- EX-01.1 tests pass on both sides in CI, the real side's downloads match the scope; every other check passes.

## Review before ending

- The dialog on both pages lists the same formats, options and disabled states.
- Tick this part in README Status and rewrite README Handoff.
