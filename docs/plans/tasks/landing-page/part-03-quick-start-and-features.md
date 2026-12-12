# Part 3: Quick start and features

## Goal

The Quick start section has one Browser tab (open the app, draw or import a SQL dump, export; the Docker tab and its Install with AI prompt come with the Docker image in Phase 1b, D7 and D8), and the Features section has six cards of working features, each tested in `landing-page.spec.ts`.

## Read first

- `README.md` (rules, decisions D2 to D8) and the Handoff.
- `docs/plans/07-site.md`, Landing page for the first beta (Quick start and Features bullets).
- `website/lib/landing/product-facts.ts`, `website/app/(home)/page.tsx`.
- `website/components/landing/two-ways-section.tsx` and `how-it-works-section.tsx` (part 2's look and structure to follow), `schema-table-card.tsx`, `section-heading.tsx`.
- `website/lib/layout.shared.tsx` (`appUrl`).
- `website/tests/e2e/landing-page.spec.ts`.
- For the feature facts, only these lines of `apps/web/src/lib/i18n/en.ts`: search `autosave`, `memoryPanel`, `issues`, `shortcuts` (names the app shows, so a card uses the app's own words).

## Known facts

- (2026-12-12, adviser, from PROGRESS.md and the merged criteria) What the real editor does today, one card each:
  1. Canvas editor: tables, columns, relationships drawn and edited on the canvas, groups and notes, undo for every change, arrange and auto layout (CV, TB, CO, RL, GR, SN, SE-04, SE-10).
  2. Import and export: SQL dumps and JSON in, SQL, JSON, DBML and images (WebP, PNG, JPG, SVG) out, from the facts (IM, EX).
  3. Saving on this device: diagrams autosave in the browser or in a linked file or folder on this device, nothing sent to a server (PG, the saving task #480).
  4. Schema checks: the Issues panel lists errors and warnings with their table, a badge on each table, and one-click fixes (EX-12).
  5. Large diagrams: 2,000 tables stay smooth, with a memory and performance panel (PF-01, PF-02).
  6. Keyboard and themes: light and dark, shortcuts that follow the keyboard layout, a shortcuts sheet, screen reader names and announcements (TH-01, TH-04, NV-09, NV-11).
- (2026-12-12, part 1) The page never says "Self-host", "GitHub Pages", "SQL Server", "SQLite", "code mode", "Docker", "teams", "real time", "AI" or "MCP" (D5, D7), and never counts something the app does not do. A number in a card (for example 2,000 tables) must be a tested fact: PF-01.5's 2,000 tables is.

## Code

Files: new `website/components/landing/quick-start-section.tsx`, new `website/components/landing/features-section.tsx`, `website/app/(home)/page.tsx`, `website/app/global.css` (only if a keyframe is needed), `website/tests/e2e/landing-page.spec.ts`, `findings.md`.

1. `quick-start-section.tsx` (`<section id="quick-start" aria-labelledby="quick-start-heading" className="scroll-mt-20 ...">`, `SectionHeading` with a line such as `-- no install, no account`, title for example "Start in your browser"):
   - One window-like panel whose header is a single label `browser` styled like a tab (a plain element, not an ARIA `tablist`, since there is one choice; Docker joins as a real tab with the image, D7).
   - Inside, three numbered steps as terminal-like lines (`$ open`, `$ draw` or `$ import dump.sql`, `$ export`), each with one sentence: open the app (a link to `appUrl`, named "Open the app"), draw tables or paste or drop a SQL dump from `namesInSentence(sqlImportDatabases)`, export as `namesInSentence(exportFormats, "and")` or keep it in the browser.
   - An optional typing caret (`motion-safe:` blink in `global.css`, `animation: none` under reduced motion, as part 2's `format-flow-line`).
2. `features-section.tsx` (`id="features"`, `SectionHeading`, title for example "What you can do today"): a bento grid of six cards from a typed array in the file:
   ```ts
   type FeatureCard = { id: string; title: string; description: string; Icon: LucideIcon; scene: () => ReactNode };
   ```
   - `<ul data-feature-list>`, one `<li data-feature={card.id}>` per card (ids `canvas-editor`, `import-and-export`, `saving`, `schema-checks`, `large-diagrams`, `keyboard-and-themes`), an `h3` title and one or two sentences from Known facts.
   - Each card has a small static scene drawn from the site's own pieces (`aria-hidden`): a mini `SchemaTableCard`; the format names as chips from the facts; a `diagram.dbts.json` file row with "saved" state; an issue row with a warning badge and a "Add an index" button shape; a dense grid of tiny table rectangles with "2,000 tables"; a key cap row (`Mod`, `K`) with a light and dark swatch. No screenshots, no images from other sites.
   - Two cards span two columns on wide screens (the canvas editor and import and export), the rest one; one column on phones.
3. `page.tsx`: Hero, How it works, Two ways, Quick start, Works with, Features, Open source (part 4 inserts Numbers before Open source). Update its comment.
4. `landing-page.spec.ts`:
   - `WS-02.1 the quick start opens the app in the browser`: the section has one `browser` label, no "Docker" text, and its Open the app link's `href` ends with `/app/`.
   - `WS-02.1 the features section shows six cards of working features`: the `data-feature` values equal the six ids in order, each card has a visible `h3`, and the section text has none of the words in Known facts' second bullet.
5. `findings.md`, Sections built: one row per section.

Local checks: `cd website && bun test ./lib && bun run typecheck`, then `bun run check` at the root and `bun scripts/ci/no-em-dash.ts`. Never Playwright on the laptop.

## Steps

1. `git pull` on `feat/landing-page`.
2. Follow the Code section (clean stop points: after each section).
3. Commit (`feat:[#280] ...`, `test:[#280] ...`), push, wait for CI on the head commit and fix what this part broke (the `website` job runs axe in light and dark, the links and the Lighthouse budget). RL-09.2 and PF-01.5 are known near-flakes on the app jobs: re-run them once (`gh run rerun <run> --failed`).
4. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- When the quick start tabs and the six feature cards have `WS-02.1` tests in `landing-page.spec.ts` and every check on the head commit passes.

## Review before ending

- `git diff origin/develop -- docs/wiki apps/web` shows nothing new from this part; every card says only what the real editor does today.

- Tick this part in README Status and rewrite README Handoff.
