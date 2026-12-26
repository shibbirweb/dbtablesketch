# Part 3: Identity on both pages

## Goal

Identity is turned on, set and seen on both pages.

## Read first

1. This plan's README and part 2's Handoff.
2. CO-07.1 to CO-07.3 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `column-attributes-row.svelte` is shared by both pages; `check-list.svelte` is the newest pattern for fields in it, loaded when first shown.
- **Prove CO-07.5 first**: read the log of the job `sql (SQL Server 2022)` and check that `CO-07.5 the exported identities count from their seed by their increment` ran there and was not skipped. Write the result in Handoff.
- **Repair from the review of part 2**: `column.add` refuses a second identity, so on a SQL Server table that has an identity which is not its key, two actions of the page now fail: the `id` template (`commands/column-actions.svelte.ts`, `column.add` at line 200, `auto_increment: column.isAutoIncrement`) and Add primary key of the Issues panel (`features/issues/issue-fixes.ts:85`). Add the new column without counting in that case and leave the table's identity as it is (adviser). SQLite's way (`#withCountersStopped`, `stopCountingOperations`) stops the old counter; do not copy that here, it would lose the seed. Look at duplicating a column and the other callers of `column.add` too. Vitest tests for both; the design preview's own template and fix do the same.
- The control: `features/tables-panel/column-attributes-row.svelte` (shared) has the checkbox, already called Identity on PostgreSQL and SQL Server (`saysAutoIncrement`, `identityDialects`). The editor's caller is `column-row.svelte:640`, the preview's is `design-preview/tables-panel/column-attributes-row.svelte`. PostgreSQL's row stays as it is: no seed, no `(1,1)`.
- `showsAutoIncrement` asks only for the catalog's attribute, so a `decimal(10,2)` on SQL Server shows a checkbox the core refuses: look at the scale too (CO-07.1, "for no other type"). One helper outside `ts-core` for both pages; the page never imports the core's files.
- Seed and increment are saved by one `column.update` with `identity: { seed, increment }`; that is one undo step. The fields refuse decimals, an empty text and an increment of 0 with a message beside the field, and negative numbers are right (`IDENTITY(-1,-2)`). The core does not check these.
- The badge: `canvas-ui/table-card/table-card.svelte:509` has the text `AI` and the title `autoIncrementBadge`. Its look and width stay (`table-width.ts`, `autoIncrementBadgeAndGap`); on SQL Server only the title says `IDENTITY(100,5)`. Render data needs the numbers for it: `rendering/object_render.rs`, its TypeScript twin and the generated `ColumnRender.ts`. Send the field only for an identity column, so other diagrams send no more than before.
- `core.wasm` has 446 bytes left. Make the change small first; when it does not fit, raise `coreGzipBytes` in `performance-budgets.json` by what is needed (at most to 453,000) and write the numbers in Handoff. The four modules together stay under 2,000,000.
- The preview: `SampleColumn` has only `isAutoIncrement`; `preview-objects.ts:169` reads an identity and `preview-document.ts:103` writes `identity: null`. Give it the seed and increment both ways, and let its own database switch (`setDialect`) do what CO-07.6 says, listed the same way.
- A refused second identity shows the core's message; check that the checkbox goes back to off then on both pages.
- Begin with the check runs of the branch's newest commit (the handover after `7d8ddd04`; its push cancels the run of the one before).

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
