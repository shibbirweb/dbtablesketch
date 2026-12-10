# Part 3: Driver link and ready

## Goal

`/app/?driver=pgsql` and `driver=mysql` start a new diagram of that dialect, an unknown value MySQL with a notice (DB-05.1); e2e tests for the criteria the UI shows (from `coverage.md`); the CHANGELOG line; every check green; the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` and Handoff from part 2.
- The files the Code section names, by line range.

## Known facts

- (2026-12-10, adviser) The start page is `apps/web/src/routes/+page.svelte`: `afterNavigate` with `navigation.type === "enter"` reopens the last diagram (`:70` to `:84`, PG-08.9); `saveNewDiagram` (`:162`) creates a diagram through `createNewDiagram` and goes to `/d/[id]`; `newDiagramPlace()` (`:108`) gives `device`, `browser` or `later`. The default name is `messages.newDiagramDialog.defaultName` ("Untitled diagram"). The `Toaster` sits in `routes/+layout.svelte`, so a toast shown before `goto` stays visible in the editor.
- (2026-12-10, adviser) `Dialect` is `"mysql" | "mariadb" | "postgresql" | "sqlserver" | "sqlite"` (`packages/core-protocol/src/model.ts:10`). The editor removes its own query parameter with `replaceState` (`features/shell/diagram-editor.svelte:601` to `:612`): copy that.
- (2026-12-10, adviser) E2e: `page.goto(\`${basePath}/?driver=pgsql\`)` (base path and the answered first visit as in `saving-reopen-last.spec.ts`); the status bar's dialect button is `getByRole("button", { name: "Dialect: PostgreSQL. Change the dialect" })` (`dialect-change.spec.ts:19`); the type field is `[data-column-type="<table>.<column>"]` and its list `getByRole("listbox", { name: "Column types" })` (`columns-postgresql-enums.spec.ts:24` to `:119`).
- (2026-12-10, adviser) Part 2 added `isListed?: boolean` to `CatalogType` in `packages/core-protocol/src/catalog.ts`; it is the protocol's only camel case field (the others are snake case: `array_dims`, `core_heap_bytes`, `protocol_version`), so this part renames it (D5).

## Code

Files: `apps/web/src/lib/features/diagrams/driver-link.ts` (new) and `driver-link.test.ts` (new), `apps/web/src/routes/+page.svelte`, `apps/web/src/lib/i18n/en.ts`, `apps/web/tests/e2e/dialect-criteria.spec.ts` (new), `CHANGELOG.md`, and the `is_listed` rename in the files listed in step 4.

1. `driver-link.ts`: a lookup table, not a `switch` (AGENTS.md: dialects are registry entries):

   ```ts
   /** `?driver=` values (DB-05.1, plan D5); matched without case. */
   const dialectsByDriver: Record<string, Dialect> = {
     pgsql: "postgresql",
     postgresql: "postgresql",
     mysql: "mysql",
   };
   export const driverSearchParameter = "driver";
   /** The dialect a driver link asks for; null when there is no link. An unknown value is MySQL. */
   export function dialectOfDriverLink(url: URL): { dialect: Dialect; isKnown: boolean } | null
   ```

   `driver-link.test.ts` (Vitest), titles starting `DB-05.1`: `pgsql` and `PostgreSQL` give postgresql, `mysql` gives mysql, `oracle` gives mysql with `isKnown: false`, an empty value counts as unknown, no parameter gives null.

2. `+page.svelte`: in the `afterNavigate` "enter" handler, first check the driver link; when there is one, start the new diagram and skip the reopen (the link wins over PG-08.9, whatever `isReopenLastDiagramOn` says):

   ```ts
   afterNavigate((navigation) => {
     if (navigation.type !== "enter") {
       return;
     }
     const driverLink = dialectOfDriverLink(page.url);
     if (driverLink) {
       void startDiagramFromDriverLink(driverLink);
       return;
     }
     if (savingPreferences.isReopenLastDiagramOn) {
       void reopenLastDiagram();
     }
   });

   async function startDiagramFromDriverLink(driverLink: { dialect: Dialect; isKnown: boolean; driver: string }) {
     // First remove ?driver= (replaceState, as diagram-editor.svelte:607 to :610), so a reload or Back makes no second diagram.
     if (!driverLink.isKnown) {
       toast.info(messages.driverLink.unknownDriver(driverLink.driver));
     }
     // This device needs a folder window, which needs a click: use "later" there.
     const place = newDiagramPlace() === "device" ? "later" : newDiagramPlace();
     await saveNewDiagram({ diagramName: messages.newDiagramDialog.defaultName, dialect: driverLink.dialect, place }, { replaceState: true });
   }
   ```

   So `dialectOfDriverLink` also returns `driver`, the value as typed (adjust step 1's type).    `page` comes from `$app/state` (check how `diagram-editor.svelte` imports it). `saveNewDiagram` calls `goto(...)` without `replaceState`; add the optional second argument shown above so Back leads to the list, not to the link again.

3. `en.ts`: a `driverLink` group with `unknownDriver: (driver: string) => \`"${driver}" is not a database DBTableSketch knows, so the new diagram uses MySQL.\``. Use the toast kind the start page already uses for notices (`toast.info` if present in the sonner wrapper, else `toast`).

4. Rename `isListed` to `is_listed` (D5) in `packages/core-protocol/src/catalog.ts`, `ts-core/type-catalog/catalog-type.ts`, `features/tables-panel/column-type-text.ts`, their tests (`git grep -n isListed -- apps packages docs/plans/09-core-interface.md`; leave `design-preview/preview-objects.ts`, whose `isListed` is an unrelated local function) and `docs/plans/09-core-interface.md`. Run the core, tables-panel and core-protocol Vitest suites after.

5. `tests/e2e/dialect-criteria.spec.ts` (new, small; every test opens its own page; real editor only, the preview has no start page):
   - `DB-05.1 ?driver=pgsql starts a new PostgreSQL diagram`: goto `?driver=pgsql`, the editor opens (`/d/`), the status bar shows PostgreSQL, the URL has no `driver`.
   - `DB-05.1 ?driver=mysql starts a new MySQL diagram`.
   - `DB-05.1 an unknown driver starts a MySQL diagram with a notice`: `?driver=oracle`, MySQL, the toast text visible.
   - `DB-05.1 a driver link wins over reopening the last diagram`: storage state from `reopenLastDiagramStorageState` with a saved diagram (as `saving-reopen-last.spec.ts` sets one up), then `?driver=pgsql` opens a new PostgreSQL diagram, not the saved one.
   - `DB-04.1 switching the dialect changes the type picker and the attributes`: on a new diagram with one table (add it as `tables.spec.ts` does), open the type list: PostgreSQL shows `jsonb`, not `tinyint`; switch to MySQL in the status bar: shows `tinyint`, not `jsonb`; the attributes row shows MySQL's `Unsigned` only in MySQL (check the attribute names in `columns-attributes.spec.ts`).
   - `DB-07.1 the picker finds geometry, geography and int[] in PostgreSQL`, and `DB-07.1 the picker finds set, year and date in MySQL`: type the text, the option is in the list, choose it, the Issues panel has no entry for the column (`issuesPanel` as in `dialect-change.spec.ts:23`). `geometry` and `geography` are not in the unfiltered list (D4).

6. `CHANGELOG.md`, under `## [Unreleased]` `### Added`, one line for users, for example: "A link to `/app/?driver=pgsql` or `?driver=mysql` starts a new diagram for that database, and the type picker now finds every built-in PostgreSQL and MySQL type when you type its name, such as `geography`, `int4range` or `multipolygon`."

7. Fill Result in `coverage.md` for DB-04.1 (e2e half), DB-05.1 and DB-07.1 (picker half). Push, read `gh pr checks 540`, fix what this part broke. Then `gh pr ready 540`.

Never run Playwright locally; CI's shards run the new spec.

## Steps

1. `git pull` on `feat/dialect-criteria`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#N] ...` or `test:[#N] ...`, `#N` from Base), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
