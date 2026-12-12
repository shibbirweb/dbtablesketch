# landing-page findings

## What works today

Written by part 1, from the real editor's code (not the design preview). The page reads every value below from `website/lib/landing/product-facts.ts`, and `website/lib/landing/product-facts.test.ts` (WS-02.3) checks it against the app's lists named here.

| Fact | Value on the page | Source in the app (file, line) | Section |
|---|---|---|---|
| F1 Database | MySQL: drawn for, imported, exported | `apps/web/src/lib/features/diagrams/create-new-diagram.ts:17` (`newDiagramDialects`), `apps/web/src/lib/features/shell/switchable-dialects.ts:2` (`switchableDialects`), F6, F11; name from `apps/web/src/lib/i18n/en.ts:35` (`dialectNames`) | Hero, Works with, Numbers |
| F2 Database | MariaDB: imported, and its SQL written from a MySQL diagram (no MariaDB new diagram) | F6, F11 | Works with, Numbers |
| F3 Database | PostgreSQL: drawn for, imported, exported | as F1 | Hero, Works with, Numbers |
| F4 Not supported today | SQL Server (not shown) | a core dialect (`packages/core-protocol/src/model.ts:10`, `apps/web/src/lib/core/ts-core/field-checks.ts:12`), but New diagram (`create-new-diagram.ts:17`) and the status bar (`switchable-dialects.ts:2`) offer only MySQL and PostgreSQL, and SQL import and export refuse it (F7, F18) | (none) |
| F5 Not supported today | SQLite (not shown) | as F4 | (none) |
| F6 SQL import reads | MySQL, MariaDB, PostgreSQL | `apps/web/src/lib/core/ts-core/import/sql/sql-importer.ts:17` (`flavorOfDialect`, exported by this part), and line 76 refuses any other chosen dialect | Hero, How it works, Two ways |
| F7 SQL import does not read | SQL Server, SQLite (not shown as importable) | `sql-importer.ts:76`: "SQL import reads MySQL, MariaDB and PostgreSQL for now" | (none) |
| F8 Hosted dumps that import | Supabase, Neon, Amazon RDS for PostgreSQL, PlanetScale, Amazon RDS for MySQL | `apps/web/src/lib/core/ts-core/import/hosted-dumps.test.ts:1` (DB-03.1 fixtures) | How it works, Works with |
| F9 Import format | SQL (paste or drop a dump) | `apps/web/src/lib/core/ts-core/import/index.ts:9` (`importers`: `sqlImporter`, format `sql`) | How it works, Two ways, Numbers |
| F10 Import format | JSON (a DBTableSketch diagram file) | `index.ts:9` (`jsonImporter`), `apps/web/src/lib/core/ts-core/import/json-importer.ts:11` (format `dbtablesketch`) | How it works, Numbers |
| F11 Export format | SQL, written as MySQL, MariaDB or PostgreSQL | `apps/web/src/lib/features/import-export/editor-written-formats.ts:7` (`sqlFormatDialects`, moved here by this part), read by `coreFormatFor` in `editor-export-source.ts:54`; the core's `apps/web/src/lib/core/ts-core/export/sql/sql-exporter.ts:18` writes only MySQL (with MariaDB) and PostgreSQL | Hero, How it works, Numbers |
| F12 Export format | JSON | `editor-written-formats.ts:14` (`coreTextFormats`), registry `export-formats.ts:103` | Hero, How it works, Numbers |
| F13 Export format | DBML | `editor-written-formats.ts:14`, registry `export-formats.ts:96` | Hero, How it works, Numbers |
| F14 Export format | WebP | `editor-export-source.ts:61` (`isImageFormat`: the registry's image category), `:44` (`rasterMediaTypes`), registry `export-formats.ts:68` | Hero, How it works, Numbers |
| F15 Export format | PNG | as F14, registry `export-formats.ts:75` | Hero, How it works, Numbers |
| F16 Export format | JPG | as F14, registry `export-formats.ts:82` | Hero, How it works, Numbers |
| F17 Export format | SVG | `editor-export-source.ts:61`, drawn by `diagramSvg` (`:141`), registry `export-formats.ts:89` | Hero, How it works, Numbers |
| F18 Not written by the real editor | SQL Server and SQLite SQL, Laravel migrations, Laravel Blueprint, AdonisJS migrations, Markdown for AI, Data dictionary (PDF) (not shown) | registry `export-formats.ts:52, 60, 110, 117, 125, 132, 139`; `coreFormatFor` returns null for them (`editor-export-source.ts:54`) | (none) |
| F19 Saving | in this browser, or in a linked file on this device | `apps/web/src/lib/i18n/en.ts:254` ("Autosave diagrams in the browser or a linked file"), `:114` | Hero |
| F20 Counts | 3 databases, 2 import formats, 7 export formats | `productCounts` in `website/lib/landing/product-facts.ts`, the lengths of F1 to F3, F9 and F10, F11 to F17 | Numbers |

## Sections built

Each part adds a row.

| Part | Section | Component | Tests |
|---|---|---|---|
| 1 | Facts | `website/lib/landing/product-facts.ts` | `website/lib/landing/product-facts.test.ts`, 8 `WS-02.3` tests |
| 1 | Hero (Open the app only, D7) | `website/components/landing/hero-section.tsx` | `website/tests/e2e/landing-page.spec.ts`, `WS-02.1 the hero opens the app` (no "Self-host" and no "GitHub Pages" on the page); `site.spec.ts` WS-01.1 updated to the new heading |
| 2 | How it works (`#how-it-works`): `import_formats` and `export_formats` tables from `importFormats` and `exportFormats` (`data-format-list`, one `li` per fact with `data-import-format` or `data-export-format`), the editor card between them, dashed lines that move by transform only and stand still under reduced motion (`format-flow-line` in `global.css`) | `website/components/landing/how-it-works-section.tsx` | `landing-page.spec.ts`, `WS-02.1 how it works lists every import and export format` |
| 2 | Two ways to design (`#two-ways`): a canvas figure (`users` and `orders` table cards) or a `dump.sql` figure (`CREATE TABLE ... REFERENCES`, captioned with `sqlImportDatabases`); no code mode | `website/components/landing/two-ways-section.tsx` | `landing-page.spec.ts`, `WS-02.1 two ways to design shows the canvas and a SQL dump` |
| 2 | Works with (`#works-with`): text badges for `supportedDatabases` (`data-database-list`, one `li` per database with `data-database`), the hosted dumps (`hostedDatabases`) and the file format names (import and export names, each once); static, no marquee, no logos | `website/components/landing/works-with-section.tsx` | `landing-page.spec.ts`, `WS-02.1 works with lists the databases as text badges` (no `img`, no `svg` without `aria-hidden`, no SQL Server or SQLite) |
| 3 | Quick start (`#quick-start`): one window panel with a single `browser` label (`data-quick-start-tab`, a plain element, no tab list, D7), three numbered terminal lines (`$ open` with the Open the app link to `appUrl`, `$ import dump.sql` naming `sqlImportDatabases`, `$ export` naming `exportFormats`), a caret that blinks by opacity and stays lit under reduced motion (`terminal-caret` in `global.css`) | `website/components/landing/quick-start-section.tsx` | `landing-page.spec.ts`, `WS-02.1 the quick start opens the app in the browser` (one `browser` label, no tab list, no "Docker", link ends with `/app/`) |
| 3 | Features (`#features`): six cards in `<ul data-feature-list>` (`data-feature`: `canvas-editor`, `import-and-export`, `saving`, `schema-checks`, `large-diagrams`, `keyboard-and-themes`), the first two wide from tablet width, each with an `aria-hidden` scene (table cards, format chips from the facts, a saved `diagram.dbts.json` row, an issue with "Add an index", 48 small tables with "2,000 tables" (PF-01.5), `Mod` `/` key caps with a light and dark swatch) | `website/components/landing/features-section.tsx` | `landing-page.spec.ts`, `WS-02.1 the features section shows six cards of working features` (ids in order, a visible `h3` each, none of the later-phase words) |
| 4 | Numbers (`#numbers`, between Features and Open source): a `result · 3 rows` card of three links (`data-number`: `databases` to `#works-with`, `import-formats` and `export-formats` to `#how-it-works`, D3), each a large plain-text figure from `productCounts` (`data-number-figure`), a label and "see the list"; the figure rises by transform as it scrolls into view where `animation-timeline: view()` is supported, never under reduced motion (`number-figure` in `global.css`) | `website/components/landing/numbers-section.tsx` | `landing-page.spec.ts`, `WS-02.3 each number matches the list it links to` (figure equals `productCounts` and the count of `[data-database]`, `[data-import-format]` or `[data-export-format]` in the linked section; the click scrolls that section's heading into view) |
| 4 | Open source (`#open-source`): `runs_on` is `your browser` (no server until the Docker image, D7); the other fields and the footer checked, nothing later than today. The hero has `id="hero"` for the order test | `website/components/landing/open-source-section.tsx`, `hero-section.tsx` | `WS-02.1 the landing page shows its sections in the order of 07-site.md` (section ids in order, then the footer); `WS-02.2 every animation stops under reduced motion` (no animation under `reduce`, at least one running without it); `WS-02.2 the landing page loads nothing from other sites and sets no cookies` (every request, `script[src]`, `link[href]` and `img[src]` on the site's origin, no cookies) |

## Lighthouse

The scores the `website` job printed for the landing page, per part.

| Part | Commit | Performance | Accessibility | Best practices | SEO | Costliest |
|---|---|---|---|---|---|---|
| before the plan | `c3b4d79` | 95 | 100 | 100 | 100 | |
| 2 | `548a2c5` | 91 | 100 | 100 | 100 | |
| 3 | `c867e13` | 89 (fails WS-10.3) | 100 | 100 | 100 | LCP, FCP, Speed Index |
| 3 | `2e02994` (features markup trimmed, `index.html` 319 KB to 308.5 KB) | 89 (fails WS-10.3) | 100 | 100 | 100 | LCP, FCP, Speed Index |
| 3 | `c18afa0` (D9: the preview server sends gzip, `index.html` 41 KB on the wire) | 100 | 100 | 100 | 100 | |
| 4 | `c97576a` (Numbers in) | 100 | 100 | 100 | 100 | |

## Questions

- Q1 (part 1, done 2026-12-12): `07-site.md`, Landing page for the first beta, said How it works takes in SQL from all five databases; the code reads SQL from MySQL, MariaDB and PostgreSQL only (F6, F7). The facts follow the code (D5), and part 1 reworded the How it works bullet in `07-site.md` on the adviser's request.
- Q2 (part 1): a diagram in the MariaDB dialect cannot export SQL in the real editor: `sqlFormatDialects` (`editor-written-formats.ts:7`) lists only `mysql` and `postgresql` diagrams, though the core's MySQL writer takes MariaDB (`mysql-dialect.ts:30`). The page does not depend on it (MariaDB SQL is written from a MySQL diagram); an app bug for a fix task, not this plan.
- Q3 (part 3, closed 2026-12-12 by D9: option (a), gzip in the preview server; the adviser checked that the live site answers with `Content-Encoding: gzip`): WS-10.3's Lighthouse performance is 89 with the quick start and features in (budget 90; 91 after part 2, 95 before the plan), costliest LCP, FCP and Speed Index. `website/scripts/serve-pages-site.ts` sends `index.html` uncompressed (308.5 KB in a local build, about two thirds of it the inline RSC payload that repeats every section; the footer wordmark SVG alone is 30 KB of HTML), so the simulated slow network pays for every byte, while GitHub Pages sends HTML gzipped (verify) (the same file is 41 KB gzipped). Trimming the features section by 11 KB did not move the score. Options: (a, recommended) the preview server answers with gzip when the request accepts it, as GitHub Pages does, so WS-10.3 measures what visitors get; it also leaves room for part 4's Numbers; (b) move the footer wordmark SVG out of the HTML (a file under `public/` drawn by CSS or `img`); (c) cut the new sections' scenes down further, which costs the page its look and may still not reach 90.
