# Part 9: many diagrams

## Goal

With 500 diagrams the dashboard makes one list request, keeps fewer than 60 cards in the DOM (a virtualized grid, as PF-01.3), requests thumbnails only for cards in view and the next row, and scrolling to the end shows the last diagram (DM-01.8).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what part 8 left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`: DM-01.8 (and DM-08.5: an empty description leaves no empty space).
3. `apps/web/src/lib/features/shell/virtual-window.ts` (`rowOffsets`, `rowAt`, `visibleRows`), `apps/web/src/lib/features/issues/issues-window.ts` (a small user of it), `apps/web/src/lib/features/dashboard/{dashboard-page.svelte, diagram-card.svelte, diagram-thumbnail.svelte}`, `apps/web/tests/server/{dashboard-pages.ts, dashboard-cards.spec.ts}`.

## Known facts

1. Checked 2026-12-17: the app virtualizes lists with its own `virtual-window.ts` (PF-01.3: the tables panel, search results, the issue list); no virtualizer package. Use it for the grid's rows, never a new dependency.
2. The dashboard grid is `ul[aria-label="Your diagrams"][data-dashboard-grid]` with 1, 2 or 3 columns (`sm:grid-cols-2 lg:grid-cols-3`) inside the page, which scrolls as a whole (the window scrolls, not an inner box). Cards differ in height (a description of zero to two lines), and the cards of one row share its height.
3. The list already comes from one request (`loadOnce`, DM-01.1). The thumbnail is an `img loading="lazy"` in `diagram-thumbnail.svelte`.
4. Each server e2e test has its own server; diagrams are stored through `POST /api/diagrams` (`storeDiagram`), thumbnails through `PUT .../thumbnail?revision=<n>` (`tinyWebpImage`).

## Code

Files: new `apps/web/src/lib/features/dashboard/{dashboard-grid-window.ts, dashboard-grid-window.test.ts}`, `apps/web/src/lib/features/dashboard/{dashboard-page.svelte, diagram-thumbnail.svelte}` (and `diagram-card.svelte` only if its height needs it), `apps/web/tests/server/dashboard-pages.ts` (a seeding helper), new `apps/web/tests/server/dashboard-many-diagrams.spec.ts`, this README.

1. `dashboard-grid-window.ts` (pure, Vitest): `columnsFor(gridWidth)` (1, 2 or 3 at the same breakpoints as the Tailwind classes; read them from the grid's computed `grid-template-columns` at run time if simpler, and say which in Handoff), `cardRows(diagrams, columns)` (the shown diagrams cut into rows), and the drawn range from `visibleRows(rowOffsets(rows, heightOf), scrollTopInGrid, viewHeight, 1)`: the rows in view and one more on each side, so thumbnails load for the cards in view and the next row only (DM-01.8).
2. Row heights: an estimate (a card without a description) for rows never drawn, and the measured height (a `ResizeObserver` on each drawn row, or `bind:clientHeight`) once a row has been drawn, kept by row index and reset when the columns or the shown diagrams change. The grid is one block whose height is the last offset; the drawn rows sit at their offsets (padding above and below, or `transform: translateY`), each row a CSS grid of its cards with the same gap as today, so the look does not change for a short list.
3. `dashboard-page.svelte`: keep the `ul[aria-label="Your diagrams"][data-dashboard-grid]` with `li` per drawn card (`aria-setsize={shownDiagrams.length}` and `aria-posinset` on each `li`); follow the window's scroll (`scrollY` minus the grid's top, from `getBoundingClientRect`) and its height, and the grid's width for the columns (`ResizeObserver`). Sort, view, star, Edit, Make a copy and Delete keep working on the drawn cards (they read `shownDiagrams`).
4. `diagram-thumbnail.svelte`: `loading="eager"` (only drawn cards exist, so the window decides what loads; `lazy` would also hold back the next row); keep `decoding="async"`.
5. Focus: when a card's link, star or menu button inside the grid gets focus, scroll it into view (`block: "nearest"`) so Tab past the last drawn row draws the next one; part 10 checks Tab order end to end.
6. `tests/server/dashboard-pages.ts`: `seedDiagrams(request, count, { withThumbnails })` storing `count` diagrams named `Diagram 001` to `Diagram 500` (zero padded so Name order is plain) in batches of about 10 at a time, each with a thumbnail when asked.
7. `tests/server/dashboard-many-diagrams.spec.ts` (`test.setTimeout` raised for the seeding; viewport 1280 by 800):
   - `DM-01.8 with 500 diagrams one list request, fewer than 60 cards in the page, thumbnails only in view and the next row, and the end reachable`: seed 500 with thumbnails; count `GET /api/diagrams` and `GET .../thumbnail` requests from before `page.goto("/")`; after the grid shows and the network is idle: one list request; `[data-dashboard-diagram]` count below 60; every thumbnail request belongs to a card whose top is above the viewport's bottom plus one row's height (read the cards' boxes), and their number is at most the drawn cards; Sort > Name, then scroll to the end (`window.scrollTo(0, document.body.scrollHeight)` a few times, or `End`): the card "Diagram 500" is visible, and the page still holds fewer than 60 cards.
   - `DM-01.8 a short list looks as before`: three diagrams: three cards in one row of the grid, as `dashboard-cards.spec.ts` expects (keeps the virtualization invisible for small lists).

## Steps

1. `git pull` on `feat/server-dashboard`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust (if changed): fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the DM-01.8 Playwright test passes in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
