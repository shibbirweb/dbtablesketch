# Part 3: Prefetch on-demand code

## Goal

After the app starts, it loads every route's code and keeps what the core worker needs, so that with the network blocked once the first page has loaded, the diagram list and the editor still open and the core still starts (PG-10.2, first half; D5). The full feature tour and the same-origin check come in part 4.

## Read first

- `README.md` (rules, D5) and Handoff from part 2.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 69 (PG-10.2) and `docs/plans/11-ui-architecture.md` around line 683.
- The files the Code section names.

## Known facts

- Checked 2026-12-06 on `7867c66`: the routes are `/` (`apps/web/src/routes/+page.svelte`) and `/d/[id]` (`routes/d/[id]/+page.svelte`), with `+layout.svelte` and `+layout.ts`; SvelteKit loads a route's code on its first navigation, so a list opened offline cannot reach the editor until its code is loaded (`preloadCode` from `$app/navigation` loads it ahead).
- The only dynamic import is the design preview's editor (`features/diagrams/sample-diagrams.ts:68`, only when `__HAS_DESIGN_PREVIEW__`).
- Each core session starts a module worker from `new URL("./core-worker.ts", import.meta.url)` (`apps/web/src/lib/core/start-core-worker.ts:13`); a new worker fetches its script each time, so one started offline fails unless its script is kept (for example fetched once into a `Blob` URL, or a spare worker started ahead).
- The app has no web fonts (no `@font-face` in `apps/web/src` or `packages/ui/src`).
- The e2e build is `bun run build && bun run preview` under `PUBLIC_BASE_PATH` (`apps/web/playwright.config.ts:45` to `:50`).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/static-mode-on-pages`.
2. Follow the Code section, with unit tests where the logic allows.
3. The e2e spec the Code section names (offline after load: the list, a new diagram, the editor); `bun run check`.
4. Commit (`feat:[#249] prefetch the app's code after start so it works offline`) with Status and Handoff, push, wait for CI and fix what this part broke.

## Done when

- The part's PG-10.2 e2e tests pass in CI; every other check passes, the performance job too.

## Review before ending

- The prefetch starts only after the first page is interactive, so the start page's load time does not grow.
- Tick this part in README Status and rewrite README Handoff.
