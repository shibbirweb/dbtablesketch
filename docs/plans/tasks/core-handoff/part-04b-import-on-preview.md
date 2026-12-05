# Part 4b: Import on the preview

## Goal

Import in the preview's import dialog adds what was read to the preview's diagram: Keep both renames clashing tables, Override replaces them, the imported objects are placed as one block next to the existing tables and the whole import is one undo step ("Import"). Then the plan pauses for the owner to approve the dialog's look and flow on `/d/online-shop` (D12).

## Read first

- `README.md` (D12), and Handoff from part 4 (the `ImportFlow` and `ImportSource` API).
- `apps/web/src/lib/features/design-preview/preview-import-source.ts` and `preview-document.ts` (from part 4).
- The `PreviewDiagram` methods the Code section names.

## Known facts

- `import.apply` on the core does Keep both or Override, places the imported tables next to the existing ones (IM-05.6) and returns `{ revision, created_ids }` (`packages/core-protocol/src/requests.ts:167` to `:174`); IM-03.2 and IM-03.3 are ticked for the core (#359).
- `PreviewDiagram` keeps its own `SampleTable`s, relationships, groups, notes and enums (`design-preview/preview-diagram.svelte.ts:86` to `:92`); undo steps are recorded with `recordStep(label)` (`:210`) and copies are added by `pasteCopies` (`:376`). Checked 2026-12-06.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Read the imported objects back from the core session after `applyImport`, as the Code section says, and convert them into preview objects.
3. Add them to the preview diagram (or replace the overridden ones) as one undo step.
4. Add tests to `apps/web/tests/e2e/import-design-preview.spec.ts`: Import adds the pasted tables to the canvas and the Tables list, Keep both renames a clashing table, Override replaces it, one Undo removes the whole import; unit tests for the converter.
5. `bun run check`; commit (`feat:[#121] Import on the design preview adds the tables, one undo step`) with Status and Handoff, push, wait for CI.

## Done when

- The new e2e tests pass in CI, with every other check.
- Handoff, Open questions asks the owner to approve the import dialog's look and flow on `/d/online-shop`, with the steps to see each state, and the end line is `Part 4b done: ...`.

## Review before ending

- Imported tables keep their columns, keys, nullability, comments, enums, indexes and relationships on the preview.
- Tick this part in README Status and rewrite README Handoff.
