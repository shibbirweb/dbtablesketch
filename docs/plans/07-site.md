# 07 - Website: landing page and docs

Status: draft (2026-11-29)

Follows the website setup of our SendMock project, with the same stack (React,
Next.js and Fumadocs; changed from Svelte on 2026-11-30, decision D16)
(`https://github.com/shibbirweb/sendmock`, its
`docs/plan/16-website-and-releases.md` Part 1, `website/`,
`scripts/build-pages-site.ts`, `scripts/build-docs-versions.ts` and
`.github/workflows/website.yml`). Where this doc says "as in SendMock", copy
that project's approach and check it again when building.

## Stack

The same stack as SendMock (D16, changed 2026-11-30 from a SvelteKit
version): React and Next.js with Fumadocs, so the landing page and docs look
and work like SendMock's. The app stays Svelte.

| Concern | Choice | SendMock equivalent | Notes |
| --- | --- | --- | --- |
| Location | `website/` in the repo, own `package.json`, Bun | same | |
| Framework | Next.js static export (`output: "export"`, `trailingSlash: true`, base path from `NEXT_PUBLIC_BASE_PATH`), run on Bun | same | |
| Docs engine | Fumadocs (core, MDX, UI): sidebar from a `meta.json` per folder, table of contents from headings, previous / next links | same | |
| Search | Fumadocs static search (index built at export, searched in the browser, per version) | same | |
| Code highlighting | Shiki | Fumadocs (Shiki) | same themes as the app's code mode |
| Styling | Tailwind CSS v4 on Fumadocs' layout with our own blueprint theme (`website/app/global.css`, D16) | Fumadocs neutral theme | the app moves to the same palette with its theme work (TH-01) |
| Shared components | none: `packages/ui` is the Svelte app's | none | a live mini diagram on the landing page would embed an `/app/` page |
| Animated components | our own: the hero's schema diagram with moving relationship lines | Magic UI | landing page only, never in the docs reading area; respects `prefers-reduced-motion` |
| Icons | Lucide (`lucide-react`) | same | |
| Hosting | GitHub Pages via Actions (`upload-pages-artifact`, `deploy-pages`) | same | https://shibbirweb.github.io/dbtablesketch/, dbtablesketch.com later |
| Diagrams in docs | Mermaid | same | |
| Tests | Playwright (pages, links, versioned builds), axe accessibility checks, Lighthouse budgets in a Playwright test (WS-10.3) | same | |

## Site map

| Path | Content | When |
| --- | --- | --- |
| `/` | Landing page | first public release |
| `/docs/` | User docs | since the first public release; they describe what works today (owner, 2026-12-25) |
| `/app/` | The real app in static mode (works fully in the browser) | first public release |
| `/changelog/` | Rendered `CHANGELOG.md` | first public release |
| `/download/` | Self-host install: Docker, binaries per OS, detected OS first | Phase 1b |
| `/api/` | REST API reference generated from the OpenAPI spec | Phase 4 |
| `/mcp/` | MCP tools reference | Phase 4 |
| `/templates/` | Template gallery, each opens in `/app/` | Phase 5 |
| `/next/...` | Same site built from `develop` (beta docs), with a "Beta" banner | with versioning |
| `/vX.Y/...` | Older stable minor versions | with versioning |
| `/llms.txt`, `/llms-full.txt` | Docs for AI agents | first public release |
| `/sitemap.xml` | Sitemap | first public release |

The `/app/` build is the same static mode app users get anywhere, built with
the base path of its site version (`<base>/app/`). Its Help links point to
the docs of the same version.

Download page (`/download/`, WS-07, decided 2026-12-12 in the Phase 1b
criteria): the site build reads the shown release's `release-manifest.json`
and asset list (DR-05.6), so the page names only files the release has; no
page exists, and nothing links to it, until a release has a manifest. While
no stable release exists the page shows the newest pre-release, labeled
Beta, with the `beta` image tag; once a stable exists it shows the stable
with `latest`, and the beta gets `/next/download/` with versioned docs
(WS-04). Docker comes first, then the binaries grouped by OS with the
visitor's OS first, each with its SHA-256, then the Install with AI prompt.

## Landing page

| Section | Animated component (planned, Magic UI style) | Idea |
| --- | --- | --- |
| Hero | animated gradient text, shimmer button, dot pattern or grid background | "Design your database visually or in code" with Open the app and Self-host buttons |
| How it works | Animated Beam | SQL / DBML / Rails / JSON flow into DBTableSketch, out come SQL, Laravel and Adonis migrations, images and Markdown for AI |
| Two ways to design | Safari mockup with screenshots | canvas editing and DBML code mode side by side, synced |
| Quick start | Terminal (typing animation) | tabs: Browser (open `/app/`), Docker (`docker run ... ghcr.io/shibbirweb/dbtablesketch`), binaries per OS, and an AI tab (see Install with AI) |
| Works with | Marquee | text badges, no logos: MySQL, MariaDB, PostgreSQL, SQL Server, SQLite, DBML, Laravel, Rails, AdonisJS |
| Features | Bento Grid | six cards with a small product scene each: Canvas editor, Code mode, Import and export, Teams and real-time, AI and MCP, Fast and self-hosted (Rust + WASM, memory panel) |
| Numbers | Number Ticker | databases supported, import formats, export formats, keyboard shortcuts; each links to the page that lists them, kept in sync by a test |
| Open source | plain section | AGPL-3.0, everything free, GitHub star badge |
| Promotional video | Safari mockup as poster | later, when a video exists |
| Footer | plain links | logo and tagline, GitHub, Product, Docs, Community columns |

Landing page for the first beta (`0.1.0-beta.1`, owner 2026-12-12: build
WS-02 now, saying only what works today). Each section above is kept, with
what the static mode editor does today:

- Hero: Open the app only. No Self-host button until the Docker image
  ships in Phase 1b, and the landing page does not mention the GitHub
  Pages copy (owner, 2026-12-12: Self-host means the Docker image with
  every feature, on the user's own machine or server). The page still says
  the project is in development.
- How it works: SQL from MySQL, MariaDB and PostgreSQL (and their hosted
  dumps) and our JSON in; SQL, JSON, DBML and images out, as far as the
  real editor writes them today. A new diagram is MySQL or PostgreSQL; SQL
  Server and SQLite are not supported yet, so the page does not name them.
- Two ways to design: draw on the canvas, or import a schema (paste or drop
  a SQL dump). Code mode replaces the second when it ships.
- Quick start: one Browser tab (open the app, draw or import a SQL dump,
  export). The Docker tab and the Install with AI prompt for the Docker
  image come with Phase 1b (owner, 2026-12-12).
- Works with: only the databases and formats above.
- Features: six cards of working features (canvas editor, import and
  export, saving on this device, schema checks, large diagrams, keyboard
  and themes); Teams and AI and MCP come back when they ship.
- Numbers: databases, import formats and export formats, each linking to
  the section that lists them; keyboard shortcuts joins with its generated
  docs page (1.0.0, WS-03.4).
- Animations are CSS only (no new packages), off under reduced motion; the
  page loads nothing from other sites.

The look is our own (D16, 2026-11-30), not SendMock's: database tables on a
canvas grid. The component column above was written for the SendMock look
and is revisited when WS-02 builds these sections; each section should show
the product's own objects (tables, columns, relationships, DBML, data grids)
rather than generic animated widgets. A comparison with other tools, if added, uses accurate sourced facts
and no logos or branding.

## Docs content

- Source of truth: user docs live as plain Markdown in `docs/wiki/` (reads
  well on GitHub too) and are copied into `website/content/docs/` by a
  sync script before `dev` and `build` (the copy is generated, not
  committed), as in SendMock
- Planning docs (`docs/plans/`) are not published on the website
- Generated pages, checked in CI so docs never drift from code: keyboard
  shortcuts, data types per database, supported DBML syntax, validation
  rules, configuration (environment variables), REST API and MCP reference
- Screenshots and short clips are generated from the real app with
  Playwright, so they stay current

Docs sections

1. Getting started: what DBTableSketch is, static mode vs server mode, first
   diagram in the browser, self-host in 5 minutes
2. Using the editor: canvas, code mode (DBML), import (with dump commands
   per database), export, saving (browser, file, autosave, version history),
   large diagrams and the memory panel, keyboard shortcuts
3. Working with a team (server mode): accounts, teams, roles, groups,
   guests, sharing and embeds, real-time, discussions, proposals, AI setup
4. Self-hosting: Docker, binaries, configuration, SQLite or PostgreSQL,
   SMTP, SSO, reverse proxy and HTTPS, backups and upgrades, deploying your
   own static mode on GitHub Pages
5. Reference: diagram file format, data types, REST API, MCP tools,
   validation rules
6. Contributing: dev setup (Rust, Bun, WASM toolchain), architecture, coding
   standards, tests, license
7. Changelog

Folder and sidebar layout (WS-03.2, 2026-11-30). Each section is a folder
in `docs/wiki/` with its own `meta.json` (`title` and `pages` in sidebar
order); the root `meta.json` lists the Getting started pages, then the
section folders, then a `[Changelog](/changelog)` link. A folder is added
with its first page, so the sidebar never shows an empty section. Every page
must be listed in a `meta.json`: a unit test fails for a page the sidebar
would miss, and Playwright checks the sidebar, table of contents and
previous / next links against these files.

| Section | Folder | Pages (file names) |
| --- | --- | --- |
| Getting started | `docs/wiki/` (root) | `index.md` (Introduction), `getting-started.md` |
| Using the editor | `editor/` | `canvas.md`, `tables.md`, `columns.md`, `indexes.md`, `relationships.md`, `selecting-and-editing.md`, `groups-and-notes.md`, `databases.md`, `issues.md`, `code-mode.md`, `docs-view.md`, `saving.md`, `versions.md`, `import.md`, `export.md`, `links-and-tools.md`, `large-diagrams.md`, `keyboard-shortcuts.md` |
| Sharing | `sharing/` | `public-link.md`, `embeds.md`, `snapshot-links.md` |
| Self-hosting | `self-hosting/` | `docker.md`, `binaries.md`, `configuration.md`, `https-and-proxy.md`, `database.md`, `backup-and-upgrade.md`, `accounts-and-settings.md` (owner, 2026-12-12: no GitHub Pages guide) |
| Working with a team | `teams/` | server mode pages, later phases |
| Reference | `reference/` | `dbml.md`, `file-format.md`; later `data-types.md`, the REST API and MCP references |
| Contributing | `contributing/` | `dev-setup.md`, `architecture.md`, later phases |

The pages were written by the plan `user-docs` (2026-12-25). A docs task
brings them up to date after a milestone and adds a new page to its folder's
`meta.json` (Rules, below). Unit tests in `website/lib/docs/` compare three
pages with the source: the keyboard shortcuts, the server's settings, and the
file format with its example.

## Install with AI

As in SendMock: the Download and Getting started pages carry one copyable
prompt that lets an AI coding agent self-host DBTableSketch for the user.
The agent checks the computer (OS, CPU, Docker), asks Docker or binary and
recommends one, uses only the official commands listed in the prompt, shows
each command and waits for approval, starts the server, checks it works and
reports the URL, and changes nothing else. `/llms.txt` lists every docs page
so an agent given only the site address can find its way.

The prompt comes with the Docker image in Phase 1b (WS-05.2). Its first
version published a copy of static mode on GitHub Pages; the owner removed
that guide and the prompt from the docs on 2026-12-12 (Self-host means the
Docker image with every feature, on the user's own machine or server).

## Versioned builds

As in SendMock:

| Path | Built from | Banner |
| --- | --- | --- |
| `/` | newest stable tag | none |
| `/next/` | `develop` | "Beta docs" with a link to stable |
| `/vX.Y/` | newest tag of each older minor | "Older release" with a link to latest |
| `/` before the first stable tag | `develop` | "Preview" |

- The version list comes from git tags through one unit-tested function
- Each tag builds in a temporary `git worktree` with today's `website/`
  code copied over it, so old versions get the current look and switcher
- Each version has its own search index and its own `/app/` build
- The site's root `404.html` is the only one Pages serves, so it redirects
  any path under a version's `/app/` to that app with the rest of the path
  in `?route=` (deep links into the app, `11-ui-architecture.md`)
- Version switcher at the top of the docs sidebar keeps the same page
- Every deploy rebuilds every version; Playwright tests the versioned output
  under the Pages base path before upload

## Deploys

- `website.yml` builds and deploys when `develop` changes the website,
  docs, app or changelog, when a release is published, when `release.yml`
  has uploaded a release's assets (so `/download/` shows them, WS-07.6),
  or by hand
- Pull requests build and test the site without deploying
- One-time setup: Settings > Pages > Source: GitHub Actions; allow
  `develop`, `main` and `v*` tags in the `github-pages` environment

## Rules

- User docs describe what works today (owner, 2026-12-25; before, they waited
  for 1.0.0). Feature pull requests leave `docs/wiki/` as it is, and a docs
  task brings it up to date after a milestone
- Animations only on the landing page, all respecting reduced motion
- No tracking and no cookies of our own; the live site's host adds
  Cloudflare Web Analytics, which the owner keeps on (2026-12-16), and the
  site claims nothing about analytics
- Dark and light mode, matching the app
- Accessible (axe checks in CI), Lighthouse budgets in CI
- Open Graph images generated for every page
