# Part 6: Links and images

## Goal

A README shows the diagram as it was last saved.

## Read first

1. This plan's README and part 5's Handoff.
2. SH-04 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), EX-07 in `docs/plans/acceptance/03-import-export.md`.
3. The files the Code section names.

## Known facts

- The PNG writer is `canvas-ui/image-export/`, loaded when an image is exported; the thumbnail is uploaded after a save already (`diagram-storage-controller.svelte.ts`).
- The writer has scales and themes; the longest side of 4096 pixels is new here.
- The first load has 98 bytes left of 210,000 (gzip), and part 7 and code mode's screens each add a little. Every script of the start page counts, with what it imports statically and each route's name (`scripts/bundle-size.ts`).
- The image is written by the editor of the person who saves: a diagram with 2,000 tables and the export's own limit on an image's side meet the 4096 pixels of SH-04.2 here for the first time.

## Code

Files: `features/sharing/` (`share-image.ts`, `copy-as-markdown-dialog.svelte` new), `features/diagrams/diagram-storage-controller.svelte.ts`, `canvas-ui/image-export/`.

1. **After a save** of a public diagram, and when one is made public, the image is written at idle and sent with its revision; a newer save makes an older one unnecessary. A failure is silent and the next save tries again (SH-04.5).
2. **Copy as Markdown**: two texts with their escapes and Copy.
3. **Large diagrams**: the 2,000 table fixture is written without a task over 50 ms, or the part says in Handoff what it costs and why.
4. **Room in the first load**: find what the start page loads and does not need before it is used (words of dialogs in `en.ts`, icons, a component behind a click) and load it later, until at least 2,000 bytes are free. Nothing may look or act different, and no request may be added to the first view. Write in Handoff what moved and what is left to find.
5. **Tests**: `sharing-image.spec.ts` with the pixel comparison of SH-04.4, unit tests for the escapes and the order of uploads.

## Steps

1. `git pull` on `feat/sharing`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SH-04.1, SH-04.2, SH-04.4 and SH-04.5 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A private diagram sends no image.
- The first load is at most 208,000 bytes in CI, or Handoff says why not.
- Tick this part in README Status and rewrite README Handoff.
