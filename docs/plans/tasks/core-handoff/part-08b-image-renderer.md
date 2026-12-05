# Part 8b: Image renderer

## Goal

Our own SVG renderer draws what the core's `render.get` returns for the export scope at the `full` detail level, with the same geometry, colors and notation as the canvas: tables with their columns, keys and types, lines with their notation and labels, groups and notes; style Online docs (the canvas look) or Print (white background, no grid, no shadows); a transparent or white background; text kept as text with the app's font embedded; no watermark and no minimap (EX-08.1, EX-07.2, EX-07.4, CV-02.2, CV-04.3's image part). No UI yet: part 8c wires it into the export dialog.

## Read first

- `README.md` (D14), and Handoff from part 8.
- `docs/plans/acceptance/03-import-export.md` lines 82 to 96 (EX-07, EX-08).
- `docs/plans/11-ui-architecture.md` section Image export.
- The files the Code section names.

## Known facts

- `render.get` takes `{ scope: "all" | { ids }, detail }` and returns `RenderData[]` for groups, tables, notes and the relationships between them, with no culling (`packages/core-protocol/src/requests.ts:117`, `apps/web/src/lib/core/ts-core/requests/viewing-requests.ts:139`), checked 2026-12-06. `CoreSession` has no method for it yet.
- The export formats registry already lists WebP, PNG, JPG and SVG with their option kinds (`features/import-export/export-formats.ts:66` to `:93`).
- The canvas draws tables, lines, groups and notes from the components in `apps/web/src/lib/features/canvas-ui/`; the renderer copies their geometry and tokens, it never draws the DOM.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Add the `CoreSession` method for `render.get` and the renderer as the Code section says.
3. Unit tests naming EX-08.1, EX-07.2, EX-07.4, CV-02.2 and CV-04.3: the SVG has `<text>` for every table and column name, an embedded `@font-face`, a transparent or white background as asked, no grid, shadow or watermark in Print, and no minimap.
4. `bun run check`.
5. Commit (`feat:[#142] ...`) with Status and Handoff, push, wait for CI.

## Done when

- The renderer's unit tests pass in CI for the online shop and blog fixtures; every other check passes.

## Review before ending

- Every table, column, line, group and note of the scope is in the SVG, and nothing outside it.
