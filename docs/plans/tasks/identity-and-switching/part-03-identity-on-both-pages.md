# Part 3: Identity on both pages

## Goal

Identity is turned on, set and seen on both pages.

## Read first

1. This plan's README and part 2's Handoff.
2. CO-07.1 to CO-07.3 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `column-attributes-row.svelte` is shared by both pages; `check-list.svelte` is the newest pattern for fields in it, loaded when first shown.

## Code

Files: `features/tables-panel/`, `canvas-ui/table-card/`, `features/design-preview/`, `i18n/`.

1. **Identity** in place of auto increment on SQL Server, for the types that take it.
2. **Seed and increment** as `(1,1)` that opens two fields; whole numbers, no increment of 0, one undo step.
3. **The badge's tooltip.**
4. **Tests**: `columns-identity.spec.ts` on both pages, a pixel comparison in both themes, axe, 360 px.

## Steps

1. `git pull` on `feat/identity-and-switching`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CO-07.1 to CO-07.3 have tests on both pages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The row of another dialect is as before, pixel for pixel.
- Tick this part in README Status and rewrite README Handoff.
