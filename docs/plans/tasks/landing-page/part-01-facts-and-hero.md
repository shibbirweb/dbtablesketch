# Part 1: Facts and hero

## Goal

One facts module in the website holds every list and count the landing page shows (databases, import formats, export formats), a unit test checks it against the app's own registries, `findings.md` records what works today with its source, and the hero says only what works: Open the app only (D7 replaced the Self-host button and the GitHub Pages guide). The roadmap table with its "planned" tags and the canvas and DBML section that claims a code mode are gone from the page.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `docs/plans/07-site.md`, Landing page and Landing page for the first beta.
- `docs/plans/acceptance/08-distribution-website.md`, WS-02.
- `website/app/(home)/page.tsx`, `website/components/landing/hero-section.tsx`, `roadmap-grid-section.tsx`, `two-ways-section.tsx` (today's page).
- `website/lib/layout.shared.tsx` (`appUrl`), `website/lib/community-links.ts`.
- `website/tests/e2e/site.spec.ts` lines 1 to 45 (imports, `basePath`, how a test opens the landing page).
- The app's registries, for the facts: `packages/core-protocol/src/model.ts` line 10 (`Dialect`), `apps/web/src/lib/core/ts-core/import/index.ts` (`importers`), `apps/web/src/lib/features/import-export/export-formats.ts` (the export registry, which also lists formats the real editor cannot write yet) and `apps/web/src/lib/features/import-export/editor-export-source.ts` lines 40 to 75 (`sqlFormatDialects`, `coreFormatFor`: what the real editor writes today), `apps/web/src/lib/i18n/en.ts` (the format labels, search for `exportFormats`).

## Known facts

- (2026-12-12, adviser) A `bun test` in `website/lib/` can import app modules by relative path (`../../../apps/web/src/lib/core/ts-core/import/index.ts` from `website/lib/landing/`): a probe printed `importers` as `["dbtablesketch", "sql"]` and `exportFormats.length` as 16. Modules that import `.svelte` files or `@dbtablesketch/ui` may not load under Bun; import only plain TypeScript registries.
- (2026-12-12, adviser) The real editor writes SQL only for diagrams in MySQL, MariaDB or PostgreSQL (`sqlFormatDialects`), plus JSON, DBML, WebP, PNG, JPG and SVG. Laravel, Adonis, Markdown for AI and the PDF data dictionary are in the registry but not written by the real editor. Import reads SQL (five dialects, DB-04 to DB-08, and the hosted dumps of DB-03) and our JSON. Check each of these in the code and record the file and line in `findings.md`.
- (2026-12-12, adviser, replaced by D7: the landing page has no Self-host button and does not mention the GitHub Pages copy) Self-host for 0.1.0 is the guide `docs/wiki/self-hosting/static-mode-on-github-pages.md`, served at `/docs/self-hosting/static-mode-on-github-pages` (D2).

## Code

Files: new `website/lib/landing/product-facts.ts`, new `website/lib/landing/product-facts.test.ts`, `website/components/landing/hero-section.tsx`, `website/app/(home)/page.tsx`, delete `website/components/landing/roadmap-grid-section.tsx` and `two-ways-section.tsx` (part 2 builds the new two ways section; keep `schema-table-card.tsx`, `section-heading.tsx`, `er-diagram-illustration.tsx`), new `website/tests/e2e/landing-page.spec.ts`, `findings.md`.

1. `product-facts.ts`, plain data with no React:
   ```ts
   export type ProductDatabase = { id: string; name: string };            // id as the core's Dialect
   export type ProductFormat = { id: string; name: string; detail: string }; // detail: one short line for How it works
   export const supportedDatabases: readonly ProductDatabase[] = [ /* MySQL, MariaDB, PostgreSQL, SQL Server, SQLite */ ];
   export const hostedDatabases: readonly string[] = [ /* the hosted dumps DB-03 imports, if the code names them */ ];
   export const importFormats: readonly ProductFormat[] = [ /* SQL (paste or drop a dump), JSON (a .dbts.json diagram) */ ];
   export const exportFormats: readonly ProductFormat[] = [ /* SQL (MySQL, MariaDB, PostgreSQL), JSON, DBML, WebP, PNG, JPG, SVG */ ];
   export const productCounts = { databases: supportedDatabases.length, importFormats: importFormats.length, exportFormats: exportFormats.length };
   ```
   A format is one file format: SQL counts once whatever its dialects. Names are the user-facing names; the `id`s match the app's ids so the test can compare them.
2. `product-facts.test.ts` (`import { expect, test } from "bun:test"`), titles `WS-02.3 ...`:
   - the databases equal the `Dialect` values (import a runtime list if the protocol has one; otherwise a `satisfies Record<Dialect, true>` object in the test makes the type checker fail on a missing or extra dialect, and `bun run check` covers it);
   - `importFormats` ids equal `importers.map((importer) => importer.format)` (`dbtablesketch` is the JSON format);
   - `exportFormats` equal what the real editor writes: the registry's `sql` category counted once and only while `sqlFormatDialects` (or its replacement) has a dialect, and the other registry ids the real editor writes (`json`, `dbml` from `coreFormatFor`; `webp`, `png`, `jpg`, `svg` from the image path). If that list is not exported as plain data, the smallest app change is allowed: export the existing constant (for example `export const sqlFormatDialects`, or a new `editorWrittenFormatIds` next to `coreFormatFor` used by it), with a Decision; never change what the app does.
3. Hero (`hero-section.tsx`): keep the layout, the `ErDiagramIllustration` and the "in early development" link. Heading stays "Design your database visually" without the "or in code" claim (for example "Design your database on a canvas"); the paragraph says what works: draw tables and relationships, import a SQL dump from the five databases, export SQL, DBML, JSON or an image, saved in the browser or files on this device, runs in the browser. Buttons: Open the app (`appUrl`, as now) and Self-host (`Link` to `/docs/self-hosting/static-mode-on-github-pages`, `ServerIcon`). The small line under the buttons: "runs in your browser · your own copy on GitHub Pages · AGPL-3.0". Database names in the paragraph come from `supportedDatabases`.
4. `page.tsx`: `HeroSection` then `OpenSourceSection` (later parts insert theirs between, in the `07-site.md` order); update the comment.
5. `landing-page.spec.ts`: `test("WS-02.1 the hero opens the app and the GitHub Pages guide", ...)`: open `${basePath}/`, the `h1` is visible, the Open the app link's `href` ends with `/app/`, clicking Self-host lands on the guide (its `h1`), and the page text has no "planned" and no "coming soon" (case-insensitive). Copy the imports and `basePath` use from `site.spec.ts`.
6. `findings.md`, What works today: one row per database, import format and export format, with the app file and line that proves it.

Local checks: `cd website && bun test ./lib && bun run typecheck`, then `bun run check` at the root and `bun scripts/ci/no-em-dash.ts`. Never Playwright on the laptop.

## Steps

1. `git pull` on `feat/landing-page`.
2. Follow the Code section (clean stop points: after the facts and their test; after the hero).
3. Commit (`feat:[#280] ...`, `test:[#280] ...`), push, wait for CI on the head commit and fix what this part broke (the `website` job runs axe, links and Lighthouse on the page).
4. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- `bun test ./lib` in `website/` passes with the `WS-02.3` facts tests, the hero has Open the app only (D7), the page has no roadmap table, and every check on the head commit passes.

## Review before ending

- No word on the page describes code mode, Docker, binaries, teams, AI or migrations; `git diff origin/develop -- docs/wiki` is empty.

- Tick this part in README Status and rewrite README Handoff.
