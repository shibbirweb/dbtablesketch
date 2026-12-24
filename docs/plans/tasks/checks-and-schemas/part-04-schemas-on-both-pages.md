# Part 4: Schemas on both pages

## Goal

A table's schema is chosen, made, renamed and deleted in its settings and shown before its name, and the pull request is ready (DB-09.1 to DB-09.3).

## Read first

1. This plan's README and part 3's Handoff.
2. DB-09.1 to DB-09.3 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`) and Inspector in `docs/plans/11-ui-architecture.md`.
3. The files the Code section names.

## Known facts

- The table's settings are in `features/inspector/inspector-panel.svelte` and its twin in `features/design-preview/inspector/`; `several-tables-inspector.svelte` shows several tables.
- A table's name is written in the card's header, the Tables list, the relationship popup, the command palette, compare mode, the Issues panel and the image export; each measures or cuts it its own way.
- `shown_schema_names` / `shownSchemaNames` says which tables have a prefix and `has_schemas` whether the field shows. `schema.add` and `schema.update` refuse a taken name and the default schema's with a message the field can show.
- The design preview's tables have no schema: give its model one, and `preview-issues.ts` the two issues, worded as the core's. Its samples stay in the default schema (D3).
- About 1,100 bytes of first load are left (208,867 of 210,000): the field's menu, its question and their words load when first shown, as `load-check-editor.ts` does. The prefix itself is in the first load.
- The playground's branch (#988) is merged into `develop` soon and changes `performance-budgets.json`, `CHANGELOG.md` and `app-prefetch.ts`: merge `develop` in before `gh pr ready` when it has moved, and keep both sides.

## Code

Files: `features/inspector/` (`schema-field.svelte` new, rendered by both pages), `canvas-ui/table-card/`, `features/tables-panel/`, `canvas-ui/image-export/`, `features/design-preview/`, the render data in both cores, `CHANGELOG.md`.

1. **The Schema field**: the default schema and the diagram's own, New schema with a name field in place, and Rename and Delete for the chosen one. Picking one is one undo step. Deleting one that has tables asks first and says how many move to the default schema. With several tables selected the field sets them all. It is there only on PostgreSQL and SQL Server.
2. **The prefix** (`core.users`) in the canvas header and the Tables list, quieter than the name, cut before the name is when there is no room, and part of the table's name for a screen reader. Elsewhere a name that stands for a table (the popup, the palette, the Issues panel, compare mode) has it too when the dialect has schemas.
3. **A fitted width** counts the prefix.
4. **CHANGELOG** for the whole task: checks and schemas, a line each.
5. **Tests**: `tables-schemas.spec.ts` on both pages (pick, make, rename, delete with tables, undo, a name taken, a dialect without schemas and back), `design-parity-schemas.spec.ts` in both themes, axe, 360 px.

## Steps

1. `git pull` on `feat/checks-and-schemas`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- DB-09.1 to DB-09.3 have tests on both pages, and every criterion of the README is tested.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The existing pixel comparisons pass without a new picture.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
