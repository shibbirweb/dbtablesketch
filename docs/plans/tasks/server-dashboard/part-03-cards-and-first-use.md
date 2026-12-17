# Part 3: the cards and the first-use state

## Goal

On the server build `/` shows the signed-in user's diagrams as cards from one `GET /api/diagrams`, never another user's; each card shows the thumbnail (loaded by revision) or a placeholder with dialect and table count ("7 tables", "Empty diagram"), the name, description, dialect, table count, "Edited <time>" and "Created <time>"; the card is a link to `/d/<id>` (click or Enter opens it, Ctrl/Cmd+click or middle click a new tab); with no diagrams, "No diagrams yet" with New diagram and Import, replaced by the list once one exists (DM-01.1, DM-01.3, DM-01.4, DM-01.7, DM-11.1).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, the criteria this part covers.
3. `apps/web/src/routes/+page.svelte` (the server branch: the list from `diagramList`, the empty state with `noDiagramsOnServerYet`, `openLaunchpad`, `reopenLastDiagram`, the `SourceCodeFooter`), `apps/web/src/lib/features/diagrams/saved-diagram-card.svelte` (PG-08.2's card: the look to match), `apps/web/src/lib/features/diagrams/launchpad-dialog.svelte` (`LaunchpadChoice`: Empty, Import SQL, Open a file).
4. `apps/web/src/lib/features/dashboard/{dashboard-state.svelte.ts, dashboard-time.ts}` and `apps/web/src/lib/storage/server-storage.ts` (`listDashboard`, `DashboardDiagram`) from part 2.
5. `apps/web/tests/server/diagrams-launchpad.spec.ts`, `account-steps.ts`, `diagram-steps.ts` (setting up users and diagrams through the API, `page.route`).

## Known facts

1. Checked 2026-12-17: in server mode `/` lists `diagramList` with the static list's card today; part 3 replaces that branch with the dashboard. PG-08.9 holds in both builds: opening `/` with no link reopens the diagram open last (a fresh browser context has none; the logo and File > Close go to the list), so a test that opened a diagram comes back through the logo, not `page.goto("/")`.
2. The thumbnail route is `GET /api/diagrams/{diagram_id}/thumbnail` (SV-06.14, 404 without one); the card adds `?revision=<thumbnail_revision>` so a later save gives a new URL and the browser never shows a stale image (DM-01.7).

## Code

Files: new `apps/web/src/lib/features/dashboard/{dashboard-page.svelte, diagram-card.svelte, diagram-thumbnail.svelte, dashboard-first-use.svelte}`, `apps/web/src/routes/+page.svelte` (the server branch renders `DashboardPage`), `apps/web/src/lib/i18n/en.ts`, new `apps/web/tests/server/dashboard-cards.spec.ts`, this README.

1. `+page.svelte`: in server mode, `provideDashboardState(...)` with the app's `ServerStorage` and render `<DashboardPage onNewDiagram={openLaunchpad} onImport={() => openLaunchpad("import-sql")} />` (or the launchpad's existing way of preselecting Import SQL) in place of the server branch's list; the static branch stays exactly as it is. New diagram in the header keeps working; after the launchpad creates a diagram the editor opens as today (DM-07). `reopenLastDiagram` keeps PG-08.9 in both builds.
2. `dashboard-page.svelte`: `load()` on mount; loading, failed (with Try again) and ready states like the static list; ready with no diagrams shows `dashboard-first-use.svelte` ("No diagrams yet", a one-line hint, New diagram and Import buttons; DM-01.4); otherwise a responsive grid of `diagram-card.svelte` for `shownDiagrams` (`ul` of `li`, the list labelled "Your diagrams" for screen readers). The sort, view, star and menu come in parts 4 and 5: leave room in the card's layout (a top-right slot for the star and menu) but render neither yet.
3. `diagram-card.svelte` (props: `diagram: DashboardDiagram`, `now: Date`): the whole card is one `<a href={resolve("/d/[id]", { id })}>` so a click and Enter open the editor and Ctrl/Cmd+click and a middle click open a new tab natively (DM-01.3); inside it `diagram-thumbnail.svelte`, the name, the description (one line for now; DM-08.5's two lines and tooltip are part 6), the dialect name and the table count ("7 tables", "1 table", "Empty diagram"), "Edited <time>" and "Created <time>" from `describeDashboardTime` with `describeExactTime` in a `title` (part 10 makes the link's accessible name). Look: PG-08.2's card (border, radius, padding, muted meta text, hover), design tokens only.
4. `diagram-thumbnail.svelte` (props: `diagramId`, `thumbnailRevision`, `dialect`, `tableCount`): with a revision, an `<img loading="lazy" decoding="async" alt="">` of `/api/diagrams/{id}/thumbnail?revision={revision}` in a fixed 16:10 box; without one (or when the image fails to load) a placeholder box with the dialect and "7 tables" or "Empty diagram" (DM-01.7). Part 9 replaces `loading="lazy"` with its own in-view loading if needed.
5. `tests/server/dashboard-cards.spec.ts`:
   - `DM-01.1 each user sees only their own diagrams from one list request`: the admin with two diagrams and a member (sign-up open) with one, each through the API; each user's `/` shows exactly their cards by name; count the `GET /api/diagrams` requests on load: one.
   - `DM-11.1 a card shows its fields`: a diagram with a description and 7 tables (a fixture document through the API): name, description, dialect, "7 tables", "Edited", "Created".
   - `DM-01.3 a card opens the editor, and Ctrl or Cmd click a new tab`: click goes to `/d/<id>`; back through the logo; Ctrl/Cmd+click opens a new page in the context at `/d/<id>` (`context.waitForEvent("page")`); Enter on the focused card opens it.
   - `DM-01.4 no diagrams shows the first-use state, replaced by the list once one exists`: a fresh user sees "No diagrams yet" with New diagram and Import; New diagram creates one (launchpad Empty); back through the logo the list shows it and the first-use state is gone; Import opens the launchpad on Import SQL.
   - `DM-01.7 a card shows the thumbnail by revision, else a placeholder`: upload a tiny WebP for a diagram through `PUT /api/diagrams/{id}/thumbnail?revision=1` (a few bytes of a valid WebP built in the test); its card's `img` `src` ends with `revision=1` and loads; a diagram without one shows the placeholder with "Empty diagram" or its table count.

## Steps

1. `git pull` on `feat/server-dashboard`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust (if changed): fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the Playwright tests for DM-01.1 (two users), DM-01.3, DM-01.4, DM-01.7 and DM-11.1 pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
