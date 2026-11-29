# Website (WS-02 #280, WS-03 #281, WS-05 #283, WS-06 #284, WS-10 #288)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/website` |
| **Branch** | `feat/website` |
| **Owned folders** | `website/`, the `docs/wiki/` structure (`meta.json`, `index.md`, `getting-started.md`, folder and sidebar layout), `docs/plans/07-site.md` |
| **Pull request** | #344 (WS-03, merged), #348 (WS-05.1, WS-06.1, merged), #351 (WS-05.2) |
| **Status** | in review: #351, the last task of this worktree (owner, 2026-11-30: work returns to the main folder) |

## Criteria

| Criterion | Test | State |
| --- | --- | --- |
| WS-03.1 docs built from `docs/wiki/`, copy not committed | `website/scripts/sync-docs.test.ts` (2 tests) | ticked (#344) |
| WS-03.2 sidebar, table of contents, previous / next follow `meta.json` | `website/lib/docs/docs-page-order.test.ts`, Playwright `WS-03.2 ...` | ticked (#344) |
| WS-03.3 static search finds pages by text | Playwright `WS-03.3 ...` (from W9) | ticked (#344) |
| WS-02.1 to WS-02.3 landing page | none | WS-02 deferred by the owner, 2026-11-30; landing page kept as is |
| WS-03.4 Phase 1 user docs exist | waits for the pages below | open |
| WS-05.1 `/llms.txt` lists every docs page, `/llms-full.txt` holds the text | `website/lib/llms/llms-text.test.ts`, Playwright `WS-05.1 ...` | ticked (#348) |
| WS-05.2 Install with AI prompt on getting started, test that it uses only documented commands | `website/lib/docs/install-with-ai.test.ts`, Playwright `WS-05.2 ...` | passing locally; the prompt covers your own GitHub Pages copy, the server install joins when it exists |
| WS-06.1 `/changelog/` renders `CHANGELOG.md`, `[Unreleased]` first, then releases with dates | `website/lib/changelog/parse-changelog.test.ts`, Playwright `WS-06.1 ...` | ticked (#348) |

WS-03.4 pages (layout in `07-site.md`, Docs content), and who writes them:

| Page | File | State |
| --- | --- | --- |
| Getting started | `docs/wiki/getting-started.md` | exists |
| Canvas editor | `docs/wiki/editor/canvas.md` | missing (today the canvas text lives in `getting-started.md`; propose moving it once storage is done with that page) |
| Import | `docs/wiki/editor/import.md` | missing (import feature) |
| Export | `docs/wiki/editor/export.md` | missing (export feature) |
| Saving | `docs/wiki/editor/saving.md` | exists ("Your diagrams and saving", #346, with `editor/meta.json`); in the sidebar and in `llms.txt` |
| Keyboard shortcuts | `docs/wiki/editor/keyboard-shortcuts.md` | missing |
| Deploying static mode | `docs/wiki/self-hosting/static-mode-on-github-pages.md` | exists (WS-05.2 pull request); local build commands run as written, read-only `gh` commands checked; fork, Pages and workflow commands not run (they change a GitHub account) |

## Next up

Handoff to the main folder (owner, 2026-11-30: this worktree closes once
#351 merges). State of each website feature and what is left:

1. **#351 (WS-05.2)**: wait for CI and merge. It ticks WS-05.2 (37 / 262 after merging develop with storage's #350).
2. **WS-10 website tests (#288), not started.** Criteria in
   `acceptance/08-distribution-website.md`:
   - WS-10.1 (every page loads under the base path, every internal link
     resolves): `website/tests/e2e/site.spec.ts` already has "every internal
     link resolves" (a crawler from `/` over same-origin anchors). Rename it
     to `WS-10.1 ...` and extend it to fetch `/llms.txt`, `/llms-full.txt`
     and every docs page from `docsPageOrder` (`website/lib/docs/docs-page-order.ts`),
     so pages only reachable by search also count.
   - WS-10.2 (axe on the landing page and a docs page): the three
     `axe finds no accessibility violations on ...` tests (`/`, `/docs/`,
     `/changelog/`, light and dark, WCAG 2.1 A and AA tags) already do it.
     Rename the `/` and `/docs/` ones to start with `WS-10.2`.
   - WS-10.3 (Lighthouse CI, performance, accessibility, best practices and
     SEO at least 90 on the landing page): not built. Needs `@lhci/cli` (check
     its license against `scripts/ci/licenses.ts`), a `lighthouserc` in
     `website/`, and a step in `.github/workflows/website.yml` after the
     build that serves `website/out` with `website/scripts/serve-pages-site.ts`.
     A new job means running `bun scripts/ci/sync-required-checks.ts <pull request> --apply`
     once its checks pass (W10).
3. **WS-02 landing page (#280): deferred by the owner, 2026-11-30; landing
   page kept as is.** WS-02.1 to WS-02.3 stay unticked. `07-site.md` keeps
   the full plan. The owner's rule from the same day: the site and docs show
   only what works today, with no planned features. Raise the section list
   with the owner before starting it again.
4. **WS-03.4 Phase 1 user docs (#281)**: ticked only when all of these exist
   in `docs/wiki/`, each listed in its folder's `meta.json` (folders set
   `"defaultOpen": true`, see `07-site.md`, Docs content): getting started
   (exists), `editor/canvas.md`, `editor/import.md`, `editor/export.md`,
   `editor/saving.md` (exists), `editor/keyboard-shortcuts.md`,
   `self-hosting/static-mode-on-github-pages.md` (exists, #351). Today the
   canvas text lives in `getting-started.md` ("Open the app"); moving it to
   `editor/canvas.md` would leave getting started as a short first-steps page.
   The test `WS-03.2 every page in docs/wiki is in the sidebar` fails for a
   page that no `meta.json` lists.
5. **WS-05.2 server part, Phase 1b**: when Docker and binaries exist, add
   their commands to a self-hosting docs page and to the Install with AI
   prompt in `getting-started.md`. The agent then checks OS, CPU and
   Docker, and asks Docker or binary with a recommendation (`07-site.md`,
   Install with AI). Every `$` command in the prompt must appear in an `sh`
   block of the guide it follows; `website/lib/docs/install-with-ai.test.ts`
   checks this against `self-hosting/static-mode-on-github-pages.md`, so
   point it at the new page too.
6. **Unchecked on a real account**: the fork, Pages (`gh api --method POST
   .../pages -f build_type=workflow`) and workflow commands of the guide have
   not been run, because they change a GitHub account. A trial run on a test
   account would confirm step 4 (whether a new fork's `github-pages`
   environment allows `develop` by default).

## Update log

- 2026-11-30: WS-03 docs: `meta.json` page order reader with a unit test that every wiki page is in the sidebar, WS-03.1 sync and not-committed tests, WS-03.2 Playwright test (sidebar, table of contents, previous / next), changelog link at the end of the docs sidebar, duplicate header links dropped from the docs sidebar, docs folder layout written into `07-site.md`.
- 2026-11-30: opened #344; ticked WS-03.1 to WS-03.3 (29 / 262), WS-03 in progress.
- 2026-11-30: #344 merged (adviser). WS-06.1 Playwright test of the changelog page against `CHANGELOG.md`; WS-05.1 `/llms.txt` and `/llms-full.txt` built at export from the docs in sidebar order, with unit and Playwright tests.
- 2026-11-30: opened #348; ticked WS-05.1 and WS-06.1, WS-05 and WS-06 in progress.
- 2026-11-30: merged develop after #346 (storage): README count 32 / 262 with PG-08.2, WS-05.1 and WS-06.1; `llms.txt` lists the new saving page; 13 Playwright tests pass.
- 2026-11-30: WS-02 deferred by the owner, 2026-11-30; landing page kept as is. The draft never reached `feat/website` or GitHub (it sits only on the local, unpushed branch `wip/website-landing`).
- 2026-11-30: #348 merged (adviser). WS-05.2: guide `self-hosting/static-mode-on-github-pages.md` (fork, Actions, Pages, Website workflow; local build), Install with AI prompt on getting started with a test that it uses only the guide's commands, docs introduction rewritten to describe only what works today (adviser, owner's README rule).
- 2026-11-30: opened #351; ticked WS-05.2 (33 / 262). Wrote the handoff to the main folder in Next up (owner: work returns to a single folder).
- 2026-11-30: merged develop after storage's #350 (its deep-link test changes in `site.spec.ts`): count 37 / 262 with WS-05.2.
