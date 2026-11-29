# Website (WS-02 #280, WS-03 #281, WS-05 #283, WS-06 #284, WS-10 #288)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/website` |
| **Branch** | `feat/website` |
| **Owned folders** | `website/`, the `docs/wiki/` structure (`meta.json`, `index.md`, `getting-started.md`, folder and sidebar layout), `docs/plans/07-site.md` |
| **Pull request** | #344 (WS-03, merged), #348 (WS-05.1, WS-06.1) |
| **Status** | in review: #348 updated with develop (after #346), CI running |

## Criteria

| Criterion | Test | State |
| --- | --- | --- |
| WS-03.1 docs built from `docs/wiki/`, copy not committed | `website/scripts/sync-docs.test.ts` (2 tests) | ticked (#344) |
| WS-03.2 sidebar, table of contents, previous / next follow `meta.json` | `website/lib/docs/docs-page-order.test.ts`, Playwright `WS-03.2 ...` | ticked (#344) |
| WS-03.3 static search finds pages by text | Playwright `WS-03.3 ...` (from W9) | ticked (#344) |
| WS-03.4 Phase 1 user docs exist | waits for the pages below | open |
| WS-05.1 `/llms.txt` lists every docs page, `/llms-full.txt` holds the text | `website/lib/llms/llms-text.test.ts`, Playwright `WS-05.1 ...` | ticked (#348) |
| WS-05.2 Install with AI prompt on getting started, test that it uses only documented commands | none yet | adviser (2026-11-30): write it now for deploying static mode to your own GitHub Pages, from the commands in `docs/wiki/self-hosting/static-mode-on-github-pages.md` (this worktree writes that page); add the server install in Phase 1b. Own pull request, after WS-02 |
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
| Deploying static mode | `docs/wiki/self-hosting/static-mode-on-github-pages.md` | missing; this worktree writes it with WS-05.2 (adviser, 2026-11-30) |

## Next up

1. #348: CI on the develop merge, then the adviser merges it.
2. WS-02 landing page (owner, 2026-11-30: only what works today): built on the local branch `wip/website-landing`, not pushed. One test to fix (the footer's headings count as level 2). Moves onto `feat/website` once #348 merges, as its own pull request.
3. WS-05.2 in its own pull request: `self-hosting/static-mode-on-github-pages.md` from `website.yml` and `build-pages-site.ts`, and the Install with AI prompt on getting started.
4. WS-10: Playwright for every page and link, axe, Lighthouse CI (workflow change through the adviser).

## Update log

- 2026-11-30: WS-03 docs: `meta.json` page order reader with a unit test that every wiki page is in the sidebar, WS-03.1 sync and not-committed tests, WS-03.2 Playwright test (sidebar, table of contents, previous / next), changelog link at the end of the docs sidebar, duplicate header links dropped from the docs sidebar, docs folder layout written into `07-site.md`.
- 2026-11-30: opened #344; ticked WS-03.1 to WS-03.3 (29 / 262), WS-03 in progress.
- 2026-11-30: #344 merged (adviser). WS-06.1 Playwright test of the changelog page against `CHANGELOG.md`; WS-05.1 `/llms.txt` and `/llms-full.txt` built at export from the docs in sidebar order, with unit and Playwright tests.
- 2026-11-30: opened #348; ticked WS-05.1 and WS-06.1, WS-05 and WS-06 in progress.
- 2026-11-30: merged develop after #346 (storage): README count 32 / 262 with PG-08.2, WS-05.1 and WS-06.1; `llms.txt` lists the new saving page; 13 Playwright tests pass.
