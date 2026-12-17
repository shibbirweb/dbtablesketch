# Part 4: sort, view and the star

## Goal

The sort control (Last edited, Created, Name) holding after a reload; All diagrams or Favorites with `?view=favorites` and "Star a diagram to find it here."; the star button ("Add to favorites" or "Remove from favorites", `aria-pressed`) toggling at once, putting itself back with a toast when the request fails, and holding after a reload (DM-01.2, DM-10.2, DM-10.3).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what part 3 left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`: DM-01.2, DM-10.2, DM-10.3.
3. `apps/web/src/lib/features/dashboard/{dashboard-page.svelte, diagram-card.svelte, dashboard-state.svelte.ts}`, `apps/web/src/routes/+page.svelte` (the `dashboard` constant and `afterNavigate`), `apps/web/tests/server/dashboard-cards.spec.ts` (its helpers), `messages.dashboard` in `apps/web/src/lib/i18n/en.ts`.

## Known facts

1. Checked 2026-12-17: `DashboardState` already has `sort` (read from `localStorage` key `dbtablesketch:dashboard-sort`, Last edited when none), `chooseSort()`, `view`, `chooseView()`, `shownDiagrams` (view filter, then sort), `setFavorite()` (flips at once, puts the star back and returns the `StorageError` on failure, null on success), plus `viewFromUrl(url)` and `urlForView(view, url)`. Nothing renders them yet and nothing sets `view` from the URL.
2. The UI package has `dropdown-menu` (with `RadioGroup` and `RadioItem`), `button`, `tooltip` and `sonner` (`toast` from `@dbtablesketch/ui/components/ui/sonner/index.js`; the `Toaster` is in `+layout.svelte`), but no select, tabs or toggle group: use those, add no new component.
3. Every server e2e test gets its own server (`setUpThroughApi` per test), so a test sees only the diagrams it stored.
4. The first-use state shows only when `dashboard.diagrams` is empty (Handoff); the Favorites view with no starred diagram shows its own text instead.

## Code

Files: `apps/web/src/lib/features/dashboard/{dashboard-page.svelte, diagram-card.svelte}`, new `apps/web/src/lib/features/dashboard/{dashboard-toolbar.svelte, favorite-star.svelte}`, `apps/web/src/routes/+page.svelte` (view from the URL only), `apps/web/src/lib/i18n/en.ts`, new `apps/web/tests/server/dashboard-pages.ts` (shared helpers moved out of `dashboard-cards.spec.ts`), `apps/web/tests/server/dashboard-cards.spec.ts` (imports them), new `apps/web/tests/server/dashboard-sort-view-star.spec.ts`, Vitest beside the state if a function changes, `CHANGELOG.md` only if part 3 added no dashboard line, this README.

1. View from the URL: in `+page.svelte`, when `dashboard` is set, `dashboard.chooseView(viewFromUrl(page.url))` on every navigation (in `afterNavigate`, or an `$effect` on `page.url`), so a reload and Back or Forward keep `?view=favorites` (DM-10.3).
2. `dashboard-toolbar.svelte` (no props; `useDashboardState()`), shown by `dashboard-page.svelte` above the grid whenever `dashboard.diagrams` is not empty (also when Favorites is empty):
   - View: two buttons in a `div role="group" aria-label="Show"`, "All diagrams" and "Favorites", each with `aria-pressed`; a click does `dashboard.chooseView(view)` and `goto(urlForView(view, page.url), { replaceState: false, keepFocus: true, noScroll: true })` (the URL change also runs step 1; keep the two in step without a loop).
   - Sort: a `DropdownMenu` whose trigger is an outline button "Sort: Last edited" (label `messages.dashboard.sortBy(<choice>)`, aria-label "Sort diagrams"), holding a `RadioGroup` bound to `dashboard.sort` with items "Last edited", "Created", "Name"; choosing calls `dashboard.chooseSort(sort)`.
   - Look: one row, view buttons left, sort right, small (`size="sm"`), design tokens only, like the page's existing header buttons.
3. `dashboard-page.svelte`: when the view is Favorites and `shownDiagrams` is empty, render `p[data-dashboard-no-favorites]` "Star a diagram to find it here." in place of the grid (never the first-use state).
4. `favorite-star.svelte` (props `diagram: DashboardDiagram`): a ghost icon button in the card's marked slot (absolutely placed over the thumbnail's top right corner, a sibling of the link, so clicking it never opens the diagram), Lucide `Star`, filled (`fill-current`, a warm token if one exists, else `text-foreground`) when `diagram.isFavorite`; `aria-label` "Add to favorites" or "Remove from favorites", `aria-pressed={diagram.isFavorite}`, `data-favorite-star`; visible always when starred, else on card hover or focus within (and always on touch: `@media (hover: none)`). Click: `const problem = await dashboard.setFavorite(diagram.id, !diagram.isFavorite); if (problem) { toast.error(messages.dashboard.favoriteFailed, { description: describeStorageProblem(problem, true) }); }` (check `describeStorageProblem`'s signature in `save-places.ts`; use the same reason text the failed list shows). In the Favorites view, unstarring removes the card from the list at once (that is `shownDiagrams`), which is expected.
5. Messages under `messages.dashboard`: `show` ("Show"), `allDiagrams`, `favorites`, `sortDiagrams` ("Sort diagrams"), `sortBy(choice)` ("Sort: <choice>"), `sortEdited` ("Last edited"), `sortCreated` ("Created"), `sortName` ("Name"), `noFavorites` ("Star a diagram to find it here."), `addToFavorites`, `removeFromFavorites`, `favoriteFailed` ("Could not change the favorite").
6. `tests/server/dashboard-pages.ts`: move `emptyDocument`, `tinyWebpImage`, `tableAt`, `diagramDocument`, `storeDiagram`, `countListRequests`, `cardGrid`, `cardOf`, `expectCardNames`, `goBackThroughTheLogo` (and the `DiagramFields` type) there, exported; `dashboard-cards.spec.ts` imports them and its tests stay as they are.
7. `tests/server/dashboard-sort-view-star.spec.ts` (each test sets up its own server):
   - `DM-01.2 sorts by Last edited, Created or Name, and the sort holds after a reload`: store "beta" then "Alpha" then "Gamma" (creation order), then save "beta" again through the API (`PUT` its document, so its edit is newest); `/` shows `beta, Gamma, Alpha` (Last edited); Sort > Created shows `Gamma, Alpha, beta`; Sort > Name shows `Alpha, beta, Gamma` (case ignored); reload keeps Name and the trigger reads "Sort: Name". If two API writes can land in the same second, set distinct times the way part 3's tests do, or wait for a second between writes only if no other way exists (say which in Handoff).
   - `DM-10.3 Favorites shows only starred diagrams, from the URL`: three diagrams, star one through the API (`PUT /api/diagrams/{id}/favorite`); Favorites button: the URL has `?view=favorites` and only that card shows; reload keeps it and the Favorites button is `aria-pressed="true"`; All diagrams shows all three and the URL has no `view`; a user with diagrams and no favorites at `/?view=favorites` sees "Star a diagram to find it here." and no first-use state.
   - `DM-10.2 the star toggles at once, holds after a reload, and puts itself back on failure`: star a card through its "Add to favorites" button: it becomes "Remove from favorites" with `aria-pressed="true"`; reload: still starred; then `page.route("**/api/diagrams/*/favorite", (route) => route.fulfill({ status: 500, ... }))` and click "Remove from favorites": a toast with "Could not change the favorite" shows and the button ends as "Remove from favorites", `aria-pressed="true"`; unroute, reload: still starred. Also check the click did not open the diagram (URL still `/`).

## Steps

1. `git pull` on `feat/server-dashboard`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust (if changed): fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the Playwright tests for DM-01.2, DM-10.2 and DM-10.3 pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
