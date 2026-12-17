# Part 2: the dashboard state

## Goal

`ServerStorage`'s list gives the server's fields (description, created time, thumbnail revision, favorite); a rune-based dashboard state class sorts by Last edited (default, newest first), Created (newest first) or Name (A to Z, ignoring case) and remembers the sort in that browser, reads All or Favorites from `?view=favorites`; the time text reads "just now", "5 minutes ago", "3 hours ago", "yesterday", "4 days ago" and a date from 7 days on, with the exact local time for the tooltip; the core refuses a name that is empty after trimming (DM-01.2 and DM-10.3 logic, DM-08.3 core half, DM-11.2).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, the criteria this part covers.
3. `apps/web/src/lib/storage/server-storage.ts` (`DiagramListItem`, `summaryOf`, `list()`), `apps/web/src/lib/storage/storage-adapter.ts` (`DiagramSummary`), `apps/web/src/lib/features/diagrams/diagram-list-state.svelte.ts` (the static list's state, the pattern for a rune class through context), `apps/web/src/lib/features/diagrams/saved-time.ts` and its test (the static list's time text; not changed here).
4. `crates/dbtablesketch-core/src/field_checks.rs` (`DIAGRAM_FIELD_CHECKS`, `is_non_empty_text`) and `src/operations/diagram_operations.rs` (`diagram.update`), `apps/web/src/lib/core/ts-core/field-checks.ts` (`diagramFieldChecks`) and `operations/diagram-operations.ts`, and where each core's tests for `diagram.update` live.

## Known facts

1. Checked 2026-12-17: the server's list answers `id`, `name`, `dialect`, `table_count`, `updated_at`, `description`, `created_at`, `thumbnail_revision` (null without one) and `is_favorite` (SV-06.12, DM-10.1), but `ServerStorage`'s `DiagramListItem` and `summaryOf` read only the first five.
2. Both cores accept any string as the diagram's name today (`Value::is_string`, `isText`); `is_non_empty_text` does not trim. The static list's `describeSavedTime` says "now" and "Nov 3, 2026"; DM-11.2 wants "just now" and "2 Dec 2026", so the dashboard gets its own wording and the static list stays as it is.

## Code

Files: `apps/web/src/lib/storage/server-storage.ts` and its test, `apps/web/src/lib/storage/storage-adapter.ts` (only if `DiagramSummary` gains optional fields), new `apps/web/src/lib/features/dashboard/{dashboard-state.svelte.ts, dashboard-state.svelte.test.ts, dashboard-time.ts, dashboard-time.test.ts}`, both cores' diagram field checks and their tests, this README.

1. `server-storage.ts`: `DiagramListItem` gains `description`, `created_at`, `thumbnail_revision`, `is_favorite`; a new `listDashboard(): Promise<DashboardDiagram[]>` (or `list()` returning a richer type that still satisfies `DiagramSummary`; pick the one that leaves the static adapter untouched) maps them to `{ id, name, description, dialect, tableCount, editedAt, createdAt, thumbnailRevision: number | null, isFavorite }`, reading missing or wrong-typed fields safely (empty description, `null` revision, `false`). Tests for the mapping.
2. `dashboard-state.svelte.ts` (a rune class through context, like `DiagramListState`; components only render it):
   ```
   type DashboardSort = "edited" | "created" | "name";   type DashboardView = "all" | "favorites";
   diagrams = $state.raw<DashboardDiagram[]>([]); status; problem; sort; view
   load()                          // one list request (DM-01.1)
   shownDiagrams (derived)         // view filter, then sort: edited and created newest first, name A to Z with localeCompare(..., { sensitivity: "base" })
   chooseSort(sort)                // stores it in localStorage under "dbtablesketch:dashboard-sort" (DM-01.2: per browser, survives a reload); an unknown stored value reads as "edited"
   viewFromUrl(url) / urlForView(view)   // `?view=favorites` or no parameter (DM-10.3); the page wires it to the router in part 4
   setFavorite(id, isFavorite)     // flips at once, calls the client (part 1's routes), puts it back and returns the problem on failure (part 4 shows the toast)
   remove(id), replace(diagram), add(diagram)   // for parts 5 to 7
   ```
   Vitest: `test("DM-01.2 ...")` the three sorts (names in mixed case), the stored sort read back and an unknown one ignored; `test("DM-10.3 ...")` Favorites keeps only starred diagrams in the chosen sort, and the URL round trip.
3. `dashboard-time.ts`: `describeDashboardTime(isoTime, now, locale = "en-GB")` with `Intl.RelativeTimeFormat(locale, { numeric: "auto" })`: under a minute "just now" (from `messages`), then minutes, hours, "yesterday" (one calendar day back in local time), days up to 6, then `Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" })` ("2 Dec 2026"); `describeExactTime(isoTime)` for the tooltip (`dateStyle: "full", timeStyle: "short"` or similar); the raw text when it does not parse. `test("DM-11.2 ...")` with a fixed `now` checks each step: 30 s, 5 min, 3 h, yesterday, 4 days, 8 days, and the tooltip text.
4. Both cores: the diagram's `name` must be text that is not empty after trimming (a new `is_non_blank_text` / `isNonBlankText`, used only for the diagram name so other fields keep their rules); a blank name fails the operation with the cores' usual `invalid_op` shape. Rust test `// AC: DM-08.3` above `#[test]` and the TypeScript core's test named `DM-08.3 ...`, each sending `diagram.update { set: { name: "   " } }` and finding the failure and the name unchanged. If a shared conformance fixture lists `diagram.update` cases (`packages/core-protocol/fixtures/`), add the blank-name case there instead so both cores read it.

## Steps

1. `git pull` on `feat/server-dashboard`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust (if changed): fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the Vitest tests for DM-01.2, DM-10.3, DM-11.2 (a fake clock) and the core test for DM-08.3 pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
