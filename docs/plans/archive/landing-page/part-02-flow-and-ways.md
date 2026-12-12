# Part 2: How it works, two ways and works with

## Goal

The How it works section shows the import formats flowing into DBTableSketch and the export formats out, the Two ways to design section shows drawing on the canvas and importing a SQL dump, and Works with lists the databases and formats as text badges, all from `product-facts.ts`, each tested in `landing-page.spec.ts`.

## Read first

- `README.md` (rules, decisions D2 to D8) and the Handoff.
- `docs/plans/07-site.md`, Landing page and Landing page for the first beta (How it works, Two ways to design, Works with bullets).
- `website/lib/landing/product-facts.ts` (every name and list this part shows).
- `website/app/(home)/page.tsx`, `website/components/landing/hero-section.tsx`, `section-heading.tsx`, `schema-table-card.tsx`, `open-source-section.tsx` (the look to follow: sections drawn as database objects).
- `website/app/global.css` lines 1 to 120 (tokens, `blueprint-grid`).
- `website/tests/e2e/landing-page.spec.ts` (part 1's test, the pattern to copy).

## Known facts

- (2026-12-12, part 1) The page names only MySQL, MariaDB and PostgreSQL, never SQL Server or SQLite, and never says "Self-host" or "GitHub Pages" (D5, D7; part 1's e2e test checks the page text).
- (2026-12-12, adviser) Import places the imported tables on the canvas as one block next to the existing ones (IM-05.6), with foreign keys as relationships (IM-05.2), and the whole import is one undo step (IM-03.3): the Two ways section may say so.
- (2026-12-12, adviser) Part 4's numbers link to `#how-it-works` (import and export formats) and `#works-with` (databases), and its WS-02.3 test counts the items of those lists (D3), so the lists carry the data attributes below and hold one item per fact entry, with no copies.

## Code

Files: new `website/components/landing/how-it-works-section.tsx`, new `website/components/landing/two-ways-section.tsx`, new `website/components/landing/works-with-section.tsx`, `website/app/(home)/page.tsx`, `website/app/global.css` (only if a keyframe is needed), `website/tests/e2e/landing-page.spec.ts`, `findings.md`.

1. `how-it-works-section.tsx` (`<section id="how-it-works" aria-labelledby="how-it-works-heading">`, `SectionHeading` with a SQL line such as `INSERT INTO diagram SELECT * FROM your_dump;`, title for example "From a dump to a diagram and back"): three columns on wide screens, stacked on narrow ones.
   - Left, "in": `<ul data-format-list="import">` with one `<li data-import-format={format.id}>` per `importFormats` entry (name in mono, `detail` below).
   - Middle: a card for the editor (the `DbTableSketchLogo`, "DBTableSketch", a line such as "your diagram, in the browser").
   - Right, "out": `<ul data-format-list="export">` with one `<li data-export-format={format.id}>` per `exportFormats` entry.
   - Between the columns, decorative lines (`aria-hidden`, an inline SVG or bordered divs) with a dash pattern that moves only under `motion-safe:` (a `@keyframes` on `stroke-dashoffset` or `background-position` in `global.css`, used through a class that sets `animation: none` under `@media (prefers-reduced-motion: reduce)`).
2. `two-ways-section.tsx` (`id="two-ways"`, heading line `-- two ways to start, one diagram`, title for example "Draw it or import it"): two figures side by side, as the deleted section was laid out.
   - "canvas": the `blueprint-grid` background with two `SchemaTableCard`s (for example `users` and `orders` with an `orders.user_id` foreign key) and a plain line between them.
   - `dump.sql`: a short `CREATE TABLE ... REFERENCES ...` sample, coloured by hand as the deleted `DbmlSample` was (keywords `text-blueprint`, types muted), and a caption that the dump comes from `namesInSentence(sqlImportDatabases)`.
   - The description says what happens: draw tables on the canvas, or paste or drop a SQL dump and its tables and relationships land on the canvas, ready to edit, in one undoable step. No word about code mode or syncing.
3. `works-with-section.tsx` (`id="works-with"`, title for example "Works with"): text badges only, no images or logos.
   - `<ul data-database-list>` with one `<li data-database={database.id}>` per `supportedDatabases` entry.
   - A second, smaller row for the hosted dumps (`hostedDatabases`, captioned "schema dumps from hosted databases") and one for the file formats (`DBML`, `JSON`, `SVG` and the other names from `exportFormats` and `importFormats`, each name once).
   - Static and wrapped, no marquee (a marquee's copied list would be read twice by screen readers and break the counts).
4. `page.tsx`: `HeroSection`, `HowItWorksSection`, `TwoWaysSection`, `WorksWithSection`, `OpenSourceSection` (part 3 inserts Quick start after Two ways and Features after Works with; part 4 inserts Numbers before Open source). Update its comment.
5. `landing-page.spec.ts`, each test opens its own page and imports the facts (`../../lib/landing/product-facts`):
   - `WS-02.1 how it works lists every import and export format`: the `data-import-format` and `data-export-format` attribute values equal the fact ids in order, and each item shows the fact's name.
   - `WS-02.1 two ways to design shows the canvas and a SQL dump`: the section has the two figures, a table card and the `CREATE TABLE` sample.
   - `WS-02.1 works with lists the databases as text badges`: the `data-database` values equal `supportedDatabases` ids, the section has no `img` and no `svg` other than `aria-hidden` icons, and its text has no "SQL Server" and no "SQLite".
6. `findings.md`, Sections built: one row per section with its component and tests.

Local checks: `cd website && bun test ./lib && bun run typecheck`, then `bun run check` at the root and `bun scripts/ci/no-em-dash.ts`. Never Playwright on the laptop.

## Steps

1. `git pull` on `feat/landing-page`.
2. Follow the Code section (clean stop points: after each section).
3. Commit (`feat:[#280] ...`, `test:[#280] ...`), push, wait for CI on the head commit and fix what this part broke (the `website` job runs axe in light and dark, the links and the Lighthouse budget on this page). RL-09.2 and PF-01.5 are known near-flakes on the app jobs: re-run them once (`gh run rerun <run> --failed`).
4. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- When the three sections render from `product-facts.ts` with `WS-02.1` tests in `landing-page.spec.ts` and every check on the head commit passes.

## Review before ending

- `git diff origin/develop -- docs/wiki apps/web` shows nothing new from this part; the page text has no "Self-host", "GitHub Pages", "SQL Server", "SQLite", "code mode", "Docker" or "planned".

- Tick this part in README Status and rewrite README Handoff.
