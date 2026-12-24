# Part 2: The playground's pages

## Goal

A server has the playground's list and editor at `/draw` for everyone, and its admin can close it (PG-01.1, PG-01.4, PG-01.5).

## Read first

1. This plan's README and part 1's Handoff.
2. PG-01 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`), SV-05 and SV-04.14 in `07-platform.md`.
3. The files the Code section names.

## Known facts

- `page_redirect` in `crates/dbtablesketch-server/src/routes.rs` decides which pages open signed out; `is_tools_page` is the pattern. The app's page is the same for every path.
- Instance settings: `features/instance/` (`settings.rs`, `dto.rs`, `service.rs`), a table with two adapters (SQLite, PostgreSQL) and migrations for both; `/settings/instance` in the app.
- `createDiagramPlace(kind)` knows only `/` and `/d/<id>`; `browser-diagram-list.svelte` and `start-page-arrival.svelte.ts` are ready for a second place. The arrival must be made with the page's component, or it misses the navigation that opened it.
- The bundler drops an `import()` only where the build's constant is written in the same file (`__APP_MODE__ === "server" ? ...`, `load-dashboard-start-page.ts`): the `/draw` routes and what only they need must not reach the static build that way.
- `last-diagram.ts` keeps one last diagram for the whole browser, and recovery drafts and file links are kept by diagram id in one database for both places. `app-prefetch.ts` loads ahead only the server's versions in the server build; `/draw` works offline only with the browser's too.
- IndexedDB's `diagrams` store is empty on a server today, so the playground's diagrams need no store of their own.
- `GET /api/instance/public` keeps its answer (SV-05.7); the signed-out pages ask `GET /api/playground`.

## Code

Files: `crates/dbtablesketch-server/src/` (`features/playground/` new, `features/instance/`, `routes.rs`, both adapters, a migration for each database), `apps/web/src/routes/draw/`, `routes/draw/d/[id]/`, `routes/login/+page.svelte`, `routes/settings/instance/+page.svelte`, `lib/server-api/`, the design preview.

1. **The server**: `playground_open`, on by default, in the instance settings with their page's request; `GET /api/playground` without a session answers `{ open, table_cap }` and nothing else (`table_cap` null until part 5). While it is closed `/draw` and what is below it redirect as every other page; while it is open they are served to everyone after setup.
2. **The app's routes** under `/draw`: a layout that provides the browser's storage and place, with the list and the editor of part 1. They are in the server build only.
3. **Apart from the server's diagrams**: a signed-in user finds only this browser's diagrams on `/draw`. What the browser remembers under one name for both (the diagram open last, a recovery draft of the same id) gets a name of its own for the playground.
4. **The link** "Try without an account" on `/login`, while it is open.
5. **The setting** on `/settings/instance`, with a sentence on what it does.
6. **Tests**: Rust for the setting, the endpoint, the redirects open and closed, signed in and out, before setup, on both databases; `playground.spec.ts` in `tests/server/`: the list and the editor signed out and signed in, every request of a session recorded (PG-01.4), the link, the closed playground; axe.

## Steps

1. `git pull` on `feat/playground`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-01.1 and PG-01.4 have tests, and PG-01.5 but for `POST /api/snapshots`.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No request holds a playground diagram.
- Tick this part in README Status and rewrite README Handoff.
