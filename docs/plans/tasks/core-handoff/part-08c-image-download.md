# Part 8c: Image download

## Goal

On the real editor, the export dialog's image formats download real files for the chosen scope: SVG from part 8b's renderer, and WebP (default), PNG or JPG rasterized from it in an `OffscreenCanvas` with quality Standard or High (WebP, JPG) and scale Standard (1.25x) or Large (2x) (EX-07.1). An image over 25 megapixels or 16,384 px on an edge is refused with the dialog's message before rendering (EX-07.3). A whole-diagram export holds objects outside the view at full detail (EX-07.5), and every format, SQL included, respects the scope (EX-01.2). The preview keeps its dialog as it is (D4, D14).

## Read first

- `README.md` (D4, D14), and Handoff from part 8b.
- `docs/plans/acceptance/03-import-export.md` lines 61 to 96.
- The files the Code section names.

## Known facts

- The preview's dialog estimates the image size from the scope's bounds and disables Download over the limits (`design-preview/preview-export.ts:27` to `:95`, `export-dialog.svelte:73` to `:80`), checked 2026-12-06; part 7 moves the dialog into `canvas-ui/`, part 8 puts it on the real editor.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Add the rasterizer and the size check, and wire the image formats into the real editor's export source, as the Code section says.
3. Write `apps/web/tests/e2e/export-images.spec.ts` (real editor): each format downloads a file of its type with the scale's dimensions (EX-07.1); a scope over the limits shows the message and no download (EX-07.3); a whole-diagram export at a small zoom holds every table (EX-07.5); SVG, JSON, DBML and SQL for a selection hold only its tables, and SQL leaves out lines to tables outside it (EX-01.2).
4. Unit tests; `bun run check`; CHANGELOG line (export WebP, PNG, JPG and SVG images).
5. Commit (`feat:[#141] ...`) with Status and Handoff, push, wait for CI.

## Done when

- The EX-07.1, EX-07.3, EX-07.5 and EX-01.2 tests pass in CI; every other check passes.

## Review before ending

- Download stays disabled while an image is rendered, and a failed render shows a toast, not a stuck dialog.
