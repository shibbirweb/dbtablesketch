# Part 10: accessibility, and the pull request ready

## Goal

Each card is one link named "orders, MySQL, 7 tables, edited 5 minutes ago"; Tab reaches each card's link, star and menu button in order with focus visible; the menu opens with Enter or Shift+F10 and works with the arrow keys; axe finds no violations on the dashboard, its first-use state and its dialogs; the CHANGELOG lines; the pull request description and `gh pr ready` (DM-11.5).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what part 9 left, including how focus scrolls the virtualized grid).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`: DM-11.5 (and TH-04.4 in `07-platform.md`, the axe rule it follows).
3. `apps/web/src/lib/features/dashboard/{diagram-card.svelte, diagram-card-menu.svelte, favorite-star.svelte, dashboard-page.svelte, dashboard-time.ts}`, `messages.dashboard` and `messages.dialectNames` in `apps/web/src/lib/i18n/en.ts`, `apps/web/tests/e2e/axe-every-screen.spec.ts` (`expectNoAxeViolations`, `inBothThemes`, the pattern), `apps/web/tests/server/{dashboard-pages.ts, account-page.spec.ts}` (axe on the server build), `CHANGELOG.md` (`## [Unreleased]`, `### Added`).

## Known facts

1. Checked 2026-12-17: the card is one `<a>` wrapping the thumbnail and texts, so its accessible name is all of its text today (Decisions, part 3); with more than 24 diagrams only the drawn cards are in the page (part 9), so the Tab test uses two cards; the star and the menu button follow it in the DOM inside `[data-diagram-card-actions]`, hidden until hover or focus (`focus-visible:opacity-100`).
2. The menu is a bits-ui `DropdownMenu` (Enter, Space and the arrow keys work on its trigger and items already); the card's right-click opens it at the pointer through `anchor` (part 5). Shift+F10 is not handled yet.
3. Server e2e tests already run axe (`@axe-core/playwright`, `new AxeBuilder({ page }).analyze()`), for example `account-page.spec.ts`; TH-04.4 checks both themes in `axe-every-screen.spec.ts`.
4. The Rules give `CHANGELOG.md` to this part: no dashboard line exists yet. `develop` has moved since the branch started (fold commits only, 5596cded); merge it before the last push so every required check reports on the head commit.
5. The adviser's memory rule: no `Closes #103` (or any feature issue) in the pull request body; the fold closes nothing early.

## Code

Files: `apps/web/src/lib/features/dashboard/{diagram-card.svelte, diagram-card-menu.svelte}` (and `favorite-star.svelte` only for focus styles), `apps/web/src/lib/i18n/en.ts`, new `apps/web/tests/server/dashboard-accessibility.spec.ts`, `CHANGELOG.md`, this README; the pull request #813 body.

1. Card name: `messages.dashboard.cardLinkName({ name, dialect, tableCount, editedText })` giving "orders, MySQL, 7 tables, edited 5 minutes ago" (dialect from `messages.dialectNames`, "1 table", "Empty diagram" lowercased as "empty diagram", the edited text from `describeDashboardTime`, lowercase "edited"); set it as the link's `aria-label`, so the name stays one short sentence while the visible texts are unchanged.
2. Focus: the link, the star and the menu button each show a visible focus ring (the app's `focus-visible:ring` tokens, as other buttons); the star and the menu button become visible when focused (already) and the ring is not clipped by the card (`overflow` on the card or thumbnail must not hide it; use `ring-offset` or an inset ring if needed).
3. Shift+F10 (and the `ContextMenu` key) while the card's link, star or menu button has focus opens the card's menu at its menu button (`anchor = null`, `open = true`), focus goes into the menu, and Escape returns focus to where it was (bits-ui does this for its trigger; for the link, give focus back to the link).
4. `tests/server/dashboard-accessibility.spec.ts` (each test its own server):
   - `DM-11.5 each card is one link with a short name`: a diagram "orders", MySQL, 7 tables, saved now: `getByRole("link", { name: "orders, MySQL, 7 tables, edited just now" })` is visible and is the card's only link; an empty diagram's link says "empty diagram".
   - `DM-11.5 Tab reaches each card's link, star and menu button in order with focus visible`: two cards; from the sort or view controls Tab moves to card 1's link, its star ("Add to favorites"), its menu button ("Diagram actions"), then card 2's link; at each step the focused element is that one (`toBeFocused`) and is visible with a focus ring (computed `outline-style` not `none` or a `box-shadow` that is not `none`).
   - `DM-11.5 the menu opens with Enter or Shift+F10 and works with the arrow keys`: focus the menu button, Enter: the menu opens with the first item focused; ArrowDown twice: "Edit" is focused; Escape: closed, focus back on the menu button; focus the card's link, Shift+F10: the menu opens; ArrowDown to "Open in a new tab" works; Escape: focus back on the link.
   - `DM-11.5 axe finds no violations on the dashboard, its first-use state and its dialogs`, in both themes (copy `inBothThemes` or put it in `dashboard-pages.ts`): the first-use state (no diagrams); the dashboard with cards, one starred, the Favorites view; the sort menu open; the card menu open; the Edit dialog; the Delete question; the Make a copy dialog.
5. `CHANGELOG.md`, under `## [Unreleased]` `### Added`, one entry for users (no criterion ids, no em-dash characters), for example: "On a self-hosted server, the start page is your dashboard: a card for each diagram with its thumbnail, name, description, database, table count and when it was edited and created, sorted by Last edited, Created or Name, with a star to keep favorites under Favorites. A card's menu (or a right-click) opens the diagram here or in a new tab, edits its name and description, makes a copy (also into another of your diagrams) and deletes it after asking. Saving in the editor keeps the card's thumbnail up to date, and a first diagram starts from New diagram or Import." Fit it to what the parts built (read the Handoff).
6. Merge `develop` (`git fetch && git merge origin/develop -m "chore:[#103] merge develop into feat/server-dashboard"`), push, wait for every check on the head commit (54 or more) and fix what this part broke.
7. Pull request #813: rewrite its body (`gh pr edit 813 --body-file <file in ~/prefetch/dbtablesketch/server-dashboard/>`): a short summary of the dashboard (DM-01, DM-08, DM-10, DM-11), the decisions D1 and D2, and a Test plan of plain bullets naming the spec files; no `Closes` line, no checkboxes, no em-dash characters. Then `gh pr ready 813`.

## Steps

1. `git pull` on `feat/server-dashboard`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust (if changed): fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the DM-11.5 Playwright tests pass in CI, every check on the head commit passes and the pull request is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
