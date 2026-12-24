# Part 1: The overview

## Goal

A diagram's docs open at their own address and list what the diagram has.

## Read first

1. This plan's README.
2. DC-01 in `docs/plans/acceptance/03-import-export.md` (`grep -n`), Routes and Mode in `docs/plans/11-ui-architecture.md`.
3. The files the Code section names.

## Known facts

- `version-history/version-page.svelte` and `features/sharing/shared-diagram-page.svelte` are pages that open a document read-only in a session of their own; `editor-state-page.svelte` says why one does not open.
- `shown_schema_names` says which tables show a schema (DB-09); a group holds its tables in the diagram's order.
- `/d/[id]` has the sample diagram's id for the design preview; `/draw/d/[id]` is the playground's editor and gets docs too.

## Code

Files: `apps/web/src/lib/features/docs/` (new: `docs-description.ts`, `docs-overview.svelte`, `docs-frame.svelte`, `docs-addresses.ts`), `routes/d/[id]/docs/`, `routes/draw/d/[id]/docs/`, `features/design-preview/`, `i18n/docs-messages.ts` (new).

1. **The description** (D3): plain data made from the document, with the words of types and attributes as the canvas has them, tested on the shared fixtures of every dialect. Decide whether the core or the page makes it by what 2,000 tables cost, and write it down.
2. **The addresses**: one builder for tables and columns, percent-encoded, in the forms of D26 and D27, and its reader; names with slashes, dots, spaces, letters outside ASCII and two tables whose names differ in case.
3. **The frame**: the diagram's name, Back to diagram, a place for the search; a list of tables beside the page on a wide screen, behind a button on a phone.
4. **The overview**: counts, tables by group (by schema first where shown), enums with their columns.
5. **On its own** (DC-01.4, DC-01.5): browser storage without a lock or a banner; a diagram this browser does not hold.
6. **Tests**: `docs-overview.spec.ts` on both pages, axe in both themes, 360 px.

## Steps

1. `git pull` on `feat/docs-view`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DC-01.1, DC-01.2, DC-01.5 and DC-01.4's static half have tests on both pages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Opening the docs beside the editor in another tab takes nothing from it.
- Tick this part in README Status and rewrite README Handoff.
