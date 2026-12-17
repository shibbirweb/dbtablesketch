# Part 5: the card menu and Delete

## Goal

The card menu holds Open, Open in a new tab, Edit, Make a copy and Delete in that order, from the menu button and from a right-click on the card; Delete asks "Delete <name>? This cannot be undone.", sends SV-06.5 and removes the card, Cancel changes nothing, and a failed delete keeps the card with the reason in a toast (DM-11.3, DM-01.5).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what part 4 left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`: DM-11.3, DM-01.5.
3. `apps/web/src/lib/features/dashboard/{dashboard-page.svelte, diagram-card.svelte, favorite-star.svelte, dashboard-state.svelte.ts}`, `apps/web/src/lib/features/diagrams/{delete-diagram-dialog.svelte, saved-diagram-card.svelte}` (the static card's menu, the pattern), `apps/web/tests/server/{dashboard-pages.ts, dashboard-sort-view-star.spec.ts}`, `messages.deleteDialog` and `messages.dashboard` in `apps/web/src/lib/i18n/en.ts`.

## Known facts

1. Checked 2026-12-17: `DashboardState.remove(diagramId)` sends `DELETE /api/diagrams/{id}` (SV-06.5) through `ServerStorage.remove` and takes the card off only after the server answers; it throws a `StorageError` (`.problem`) on failure, so a failed delete keeps the card by itself.
2. The card's buttons sit in `div[data-diagram-card-actions]` over the thumbnail's top right corner, siblings of the card's link; `favorite-star.svelte` shows the hover, focus and touch visibility to copy, and its toast (`toast.error(title, { description: describeStorageProblem(problem.problem, true) })`) is the pattern for the delete toast.
3. The static list's `delete-diagram-dialog.svelte` takes a `DiagramSummary` and says the diagram is removed "from this browser"; the Rules say reuse it, never a second copy. Its title is already `Delete "<name>"?` (DM-01.5's "Delete <name>?").
4. The UI package has `dropdown-menu` (bits-ui 2.21.0) but no context menu component; bits-ui's `DropdownMenu.Content` takes `customAnchor` (an element or anything with `getBoundingClientRect`), so one menu can open at the button or at the pointer.
5. Edit (DM-08.1) is part 6 and Make a copy (DM-11.4) is part 7: this part puts both items in the menu in their place, disabled until those parts wire them.

## Code

Files: new `apps/web/src/lib/features/dashboard/diagram-card-menu.svelte`, `apps/web/src/lib/features/dashboard/{diagram-card.svelte, dashboard-page.svelte}`, `apps/web/src/lib/features/diagrams/delete-diagram-dialog.svelte` (generalized, static behavior unchanged), `apps/web/src/lib/i18n/en.ts`, new `apps/web/tests/server/dashboard-card-menu.spec.ts`, this README.

1. `delete-diagram-dialog.svelte`: take `diagram: { name: string } | null` through a generic (`<script lang="ts" generics="Diagram extends { name: string }">`, `onDelete: (diagram: Diagram) => Promise<void>`) and an optional `description` prop defaulting to `messages.deleteDialog.description`, so the static page passes nothing new and behaves exactly as today. Add `messages.dashboard.deleteDescription`: "This cannot be undone." (DM-01.5).
2. `diagram-card-menu.svelte` (props `diagram: DashboardDiagram`, `onDelete: (diagram) => void`, optional `onEdit` and `onMakeCopy`; bindable `open` and `anchor` so the card's right-click can open it): one `DropdownMenu.Root bind:open`; the trigger is a ghost `icon-sm` button with Lucide `Ellipsis`, `aria-label` "Diagram actions" (`messages.dashboard.diagramActions`), `data-diagram-menu-button`, the star's hidden-until-hover classes (no starred case); `DropdownMenu.Content align="end" customAnchor={anchor}` (null = the trigger) holding, in this order: Open (`goto(resolve("/d/[id]", { id }))`), Open in a new tab (`window.open(<that href>, "_blank", "noopener")`), Edit (`disabled={!onEdit}`), Make a copy (`disabled={!onMakeCopy}`), a separator, Delete (`variant="destructive"`). Item texts in `messages.dashboard` (`open`, `openInNewTab`, `edit`, `makeCopy`, `delete`). When the menu closes, set `anchor` back to null.
3. `diagram-card.svelte`: render the menu beside the star in `[data-diagram-card-actions]`; `oncontextmenu` on the `article`: `event.preventDefault()`, set `anchor` to a virtual element at the pointer (`{ getBoundingClientRect: () => DOMRect.fromRect({ x: event.clientX, y: event.clientY, width: 0, height: 0 }) }`) and `open = true`, so the right-click shows the same menu at the pointer (DM-11.3). If bits-ui refuses a virtual anchor, use a 0 by 0 absolutely placed span moved to the pointer inside the card as the anchor; say which in Handoff. New card props `onDelete` (and optional `onEdit`, `onMakeCopy`) passed through.
4. `dashboard-page.svelte`: `let diagramToDelete = $state<DashboardDiagram | null>(null)`; cards get `onDelete={(diagram) => (diagramToDelete = diagram)}`; render `<DeleteDiagramDialog diagram={diagramToDelete} description={messages.dashboard.deleteDescription} onClose={() => (diagramToDelete = null)} onDelete={deleteDiagram} />` where `deleteDiagram` does `try { await dashboard.remove(diagram.id); diagramToDelete = null; toast.success(messages.diagramDeleted(diagram.name)); } catch (error) { diagramToDelete = null; toast.error(messages.dashboard.deleteFailed, { description: describeStorageProblem(<the StorageError's problem, or "failed">, true) }); }` (`deleteFailed`: "Could not delete the diagram"). Deleting the last diagram shows the first-use state (already how `dashboard-page.svelte` decides).
5. `tests/server/dashboard-card-menu.spec.ts` (helpers from `dashboard-pages.ts`; each test its own server):
   - `DM-11.3 the card menu holds Open, Open in a new tab, Edit, Make a copy and Delete, from the button and a right-click`: one diagram; click its "Diagram actions" button: `getByRole("menuitem")` texts are exactly those five in order; Escape; right-click the card's thumbnail: the same five; Open goes to `/d/<id>`; back through the logo; Open in a new tab opens a new page at `/d/<id>` (`context.waitForEvent("page")`) while the dashboard stays at `/`.
   - `DM-01.5 Delete asks first, Cancel keeps the card, Delete removes it, and a failed delete keeps it with a toast`: two diagrams; menu > Delete: dialog `Delete "Orders"?` with "This cannot be undone."; Cancel: dialog gone, both cards there; again with `page.route` on `DELETE **/api/diagrams/<id>` answering 500: Delete: a toast with "Could not delete the diagram", the card stays; unroute; Delete again: the card is gone, and after a reload it is still gone (the server deleted it) while the other card stays.
6. Static build: the static list's delete (PG-08.2 tests) must stay green; do not change `saved-diagram-card.svelte`.

## Steps

1. `git pull` on `feat/server-dashboard`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust (if changed): fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the Playwright tests for DM-11.3 and DM-01.5 pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
