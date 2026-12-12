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
- [x] Part 4 Numbers, motion and ready (2026-12-12)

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

- Done: part 4, the last part. `page.tsx` is Hero (`id="hero"`), How it works, Two ways, Quick start, Works with, Features, Numbers, Open source (`id="open-source"`, `scroll-mt-20`). Numbers (`numbers-section.tsx`, `id="numbers"`): a `result · 3 rows` card with three links, `data-number` `databases` to `#works-with`, `import-formats` and `export-formats` to `#how-it-works` (D3), each a plain-text figure from `productCounts` (`data-number-figure`), a label and "see the list"; the figure rises by transform only, driven by scrolling where `animation-timeline: view()` exists, never under reduced motion (`number-figure` in `global.css`). The open source record's `runs_on` is `your browser` (D7); the footer needed no change. Four new tests in `landing-page.spec.ts`: `WS-02.1` section order, `WS-02.2` reduced motion, `WS-02.2` no other site and no cookies, `WS-02.3` each number against its list. CHANGELOG Unreleased, Added has the landing page line. The pull request description is in `~/prefetch/dbtablesketch/landing-page/pr-body.md`.
- CI: on `b8a2507` the order test failed: the footer is not a `contentinfo` landmark (it sits inside the layout's `main`), so the test finds it as the `footer` element (`c97576a`). On `c97576a` the website job passed with Lighthouse 100 in all four categories; `performance` missed PF-01.5 (two 2,000-table budgets) and PF-03.1 (1 MB import at 1001 and 1125 ms against 1000) on a slow runner, no app code changed, and passed on one re-run (`gh run rerun 48930462286 --failed`). This Handoff's commit runs CI again; the pull request is marked ready once its 29 checks pass.
- Left: nothing in this plan. For the adviser: merge #636, fold the plan, tick WS-02.1 to WS-02.3 if the tests satisfy it (the acceptance criteria stay unticked by parts).
- Decisions: none new. Fixes to the Code section: the footer is found as `footer`, not by role; the section's SQL line is `SELECT list, count(*) FROM works_with GROUP BY list;` (a count over three tables in one FROM would be a cross join); the reduced motion test uses `page.emulateMedia` on its own page, then `no-preference` and a second `goto`, since `browser.newPage` would not take the project's `baseURL` and storage state.
- Files: `website/components/landing/numbers-section.tsx`, `website/app/(home)/page.tsx`, `hero-section.tsx`, `open-source-section.tsx`, `website/app/global.css`, `website/tests/e2e/landing-page.spec.ts`, `CHANGELOG.md`, `findings.md`.
- Open questions: findings Q2 (a MariaDB diagram cannot export SQL, an app bug for a fix task). Still for the adviser from part 3: WS-03.4 lists "deploying static mode" among the 1.0.0 docs; `07-site.md`'s Install with AI section and the acceptance README's PG-10 and WS-05 rows may need the D8 wording.
