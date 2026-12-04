# Columns and dialects on the real editor, matching the design preview

Issues: #39 (CO-09), #34 (CO-04), #395 (CO-21), #240 (DB-14).
Criteria: CO-09.3 to CO-09.6, CO-04.2, CO-04.3, CO-21.1, DB-14.1, DB-14.2
(all in `docs/plans/acceptance/01-canvas-editor.md`). Read only the
criteria your part names.
Worktree: worktrees/columns-and-dialects.
Branch: feat/columns-and-dialects (one branch for every part).
Pull request: #431, `feat:[#39] columns and dialects on the real
editor, matching the design preview` (a draft the adviser opened; the last
part marks it ready).
Commits: `feat:[#<issue of the part's feature>] summary`
(`test:[#N] ...` for a part that only adds tests).

Rules for every part:
- The design preview (`/d/online-shop` on PostgreSQL, `/d/blog` on MySQL,
  `apps/web/src/lib/features/design-preview/`) already has every feature
  here. The real editor must match it exactly, look and behavior. Build
  from the preview's own components: move what is needed into a shared
  place both pages render (`features/canvas-ui/` for the canvas,
  `features/tables-panel/` or a shared folder for the Tables list, as the
  earlier slices did). Never change how the preview looks or behaves.
- If a criterion disagrees with the preview, the preview wins: reword the
  criterion in `01-canvas-editor.md` to match it and leave it unticked.
- Behavior tests run the same steps on both pages
  (`apps/web/tests/e2e/canvas-behavior.spec.ts` and the Tables list specs,
  helpers in `canvas-behavior-pages.ts`); new visible states go into the
  pixel comparison (`tests/e2e/design-parity.spec.ts`,
  `design-parity-pages.ts`). Test names start with exactly one criterion
  ID.
- UI code never touches the model: changes go through the core
  (`apps/web/src/lib/core/ts-core/operations/`, sent by `CoreClient`), each
  as one undo step. A file format or protocol change updates
  `06-data-model.md` and `09-core-interface.md` (and upgrades older files).
  New dialect mappings and validation rules are new entries in a
  registry, never a growing `match` (AGENTS.md, Architecture).
- Real editor: `features/tables-panel/` (`column-row.svelte`,
  `column-attributes.svelte`, `column-type-picker.svelte`,
  `column-types.ts`, `default-values.ts`), `features/canvas-ui/table-card/`
  (shared with the preview), `features/issues/`, `features/shell/`
  (`editor-status-bar.svelte` has the `dialectControl` slot). Preview:
  `design-preview/tables-panel/` (`column-attributes-row.svelte`,
  `enum-values-row.svelte`, `column-type-picker.svelte`,
  `column-row-editor.svelte`), `design-preview/dialect-switch.svelte`,
  `design-preview/preview-dialects.ts`, `mysql-types.ts`,
  `postgresql-types.ts`, `design-preview/preview-issues.ts`,
  `design-preview/canvas/table-node.svelte`. Find a feature with
  `grep -n`; the preview's comments name them ("feature 13" and so on).
- Never run Playwright on the laptop (owner, 2026-12-04: it hung the
  machine). Run vitest, `bun test` and `bun run check` locally; write the
  e2e tests, commit and push, then wait for CI on the pull request above
  (`gh pr checks <n> --watch`; a failing job's log with
  `gh run view --job <id> --log-failed`) and fix what the part broke
  before ending. A failure the part did not cause goes into Handoff.
- New e2e tests go in a spec file of their own per feature (for example
  `columns-attributes.spec.ts`, `columns-enums.spec.ts`,
  `dialect-change.spec.ts`), never appended to `canvas-behavior.spec.ts`
  or another large file; new pixel comparisons go in
  `design-parity-<feature>.spec.ts` (owner, 2026-12-04; AGENTS.md, Small
  e2e files). Every test stands alone.
- Keep the speed budgets: never change `performance-budgets.json` or the
  measuring code.
- Temp files outside the repository go in
  `~/prefetch/dbtablesketch/columns-and-dialects/`, never in `/tmp`.

## Part 1: the attributes toggle (CO-04.2)

Status: Done

Read: CO-04.2; `column-attributes-row.svelte` and where
`column-row-editor.svelte` shows its toggle in the preview; the real
`column-attributes.svelte` and `column-row.svelte`.
Do: the toggle on each column row in the real Tables list opens the
attributes row as in the preview (default value, auto increment or
identity on PostgreSQL, unsigned for MySQL number types), highlighted
while the column has any, with the preview's tooltip; each change one
undo step through the core.
Tests: CO-04.2 behavior tests on both pages (PostgreSQL and MySQL
samples); the open row in the pixel comparison; vitest.
Done when: CO-04.2 has passing tests on both pages in CI.

## Part 2: attribute badges on the canvas (CO-04.3)

Status: Done

Read: CO-04.3; `table-card-model.ts` and `table-card.svelte` in
`canvas-ui/table-card/` (`isUnsigned`, the AI and `=` badges); how the
real canvas fills the card's column data (`canvas/flow-elements.ts`,
`table-card-values.ts`).
Do: the real canvas shows the "AI" badge, the "=" badge with the default
in its tooltip and `unsigned` after a MySQL number type exactly as the
preview, with the column name keeping its room; pass whatever column data
the shared card still lacks.
Also (owner, 2026-12-04, from part 1's question): auto increment is
offered on integer types only, and on MySQL unsigned is offered on
integer, decimal and float types. Change the design preview to match
(approved by the owner: today it offers auto increment on every type and
unsigned on decimal and float), let the real editor and the core's type
list offer unsigned on MySQL decimal and float, and reword CO-04.1,
CO-06 or CO-08 where they say otherwise (leave reworded ones
unticked). Test which checkboxes show for an int, a decimal, a float and
a text column on both pages and both dialects.
Tests: CO-04.3 behavior tests on both pages; the badges in the pixel
comparison (both samples, both themes); vitest.
Done when: CO-04.3 has passing tests on both pages in CI.

## Part 3: editing enum values in the Tables list (CO-09.3)

Status: Done (MySQL; PostgreSQL named enums left for part 5)

Read: CO-09.3; `enum-values-row.svelte` and its use in the preview; how
the real Tables list stores values for an enum column today (CO-09.1,
`column-attributes.svelte`); `column.update` and `enum.update` in the
core.
Do: picking enum (or set on MySQL) opens the values row under the column
as in the preview: Enter or a comma adds a value, pasting "a, b" adds
both, x removes one, Backspace in the empty field removes the last,
dragging or Alt+Left/Right reorders, a repeated value is refused with the
preview's message; each change one undo step. On PostgreSQL the row edits
the named enum's values (part 5 makes the type itself); if that is not
possible yet, edit MySQL values here and say so in Handoff.
Also (adviser, 2026-12-04, from part 1's Handoff): Attributes in the real
column `...` menu still opens the older panel; make it open the new
attributes row as the preview's does, and move what the older panel
still holds (enum values, the comment) to where the preview has them.
And the real Tables list tints the focused column's row while the
preview does not: match the preview, then remove the mask part 1 added
to the attributes row comparison (`4401ad3`) so the row is compared
whole.
Tests: CO-09.3 behavior tests on both pages (the blog sample for MySQL);
the values row in the pixel comparison; vitest.
Done when: CO-09.3 has passing tests on both pages in CI (for MySQL at
least; Handoff says what is left for PostgreSQL).

## Part 4: MySQL enums on the canvas (CO-09.4)

Status: Done

Read: CO-09.4; how the preview's table card writes `enum('a','b')`, cuts
it at half the row and shows every value in a tooltip.
Do: the same on the real canvas, from the shared table card.
Also (owner, 2026-12-04, two preview changes approved after part 2):
when a column's type changes to one that cannot have auto increment or
unsigned, the preview must clear them, as the real editor already does;
and the preview's fit of a table's width (double-click on its corner)
must count the `unsigned` text, as the real canvas does. Change the
preview for both and test both on both pages.
Tests: CO-09.4 behavior tests on both pages (blog sample); a long enum in
the pixel comparison; vitest.
Done when: CO-09.4 has passing tests on both pages in CI.

## Part 5: PostgreSQL named enums (CO-09.5)

Status: Done

Read: CO-09.5; how the preview makes a named enum when enum is picked
(`<table>_<column>`, renamable, unique names), the type picker's Enums
group (`column-type-picker.svelte`), and the canvas's name with values in
a tooltip; the core's `enum.add`, `enum.update`, `enum.delete`.
Do: the same on the real editor through the core; the values row of part
3 edits the named enum, so every column using it shares the values. If
the part is too big, do the type and the picker first and split the
canvas tooltip into a part 5b.
Tests: CO-09.5 behavior tests on both pages (online shop sample); the
picker's Enums group in the pixel comparison; core unit tests for any new
operation rule; vitest.
Done when: CO-09.5 has passing tests on both pages in CI, and CO-09.3's
PostgreSQL side is covered too.

## Part 6: the empty enum issue (CO-09.6)

Status: Done

Read: CO-09.6; how the preview finds issues (`preview-issues.ts`) and how
the real Issues panel gets its issues (`features/issues/`,
`panel-issue.ts`, `core-session.svelte.ts`); `10-architecture.md` on
registries.
Do: an enum with no values is listed in the real Issues panel exactly as
in the preview (text, severity, the table it points to, the fix if the
preview offers one). If the real editor has no rule registry yet, add the
smallest one (rules as entries, the core or a pure function computing
issues from the document) with this rule as its first entry, and say in
Handoff how the next rules plug in. Do not add the preview's other sample
rules; that is the validation rules slice.
Also (owner, 2026-12-04, two more changes approved, both pages):
- The fitted width of a table (double-click on its corner) must count
  the "AI" and "=" badges, on the preview and the real canvas, so a
  fitted table never cuts a column name (posts.view_count in the blog
  sample is cut today). Test it on both pages.
- Add PostgreSQL `point` to the preview's type list where the real
  list has it (Other group), then widen part 5's type list pixel
  comparison to the whole list.
Tests: CO-09.6 behavior tests on both pages; unit tests for the rule;
vitest.
Done when: CO-09.6 has passing tests on both pages in CI.

## Part 7: column templates (CO-21.1)

Status: Done

Read: CO-21.1; the Templates menu beside Add column in the preview's
table list item and what each template adds per dialect.
Do: the same menu in the real Tables list: id primary key (`uuid` with
`gen_random_uuid()` on PostgreSQL, unsigned auto-increment `int` on
MySQL), timestamps (`created_at`, `updated_at` defaulting to now), a
nullable `deleted_at`, in the dialect's types; columns the table has are
skipped with the preview's message; one undo step through the core (one
operation batch).
Tests: CO-21.1 behavior tests on both pages and both dialects; the menu in
the pixel comparison; vitest.
Done when: CO-21.1 has passing tests on both pages in CI.

## Part 8: the core's dialect.change (DB-14, no UI)

Status: Done

Read: DB-14.1 and DB-14.2; `09-core-interface.md` near `dialect.change`
(and the capability note around line 245); the preview's conversion
(`preview-dialects.ts`, `mysql-types.ts`, `postgresql-types.ts`); the
core's operations and capabilities (`ts-core.test.ts` has "dialect.change
is not supported yet").
Do: `dialect.change` in the TypeScript core: maps every column type to
the other dialect's nearest type (unknown types kept) and known default
functions (`now()`, `CURRENT_TIMESTAMP`); MySQL to PostgreSQL turns each
column's enum values into a named enum of its own, PostgreSQL to MySQL
copies a named enum's values into each column using it; one undo step;
returns the report of columns with no exact match (old and new type). The
type mappings are registry entries per dialect pair. Report the
capability, update `09-core-interface.md`, and add the conformance check
the criterion names.
Tests: core unit tests for every mapping group, enums both ways, defaults,
unknown types, undo and the report; the conformance check; vitest.
Done when: `dialect.change` is a capability with passing unit and
conformance tests.

## Part 9: switching the dialect in the editor (DB-14.1, DB-14.2)

Status: Done

Read: DB-14.1 and DB-14.2; `dialect-switch.svelte` and the preview's
`dialectControl` snippet in `preview-editor.svelte`; the real
`editor-status-bar.svelte`.
Do: the dialect badge in the real status bar is the preview's menu
(PostgreSQL, MySQL), shared from one component; switching sends
`dialect.change`, and every column without an exact match is listed in
the Issues panel with its old and new type, as in the preview. One undo
step.
Also (owner, 2026-12-04, answers to part 8's questions; both change the
design preview, approved):
- Keep DB-14.2 as written: after a switch, every column whose type had
  no exact match is listed in the Issues panel with its old and new type
  (uuid to char(36) included, not only unknown types), on both pages.
  Change the preview's Issues to list them the same way, from the core's
  report on the real page; do not reword DB-14.2.
- Change the preview's conversion to drop MySQL integer display widths
  (int(11) becomes integer) and the sizes of bit, binary and varbinary
  (bit(1) becomes boolean), as the core does, so a switched diagram
  exports valid SQL on both pages. Test a table with those types on both
  pages.
Tests: DB-14.1 and DB-14.2 behavior tests on both pages (both directions,
undo); the menu and the issues in the pixel comparison; vitest.
Done when: DB-14.1 and DB-14.2 have passing tests on both pages in CI.

## Part 10: last part, checks and the pull request

Status: Done

Read: Handoff.
First (adviser, 2026-12-04, from parts 8 and 9): the core's
`unknown_type` warning is worded differently from the preview's custom
type issue; make the real Issues panel show the preview's wording, with
a behavior test on both pages. Then the rest of this part.
Do: check every new visible state is in the pixel comparison, add the
CHANGELOG lines users would notice that earlier parts left out. Locally
run `bun run check`, `bun run test`, `bun scripts/acceptance.ts` and
`bun scripts/ci/links.ts` (and `cargo test` then `cargo clean` only if Rust
changed); never Playwright. Push, wait for every check on the pull
request (e2e shards, performance, CodeQL), write its description (test
plan as plain bullets, which criteria are fully tested, for the adviser
to tick) and mark it ready with `gh pr ready <n>`.
Done when: the pull request is ready and every check on its head commit
passed.

## Handoff

From part 10 (last part): the core's `unknown_type` warning now reads as the preview's custom
type issue, "users.email uses citext, which is not a MySQL type; it is kept as a custom type",
with the type as written (`ltree(3)`, `text[]`) through a shared `core/ts-core/column-type-text.ts`
(`columnTypeText`, moved out of `change-dialect.ts`, which uses it for the switch's report). The
code `unknown_type` and its object ids are unchanged, so no protocol or doc change. Tests: vitest
CO-03.3 in `column-acceptance.test.ts` checks the message on both dialects; e2e
`tests/e2e/columns-custom-type.spec.ts` (both pages: blog users.email citext with undo, online
shop users.name ltree(3)); `columns.spec.ts`'s CO-03.3 expects the new wording. Pixel comparison
check: every new visible state of parts 1 to 9 had one except the Issues entries for an empty
enum (part 6) and the custom type, now in `design-parity-column-issues.spec.ts` (coupons.kind and
users.name ltree(3), both themes). CHANGELOG: a Changed line for the wording, and the Added
Columns line no longer mentions the default's kind badge (gone in part 3). Local: `bun run check`,
`bun run test`, `bun scripts/acceptance.ts` (260 / 349 criteria have tests), `bun scripts/ci/links.ts`
pass; no Rust change.

From part 9 (DB-14.1, DB-14.2): the menu is one shared component,
`features/shell/dialect-menu.svelte` (props `dialect`, `isDisabled`, `onChangeDialect`; the list
is `shell/switchable-dialects.ts`, PostgreSQL and MySQL), which the preview's
`dialect-switch.svelte` now wraps and the real `diagram-editor.svelte` renders in the status
bar's `dialectControl` slot when the core reports `op:dialect.change` (else the plain badge;
disabled while read-only). The real switch is `commands/dialect-actions.svelte.ts`
(`DialectActions.changeDialect`, one `dialect.change` apply labelled "Dialect changed to MySQL",
as the preview); `CoreSession.apply` now returns the apply result, and the action keeps the
core's report as `switchReport`. The Issues entries are one shared function,
`features/issues/dialect-change-issues.ts` (`dialectChangeIssues`, message
`messages.columnWithoutExactMatch`: "users.id changed from uuid to char(36), the nearest MySQL
type", or "x.y keeps T, which has no exact match in MySQL" for a kept unknown type), listed first
on both pages while the diagram's dialect is the one switched to (undo hides them, redo shows
them again; a deleted table's entries drop; a later type edit does not remove an entry, and a new
document or a new switch replaces the report). DB-14.2 not reworded. The preview's conversion now
mirrors the core's registry (`preview-dialects.ts`: `TypeMapping` lists with `isExact`,
`convertedType` drops integer display widths and the sizes of bit, binary and varbinary), and
`PreviewDiagram.setDialect` keeps `dialectSwitchReport`. On both samples and both round trips the
preview and the core give the same types, default functions and report (vitest
`design-preview/preview-dialect-switch.test.ts`, through a real core worker): 40 columns on the
online shop to MySQL, 10 on the blog to PostgreSQL. The real editor reloads the type catalog
whenever `session.dialect` changes (the picker follows a switch, its undo and redo). Tests: vitest
`preview-dialect-switch.test.ts`, `issues/dialect-change-issues.test.ts`,
`commands/dialect-actions.svelte.test.ts`; e2e `tests/e2e/dialect-change.spec.ts` (both pages:
DB-14.1 online shop to MySQL with the payments enum and now(), undo; blog to PostgreSQL and back,
two undo steps; author_profiles with int(11), bit(1), binary(16), varbinary(255) to PostgreSQL;
DB-14.2 the 40 entries, undo, redo; the blog's 10 entries) and
`design-parity-dialect-change.spec.ts` (the button, the open menu, the users.id and
audit_events.ip_address entries, both themes). CHANGELOG has a Changed line for the switch and a
Fixed line for the preview's widths and sizes. Found, not changed: the core's `unknown_type`
warning and the preview's custom type warning still word the same thing differently (part 8's
note); both pages list it alongside a kept unknown type's switch entry.

From part 8 (DB-14, core only): `dialect.change { dialect }` is a capability of the TypeScript
core. The registry is `core/ts-core/dialect-conversion/dialect-conversions.ts` (one entry per
dialect pair: `types` as `TypeMapping { from, fromParams?, to, toParams?, isExact }`, checked in
order, and `defaultFunctions` by lower-case text; MariaDB pairs reuse MySQL's;
`dialectsWithNamedEnums` is `["postgresql"]`), the logic `change-dialect.ts` (`changeDialect`,
`convertNamedType`, `convertDefault`), the handler in `operations/diagram-operations.ts`. The
mappings are the preview's `preview-dialects.ts` lists entry for entry, so the samples convert
alike; the core differs only where the preview writes invalid SQL (flag only, preview not
changed): an integer type drops a MySQL display width (`int(11)` to `integer`, the preview gives
`integer(11)`, and `tinyint(4)` gives `smallint(4)`), and `bit`, `binary`, `varbinary` become
plain `boolean` / `bytea` (the preview keeps the parameters). Neither sample uses those. It also
converts `settings.default_column_type`. Enums as the preview: MySQL to PostgreSQL makes a named
enum `<table>_<column>` (`_2` while taken, ignoring case) for each column with values, `set`
too (reported, a set picks many); PostgreSQL to MySQL copies the values into `enum(...)` and
removes every named enum. Auto increment and unsigned are kept (the canvas shows unsigned on
MySQL only). Same dialect: no change; SQL Server and SQLite: `unsupported`. Protocol change, no
file format change: the `apply` result has an optional `dialect_change: { from, to,
columns_without_exact_match: [{ table_id, column_id, table_name, column_name, old_type,
new_type }] }` (`requests.ts`, `DialectChangeReport`), only on `apply`, not on undo or redo;
`applyAsOneStep` now returns `{ issuesChanged, dialectChange }` (the report rides on
`ChangeTracker.dialectChange`). `09-core-interface.md` describes all of it (Editing: apply,
operation rules). For part 9, the preview disagrees with DB-14.2: the preview's Issues panel
does not list inexact mappings (uuid to char(36) shows nothing); it lists only types the
dialect does not know, through its continuous custom type check ("<table>.<column> uses <type>,
which is not a MySQL type; it is kept as a custom type", `preview-issues.ts`). The core already
has that rule, `unknown_type`, worded differently ("has the type X, which MySQL does not list;
it is kept as a custom type"), so part 9 matches the wording to the preview and rewords DB-14.2
to the preview (preview wins) unless the owner says otherwise. Tests: vitest
`dialect-conversion/change-dialect.test.ts` (every mapping both ways, kept and unknown types,
defaults, enums both ways and numbering, the report, undo and redo, the default column type,
refused pairs, every registry target known to the catalog), the capability case in
`ts-core.test.ts` (replaces "not supported yet"), and the conformance check
`packages/core-protocol/conformance/checks/dialect-checks.ts` (DB-14.2, in the checks index).

From part 7 (CO-21.1): the templates are one shared definition,
`tables-panel/column-templates.ts` (`templateColumns(template, isMysql)` in plain fields,
`missingTemplateColumns` matching names ignoring case, `isAddedAtTop`, `templateUndoLabel` in the
preview's wording "created_at, updated_at added to users"), and one shared menu,
`tables-panel/column-templates-menu.svelte` (props `tableName`, `isDisabled`, `onAddTemplate`
returning how many it added; none shows the preview's toast). The preview's
`addColumnsFromTemplate` now reads the shared definition (same columns as before; the name match
now ignores case, as the real editor's names do) and its `table-list-item.svelte` renders the
shared menu. The real `column-list.svelte` renders it before Add index (the row now wraps, as the
preview's does). `ColumnActions.addTemplateColumns(tableId, template)` sends one batch: for the
id key, `primary_key: false` on any column that had it and `index.delete` of a primary index
(the preview sets those columns to no key), then one `column.add` per missing column (id at index
0, the rest at the bottom), defaults as `expression`; the dialect comes from `session.dialect`.
No protocol or file format change, no criterion reworded. Found, not changed (preview only, flag
only): the preview gives a template column the id `<table>.<name>`, so adding the id key after
renaming a table's `id` column gives two columns the same id (`users.id`), which breaks the
preview's keyed lists; the e2e tests avoid it (user_profiles and author_profiles, whose keys are
`user_id`). Tests: vitest `tables-panel/column-templates.test.ts`,
`commands/column-templates-actions.svelte.test.ts` (a real core, both dialects, undo, skipped
columns) and two cases in `design-preview/preview-diagram.svelte.test.ts`; e2e
`tests/e2e/columns-templates.spec.ts` (both pages: PostgreSQL user_profiles id, timestamps, soft
delete and three undo steps; users skipping created_at and the message; MySQL author_profiles)
and `design-parity-column-templates.spec.ts` (the button and the open menu, both themes).

From part 6 (CO-09.6): the real editor already had a rule registry in the core
(`core/ts-core/validation/`, `validationRules` in `index.ts`, error rules and warning rules as
entries `{ code, severity, check(document) }`, run after every change and pushed as the `issues`
event, which `diagram-editor.svelte` turns into panel issues pointed at the first table id). The
new rule is one more entry in `warning-rules.ts`: `enum_without_values`, one warning per column
whose enum has no values (a named enum's values, the column's own `values`, or none at all on a
catalog type that takes values, so MySQL `enum` and `set` count), worded as the preview: "<table>.<column> is an enum with no values yet",
object ids table, column (and the named enum). An enum no column uses is not listed, as in the
preview. No fix, as in the preview. The next rules plug in the same way (a function from the
document to issues, one registry line, the code in `09-core-interface.md` and the list in
`06-data-model.md`, both updated here); a one-click fix still needs a way from an issue to an
action (the panel's `IssueFix`), which the validation rules slice adds. The owner's two changes:
the shared `tableContentWidth` (`canvas-ui/table-card/table-width.ts`) counts the AI badge (26)
and the `=` badge (22, each with the row's gap), from `isAutoIncrement` and `hasDefault` that
both `widthTableOf` (real) and the preview's `widthTable` now pass; the preview's PostgreSQL list
has `point` (Other, after tsvector, as the core lists it), and
`design-parity-postgresql-enums.spec.ts` now compares the whole type list page by page as it
scrolls (it also checks both lists have the same scroll height). The blog's posts table is off
screen on the real page at the test's view (left panel 360), so the badge fit test uses
users.created_at typed `timestamp(6)` (its `=` badge makes it the widest row). Tests: vitest
`validation/enum-without-values.test.ts` and a TB-11.4 case in `canvas/table-card-values.test.ts`;
e2e `tests/e2e/columns-empty-enum.spec.ts` (both pages: CO-09.6 coupons.kind and a new
orders_status on the online shop, CO-09.6 a MySQL enum on the blog's users.display_name, TB-11.4
the fit with badges). No criterion reworded.

From part 5 (CO-09.5, and CO-09.3's PostgreSQL side): a protocol change, a new request
`enums.get` (`{ enums: EnumDetail[] }`, each enum in full with `column_count`), in
`core-protocol/src/requests.ts`, the TypeScript core (`viewing-requests.ts`), a conformance check
(`viewing-checks.ts`) and `09-core-interface.md` (Viewing table). No file format change. The editor
keeps the enums in `state/diagram-enums.svelte.ts` (`DiagramEnums`, provided in
`diagram-editor.svelte`, loaded on open and again after any `changed` with `schema_changed`).
`ColumnActions.setColumnType` on PostgreSQL links an enum's name (any case) and turns `enum` into
`enum.add` plus `column.update` in one apply (`<table>_<column>`, `_2` while taken); new
`setEnumValues` (`enum.update`, keeps comments of kept values) and `renameEnum` (refuses a taken
name, ignoring case; shows the new name at once). The picker takes `namedEnums` and lists them in
an Enums group (`column-type-text.ts`: `TypeMatch.isNamedEnum`, `typeGroupOf(option)`), and the
column row and the read-only list show the enum's name. The core's PostgreSQL catalog now
describes `enum` as the preview does and lists it last, as the preview does; the core still lists
`point`, which the preview does not (not changed, flag only: the Other group differs by that one
row, so the pixel comparison takes the Enums heading and options, not the whole list). The canvas
needed nothing new: the render data already writes the enum's name with its values. No criterion
reworded. An enum no column uses any more stays in the diagram (as in the preview). Tests:
`tests/e2e/columns-postgresql-enums.spec.ts` (both pages, online shop: CO-09.5 make, number,
refuse a taken name, rename, undo; CO-09.5 Enums group, linking shares values, canvas tooltip,
undo; CO-09.3 PostgreSQL side), `design-parity-postgresql-enums.spec.ts` (the Enums heading, the
three enum options and the shared enum's values row, both themes), vitest
`commands/column-actions.svelte.test.ts` (a real core) and `column-editing.test.ts` (picker).

From part 4 (CO-09.4): the real canvas already wrote `enum('a','b')` cut at half the row with
the values in its tooltip from the shared card (`canvas/table-card-values.ts`, the core's
`canvasType`), so the canvas needed no new drawing code. One difference found and fixed toward
the preview: the real fit-width (TB-11.4) counted an enum's whole `enum('a','b',...)` text while
the preview counts only `enum`; `widthTableOf` now counts the type name only for a column with
values. The owner's two preview changes: `PreviewDiagram.setColumnType` now goes through a new
`changeColumnType` that clears auto increment off integer types and unsigned off MySQL number
types (the same rule as `commands/column-actions.svelte.ts`), and `table-geometry.ts`'s
`tableContentWidth(table, isMysql)` counts ` unsigned` (the preview canvas passes the dialect).
CO-09.4 agrees with the preview, not reworded. Tests: `tests/e2e/columns-mysql-enums.spec.ts`
(both pages, blog: CO-09.4 type text, tooltip, cut at half after a long value, the set column;
CO-08.1 a type change to text clears AI and unsigned, undo restores; TB-11.4 author_profiles with
user_id made `bigint` fits with unsigned counted), `design-parity-mysql-enums.spec.ts` (users.role
with a long value, its canvas row, both themes), vitest `canvas/table-card-values.test.ts` and
`design-preview/preview-diagram.svelte.test.ts`. Found, not changed (both pages alike, so flag
only): the fitted width does not count the AI and `=` badges, so a widest row with a badge gets
its name cut a little after a fit (for example posts.view_count `bigint unsigned` with its `=`).

From part 3 (CO-09.3, MySQL side): the values row is shared now
(`tables-panel/enum-values-row.svelte`, props: values, an optional `namedEnum` with name, shared
count and `onRename`, `onValuesChange` returning a promise); the preview's
`design-preview/tables-panel/enum-values-row.svelte` wraps it. The pure list rules are in
`tables-panel/enum-values.ts` (vitest `enum-values.test.ts`; typing "a, a" no longer adds a value
twice, which also keeps the preview's keyed chips from breaking). The real `column-row.svelte`
shows the row for any column whose catalog type takes `values` (MySQL `enum` and `set`, a
PostgreSQL column typed `enum` with its own values) and saves through `actions.setValues(table,
column, values: string[])` (one `column.update`), then waits for the table's detail; Enter in the
type moves to the value field once the type change is back. The older `...` panel
(`column-attributes.svelte`) is deleted: Attributes opens the attributes row, and the comment is
a shared field under the row (`tables-panel/column-comment-field.svelte`, also used by the
preview's `column-row-editor.svelte`; the menu order is now Link to, comment, Attributes, as in
the preview). The real list no longer tints the focused column's row (`data-selected` stays for
CO-17), and the mask from `4401ad3` is gone from the CO-04.2 comparison. The preview has no kind
badge on the default (Function, Number, String), so the badge went with the panel: CO-05.1 and
CO-05.2 were reworded (kind kept, no badge) and CO-04.1 and CO-09.1 reworded to the attributes and
values rows, all four unticked (README: 230 ticked); `columns.spec.ts` updated to match;
`11-ui-architecture.md` and `02-feature-inventory.md` say the same. Tests:
`tests/e2e/columns-enums.spec.ts` (two CO-09.3 tests on both pages, blog sample: Enter, comma,
paste, refused repeat, undo; x, Backspace, Alt+Left/Right, drag, undo) and
`design-parity-enum-values.spec.ts` (users.role's values row and its whole column row, both
themes). Left for part 5: PostgreSQL named enums (`{ enum_id }` columns, as in the online shop
fixture) show no values row in the real editor, since the UI cannot read `schema.enums` yet
(`object.get` serves tables, relationships, groups and notes only; a protocol change). The shared
row's `namedEnum` prop is ready for it (the name field, "shared by N columns").

From part 2 (CO-04.3, the owner's attributes decision): the real canvas already drew the AI and
`=` badges and `unsigned` from the shared card (`canvas/table-card-values.ts` passes
`auto_increment` and the default, the core's `canvasType` in `render-data.ts` writes
`int unsigned` with a no-break space, as the preview), so part 2 added no canvas code, only
tests. The rule change: the core's MySQL catalog (`type-catalog/mysql-types.ts`) gives
`decimal`, `float` and `double` `supports: ["unsigned"]` (auto increment stays on integer types),
so the real row, the older `...` panel and a type change follow it; the preview's
`column-attributes-row.svelte` offers auto increment only where the new `isIntegerType` in
`preview-dialects.ts` says so. CO-08.1 reworded (unsigned on MySQL integer, decimal and float
types; auto increment on integer types only) and unticked, so the acceptance README line says
234 ticked; `06-data-model.md`'s `unsigned` row says the same. CO-06.1 and CO-04.1 already
agreed. Tests: `tests/e2e/columns-attributes.spec.ts` (CO-04.3 on both samples and CO-08.1's
checkboxes for int, decimal, float and text on both dialects, both pages),
`design-parity-column-attributes.spec.ts` (the blog's users and posts cards, and the online
shop's `order_items.quantity` row after a default and identity, both themes; the row, not the
card, since a selected card's header differs: the preview finds "a foreign key without an
index" on `order_items.order_id`, which the real editor has no rule for yet, and its hidden issue
badge moves the header's chevron next to the name), the CO-08.1 test in
`columns.spec.ts` updated, and vitest for the catalog (`column-editing.test.ts`) and the preview
rule (`preview-dialects.test.ts`). `openBoth`, `expectNoDifferences`, `themes` and
`parityPageOptions` moved from `design-parity.spec.ts` to `design-parity-pages.ts`, so a new
`design-parity-<feature>.spec.ts` imports them and calls `test.use(parityPageOptions)`.

For part 3: the real `...` menu's Attributes still opens the older CO-04.1 panel (with the enum
values and the comment). The real list tints the focused column's row (`bg-blueprint-soft/60`,
CO-17), which the preview does not; the CO-04.2 comparison in `design-parity.spec.ts` hides it
with a style on the real page (`4401ad3`). `openSample(page, side, "blog")` in
`canvas-behavior-pages.ts` opens the blog (MySQL) sample on both pages. RL-09.2
(`relationships.spec.ts`) failed once in `e2e (app 3/3)` on 2f44a69: flaky, not ours.

Before part 1: the real editor already had column types and the `...` attributes panel
(CO-04.1), enum values as a comma list in that panel (CO-09.1), SQL export of MySQL
`ENUM(...)` and PostgreSQL `CREATE TYPE ... AS ENUM` (CO-09.2), the core's `enum.add`,
`enum.update`, `enum.delete`, the shared table card in `canvas-ui/table-card/` (it already
knows `isUnsigned`), and the status bar's `dialectControl` slot. The core refuses
`dialect.change` today. CI runs e2e in five shards (`e2e (app 1/3)` to `e2e (parity 2/2)`).

## Log

- 2026-12-04 Adviser: task file, 10 parts.
- 2026-12-04 Part 1: attributes toggle and row shared with the preview (CO-04.2).
- 2026-12-04 Part 1: parity comparison leaves out the focused column's tint (CI fix).
- 2026-12-04 Adviser: develop merged in (small e2e files rule); part 2 gets the owner's attributes decision; part 3 gets the `...` menu's Attributes and the focused row's tint.
- 2026-12-04 Part 2: CO-04.3 tests on both pages; unsigned on MySQL decimal and float, auto increment on integer types only in the preview too.
- 2026-12-04 Part 2: the online shop's badge comparison takes the column's row, not the selected card (CI fix).
- 2026-12-04 Part 3: enum values row shared with the preview (CO-09.3, MySQL); the older panel gone, comment field shared, no focused row tint.
- 2026-12-04 Adviser: part 4 also makes the preview clear invalid attributes on a type change and count unsigned in the fitted width (owner).
- 2026-12-04 Part 4: CO-09.4 tests on both pages; the preview clears invalid attributes on a type change and counts unsigned in the fitted width; the real fit counts an enum's name only, as the preview.
- 2026-12-04 Part 5: PostgreSQL named enums through a new `enums.get` request; Enums group in the picker, shared values, rename (CO-09.5, CO-09.3 PostgreSQL side).
- 2026-12-04 Part 5: the empty enum's tooltip is checked on the new orders_status, not on coupons, which the real canvas culls at the test's view (CI fix).
- 2026-12-04 Adviser: part 6 also counts the badges in the fitted width and adds `point` to the preview's type list (owner).
- 2026-12-04 Part 6: `enum_without_values` warning in the core's rule registry (CO-09.6); the fitted width counts the AI and = badges; `point` in the preview's PostgreSQL list, its type list compared whole.
- 2026-12-04 Part 7: Templates menu shared with the preview (CO-21.1); one batch through the core, the id key taking the primary key.
- 2026-12-04 Part 8: `dialect.change` in the TypeScript core, mappings per dialect pair from the preview's lists, enums both ways, the report on the `apply` result, a conformance check (DB-14).
- 2026-12-04 Adviser: part 9 keeps DB-14.2 (every inexact match listed) and makes the preview's conversion drop widths and sizes (owner).
- 2026-12-04 Part 9: shared dialect menu in the real status bar, `dialect.change` with the core's report listed in Issues on both pages; the preview converts as the core (DB-14.1, DB-14.2).
- 2026-12-04 Part 9: the issue comparison takes users.id before scrolling to ip_address, which scrolled users.id out of view (CI fix).
- 2026-12-04 Adviser: part 10 first words the unknown type warning as the preview does.
- 2026-12-04 Part 10: the unknown type warning worded as the preview's custom type issue, with both pages tested; the empty enum and custom type entries in the pixel comparison; CHANGELOG lines.
- 2026-12-04 Part 10: columns.spec.ts's CO-03.3 expects PostgreSQL, the dialect its blog opens in (CI fix).
