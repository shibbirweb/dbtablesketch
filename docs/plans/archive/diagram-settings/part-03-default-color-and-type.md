# Part 3: default table color and default column type

## Goal

Default table color offers Auto and the 12 table colors of TB-04.1, and after Apply the next new table takes it (TB-04.3); default column type offers the dialect's types with their params (`varchar(100)`, `decimal(10, 2)`), after Apply a new column and a new table's `id` column use it (CO-18.2, TB-02.1), and params the type does not allow (`varchar(0)`) show a message under the field and keep Apply disabled (DM-05.3, DM-05.4).

## Read first

1. This plan's README (Rules, Decisions D3 and D4, Handoff: what part 2 left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-05.3 and DM-05.4.
3. `apps/web/src/lib/features/canvas-ui/diagram-settings.ts`, `canvas-ui/diagram-settings-dialog-view.svelte` (the D2 name message, lines ~136 to 158, is the pattern to copy), `canvas-ui/diagram-settings.test.ts`.
4. `apps/web/src/lib/features/diagrams/diagram-settings-values.ts` (`settingsColumnTypesOf`) and its test.
5. `apps/web/tests/e2e/diagram-settings.spec.ts`, `diagram-settings-steps.ts`; for adding tables and columns and reading their color and type: `tests/e2e/tables.spec.ts` (TB-02.1 at line 85, TB-04.3 at line 169) and `tests/e2e/columns.spec.ts` (CO-18.2 at line 755).

## Known facts

1. Both cores already use the settings: `table.add` takes `default_table_color` (`"auto"` cycles the 12 colors, TB-04.3) and builds the `id` column with `default_column_type` (Rust `operations/table_operations.rs:217-220`, TS `core/ts-core/operations/table-operations.ts:117-120`); `column.add` takes `default_column_type` (`column_operations.rs:65`, `column-operations.ts:35`). Part 2's dialog already writes both. So the defaults need tests, not core code; only if a test shows a core skipping a setting, fix it in both cores and add a conformance check.
2. Nothing checks a type's params yet. The catalog's `TypeParam` has `name` (only `length`, `precision` or `scale` today, `type_catalog/catalog_type.rs:148-185`), `required` and `default`. Types with `supports` containing `values` (enum, set) take values, not params.
3. The design preview's type list (`design-preview/mysql-types.ts`, `postgresql-types.ts`) has only `defaultParams` strings (`"255"`, `"10,2"`, `"1"`, `"16"`); the preview passes it to the shared view as `columnTypes` (`design-preview/diagram-settings-dialog.svelte`).
4. The preview's own new tables are always blue with a `uuid` id and new columns `varchar(255)` (`preview-diagram.svelte.ts` `addTable` line 280, `addColumn` line 895). D3 keeps that: no preview change in this part.
5. The real editor's `id` column of a new table and a new column show their type in `[data-column-row] [data-testid=column-type]`; a table's color is the header's `border-top-color` and the saved hex (`savedDiagram`), as in TB-04.3.

## Code

1. `canvas-ui/diagram-settings.ts`:
   - `DiagramSettingsColumnType` gains `paramNames?: string[]` (the catalog's param names in order) and `takesValues?: boolean`.
   - New `paramNamesOf(columnType)`: `paramNames` when given, else from `defaultParams`: one item gives `["length"]`, two give `["precision", "scale"]`, none gives `[]` (the preview's list).
   - New pure `columnTypeParamsProblem(columnType: DiagramSettingsColumnType | undefined, paramsText: string): string | null`, D4's rules in this order:
     - `null` when `columnType` is undefined (a custom type), `takesValues`, or `paramsText.trim()` is empty;
     - split on `,`, trim each;
     - more items than `paramNamesOf` gives: `typeTakesNoParams(name)` when it gives none, else `typeTakesAtMostParams(name, count)`;
     - an item that is not `/^\d+$/`, or is 0, for `length`: `lengthMustBeWholeNumber`; for `precision`: `precisionMustBeWholeNumber`;
     - `scale` (always the second item, so the precision is the first) not `/^\d+$/` or above the precision: `scaleMustFitPrecision`.
2. `i18n/en.ts`, under `messages.diagramSettings`:
   - ``typeTakesNoParams: (typeName: string) => `${typeName} takes no params.` ``
   - ``typeTakesAtMostParams: (typeName: string, count: number) => `${typeName} takes at most ${count} ${count === 1 ? "param" : "params"}.` ``
   - `lengthMustBeWholeNumber: "The length must be a whole number of 1 or more."`
   - `precisionMustBeWholeNumber: "The precision must be a whole number of 1 or more."`
   - `scaleMustFitPrecision: "The scale must be a whole number from 0 up to the precision."`
3. `canvas-ui/diagram-settings-dialog-view.svelte` (shared, so both canvases get it):
   - `const typeParamsProblem = $derived(isOpen ? columnTypeParamsProblem(chosenColumnType, columnTypeParams) : null);`
   - `canApply` also needs `typeParamsProblem === null`.
   - Under the type and params row: `{#if typeParamsProblem}<p id="diagram-settings-type-problem" class="text-sm text-destructive" data-type-problem>{typeParamsProblem}</p>{/if}`; the params input gets `aria-invalid={typeParamsProblem !== null}` and `aria-describedby` naming the problem while shown, copied from the name field.
4. `diagrams/diagram-settings-values.ts` `settingsColumnTypesOf`: add `paramNames` (`catalogType.params.map((param) => param.name)`, only when not empty) and `takesValues: true` when `supports` includes `"values"`; update its test.
5. Vitest, `canvas-ui/diagram-settings.test.ts`, one `test("DM-05.4 ...")` per rule: `varchar` `0` and `abc` give the length message, `100` gives null; `decimal` `10, 2` null, `0, 0` the precision message, `10, 12` and `10, -1` the scale message, `10, 2, 3` "takes at most 2 params"; a type without params and `5` gives "takes no params"; undefined (custom type) and a values type give null; a preview type with only `defaultParams: "10,2"` gets precision and scale.
6. E2E, `tests/e2e/diagram-settings.spec.ts`, reusing `diagram-settings-steps.ts` (add steps there, not to the spec):
   - `DM-05.3 Default table color offers Auto and the 12 colors; the next new table takes the chosen one` (real editor): the color choices are Auto plus the 12 names of `messages.tableColors` (13 in all); pick green, Apply, add a table: its header and saved color are green's; add another: green too. Then pick Auto, Apply, add two tables: they take the next colors in turn (TB-04.3: different from each other, never grey).
   - `DM-05.3 the preview's dialog offers the same 13 color choices` (preview page only checks the choices, D3).
   - `DM-05.4 Default column type offers the dialect's types; a new column and a new table's id use it` (real editor, MySQL blog): the picker lists the catalog's types (at least `bigint`, `varchar`, `decimal`); choose `varchar`, params `100`, Apply; add a column to `users`: `varchar(100)`; add a table: its `id` is `varchar(100)`. Then `decimal` with `10, 2`: a new column shows the type as the canvas formats it (read `formatColumnType` for the spacing).
   - `DM-05.4 params the type does not allow keep Apply disabled with a message` on both canvases (loop over the preview and the real page like D2's test): `varchar` with `0` shows `[data-type-problem]` "The length must be a whole number of 1 or more." and Apply is disabled; `100` hides it and Apply is enabled.
## Steps

1. `git pull` on `feat/diagram-settings`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`; Rust only if the core changed (fmt, clippy, tests, `cargo clean`). Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the DM-05.3 and DM-05.4 tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
