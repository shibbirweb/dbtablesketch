# landing-page The landing page for the first beta (WS-02, #280)

Builds the website's landing page (`website/app/(home)/page.tsx`) with the sections `docs/plans/07-site.md` lists, for the first beta: every section says only what the static mode editor does today (`07-site.md`, Landing page for the first beta). The page today has a hero, a roadmap table with "planned" tags, a canvas and DBML section that claims a code mode the app does not have yet, and an open source section; this plan replaces it. The counts and lists on the page come from one facts module in the website that a test checks against the app's own registries, so the page cannot drift from the app.

The work is split into 4 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue landing-page part N from docs/plans/tasks/landing-page/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/landing-page` (the only feature worktree) | 2026-12-12 |
| Branch | `feat/landing-page` from `origin/develop` at `e86407e`; every part pulls it first | 2026-12-12 |
| Commits | `<type>:[#280] summary` | 2026-12-12 |
| Pull request | #636 (draft; part 4 marks it ready) | 2026-12-12 |
| CI | every part | 2026-12-12 |
| Issues | #280 (the feature issue, WS-02); part sub-issues #632 to #635 (label `part`) under #280, in the Parts table | 2026-12-12 |
| Criteria | WS-02.1 to WS-02.3 in `docs/plans/acceptance/08-distribution-website.md` (reworded by this plan's first commit, D2); the sections in `docs/plans/07-site.md`, Landing page and Landing page for the first beta; the site rules at the end of `07-site.md` | 2026-12-12 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/landing-page`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke; read the commit's own checks (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs`, 29 runs) before writing that CI is green.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- Only what works today: every word, list and count on the page describes what the real static mode editor (`/app/`, not the design preview) does now. No "planned" or "coming soon" tags, no features from later phases (code mode, Docker, binaries, teams, AI and MCP, migrations). The page still says DBTableSketch is in development. Names and lists come from `website/lib/landing/product-facts.ts` (part 1), never typed again in a section.
- Never name other diagram products, never use their logos or copy; text badges only, no logos (`07-site.md`, Works with).
- The look stays the site's own (blueprint theme, `website/app/global.css`, the sections built like database objects: tables, columns, records, as `schema-table-card.tsx` and `open-source-section.tsx` do). Tailwind tokens already in `global.css` only; light and dark both.
- No new dependencies: animations are CSS (`@keyframes` in `global.css` or Tailwind `motion-safe:` classes) and stop under `prefers-reduced-motion: reduce`. No script, font, image or request from another site.
- Never touch `docs/wiki/` (user docs wait for 1.0.0). The app (`apps/web/`) changes only to export an existing list a website test needs (part 1), never what the app does.
- New end-to-end tests go in `website/tests/e2e/landing-page.spec.ts` (titles start with the criterion, `test("WS-02.1 ...")`); never run Playwright on the laptop (CI runs the website job). The WS-10 tests (axe on every page in light and dark, every internal link resolves, the Lighthouse budget of 90 in all four categories) must stay green.
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `findings.md` | part 1 writes, parts 2 to 4 add rows | What works today, with the file and line that shows it: `| Fact | Value on the page | Source in the app (file, line) | Section |`; then the sections each part built, their tests, the Lighthouse scores CI printed, and questions |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-facts-and-hero.md` | opus | #632 | `website/lib/landing/product-facts.ts` checked against the app's registries by a unit test (WS-02.3's source), `findings.md` with what works today, the hero with Open the app only (D7), the roadmap table removed, the first landing page e2e test |
| 2 | `part-02-flow-and-ways.md` | opus | #633 | How it works (formats in and out), Two ways to design (draw or import) and Works with, from the facts, tested |
| 3 | `part-03-quick-start-and-features.md` | opus | #634 | Quick start (one Browser tab, D7) and the six feature cards, tested |
| 4 | `part-04-numbers-and-ready.md` | opus | #635 | The numbers with their links, the open source section and footer checked, reduced motion and no tracking tested (WS-02.2), the counts tested (WS-02.3), the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order.

## Status

- [x] Plan drafted 2026-12-12.
- [x] Part 1 Facts and hero (2026-12-12)
- [x] Part 2 How it works, two ways and works with (2026-12-12)
- [x] Part 3 Quick start and features (2026-12-12)
- [ ] Part 4 Numbers, motion and ready

## Decisions

- D1 (2026-12-12): every part commits and pushes to `feat/landing-page`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes; all parts on Opus (page look and copy that must match the app's behavior are not mechanical). Reason: delivery mode with sync, the owner's standing merge-on-green permission and model rule (2026-12-05).
- D2 (2026-12-12, owner "start WS-02 landing page now", on the adviser's recommendation): build the page for the first beta as `07-site.md` describes it, saying only what works today. The adviser reworded WS-02.1 and WS-02.3 and added `07-site.md`, Landing page for the first beta, in this plan's first commit: Self-host opens the GitHub Pages guide and the quick start has Browser, GitHub Pages and AI tabs (both replaced by D7: Open the app only, no mention of the GitHub Pages copy, one Browser tab), two ways are drawing and importing, the numbers are databases, import formats and export formats. Reason: the "only what works today" rule; code mode, Docker and binaries are later phases.
- D3 (2026-12-12, adviser, the owner may change it): the numbers link to the landing page's own sections that list them (Works with, How it works), since `docs/wiki/` stays as it is until 1.0.0 and no docs page lists them yet; the keyboard shortcuts number joins with its generated docs page. Reason: a count must link to a list with the same count (WS-02.3).
- D4 (2026-12-12, adviser): the facts live in the website (`website/lib/landing/product-facts.ts`, plain data and the counts derived from it) and a `bun test` in the website imports the app's registries by relative path (`../../apps/web/src/lib/...`, checked to work on 2026-12-12) and fails when they differ. Reason: the website must not bundle app code (a separate build), and the test keeps both in step.
- D5 (2026-12-12, part 1, narrowed the same day): a new diagram can be MySQL or PostgreSQL only (`create-new-diagram.ts` `newDiagramDialects`, the status bar's `switchableDialects`), SQL import reads and SQL export writes MySQL, MariaDB and PostgreSQL (`sql-importer.ts` `flavorOfDialect`, `editor-written-formats.ts` `sqlFormatDialects`), and SQL Server and SQLite are core dialects no user can reach yet. The facts hold `designDatabases` (2), `sqlImportDatabases` (3), `sqlExportDatabases` (3) and `supportedDatabases` (3, every database drawn for, imported or exported), each tested against the app; the page never names SQL Server or SQLite. Reason: only what works today; the first version of part 1 counted all five core dialects, which the New diagram dialog does not offer.
- D6 (2026-12-12, part 1): the app exports its lists for the facts test as plain data: `flavorOfDialect` in `sql-importer.ts` is exported, and `sqlFormatDialects` plus a new `coreTextFormats` (`json`, `dbml`, which `coreFormatFor` used to test by id) moved to the new `apps/web/src/lib/features/import-export/editor-written-formats.ts`, imported by `editor-export-source.ts`. What the editor writes is unchanged (its vitest suites pass). Reason: importing `editor-export-source.ts` pulls its canvas and image modules into the website's `tsc`, which fails on their `.ts` import paths.
- D7 (2026-12-12, owner, two messages; the second replaces a smaller "Your own copy on GitHub Pages" link from the first): Self-host means the Docker image with every feature, for the user's own machine or server; it ships with Phase 1b, so until then the landing page has no Self-host button, never says "Self-host" and does not mention the GitHub Pages copy at all. The hero's only button is Open the app; the small line under it is "runs in your browser · AGPL-3.0"; the footer tagline is "Design your database on a canvas, right in your browser." The quick start is one Browser tab; its Docker tab and the Install with AI prompt for the Docker image come with Phase 1b. On the adviser's request part 1 also reworded WS-02.1 (kept unticked), the Hero, How it works and Quick start bullets of `07-site.md`, Landing page for the first beta, D2 and the Parts table (parts 1 and 3; part 3's Goal is the adviser's). Reason: the owner's meaning of Self-host.
- D8 (2026-12-12, owner, overriding the rule to leave `docs/wiki/` alone before 1.0.0 for this change): the docs no longer have the GitHub Pages guide. Part 1 deleted `docs/wiki/self-hosting/` (the guide and the folder's `meta.json`), its sidebar entry in `docs/wiki/meta.json`, its link in `docs/wiki/index.md`, the Install with AI section of `docs/wiki/getting-started.md` (its prompt walked an agent through the guide's commands), `website/lib/docs/install-with-ai.ts` and its test, the WS-05.2 e2e test in `site.spec.ts`, and the unreleased CHANGELOG line about both. WS-05.2 is unticked and reworded: the prompt comes with the Docker image in Phase 1b. `07-site.md`'s docs table no longer lists the guide. Reason: Self-host means the Docker image (D7), and the GitHub Pages copy is not documented.
- D9 (2026-12-12, adviser, answering findings Q3 with option (a)): the website's preview server (`website/scripts/serve-pages-site.ts`, which the Playwright and Lighthouse tests use) sends text files (html, js, css, json, txt, svg, xml) gzipped with `Content-Encoding: gzip` and `Vary: Accept-Encoding` when the request accepts gzip, tested in `serve-pages-site.test.ts`. The budget of 90 stays. Option (b), the footer wordmark out of the HTML, follows only if performance is still under 90. Reason: the live site answers with `Content-Encoding: gzip` (adviser, checked 2026-12-12), so WS-10.3 measures what visitors get; uncompressed, the landing page scored 89.

## Handoff

- Done: part 3. `page.tsx` is Hero, How it works, Two ways, Quick start, Works with, Features, Open source. Quick start (`quick-start-section.tsx`, `id="quick-start"`): one `browser` label (`data-quick-start-tab`, a plain element), an `<ol>` of three terminal lines (`$ open` with the Open the app link, `$ import dump.sql`, `$ export`), the `terminal-caret` blink in `global.css` (opacity, off under reduced motion). Features (`features-section.tsx`, `id="features"`): `<ul data-feature-list>` with six `data-feature` cards, the canvas editor and import and export cards `md:col-span-2` in a `md:grid-cols-2 lg:grid-cols-4` grid; the 2,000 tables scene is one element with the `many-tables-pattern` background in `global.css`. Two `WS-02.1` tests in `landing-page.spec.ts`. D9: the preview server (`website/scripts/serve-pages-site.ts`) sends text gzipped like the live site, with three tests in `serve-pages-site.test.ts`.
- CI: on `c867e13` and `2e02994` WS-10.3 failed at performance 89 (findings Q3, Lighthouse); on `c18afa0` (D9) Lighthouse printed 100 in all four categories, `performance` failed on the two PF-01.5 2,000-table budgets (the known near-flake, no app code changed) and passed on one re-run (`gh run rerun 48927269508 --failed`); then all 29 check runs passed. This Handoff's commit runs CI again.
- Left: part 4.
- Decisions: D9 (gzip in the preview server, the adviser's answer to Q3; option (b), the footer wordmark out of the HTML, was not needed). Two fixes to the Code section: the key caps show `Mod` `/` (the app's Keyboard shortcuts sheet, `en.ts` shortcutsSheet), not `Mod` `K`, which the app has no shortcut for; the canvas card says "Align and space tables" (SE-10.1) instead of "auto layout", which the app does not name.
- Files: `website/components/landing/quick-start-section.tsx`, `features-section.tsx`, `website/app/(home)/page.tsx`, `website/app/global.css`, `website/tests/e2e/landing-page.spec.ts`, `website/scripts/serve-pages-site.ts`, `serve-pages-site.test.ts`, `findings.md`.
- Open questions: findings Q2 (a MariaDB diagram cannot export SQL, an app bug for a fix task). For the adviser: WS-03.4 still lists "deploying static mode" among the 1.0.0 docs; `07-site.md`'s Install with AI section and the acceptance README's PG-10 and WS-05 rows may need the D8 wording. For part 4: the page never says "Self-host" or "GitHub Pages" (the e2e test checks both); the open source record still says `runs_on: your browser, or your own server`; Numbers goes before `OpenSourceSection` in `page.tsx` and links to `#works-with` and `#how-it-works` (every section has `scroll-mt-20`). The CHANGELOG line (part 4) can mention nothing about D9, which users do not see.
