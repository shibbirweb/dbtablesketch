# Website (WS-02 #280, WS-03 #281, WS-05 #283, WS-06 #284, WS-10 #288)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/website` |
| **Branch** | `feat/website` |
| **Owned folders** | `website/`, the `docs/wiki/` structure (`meta.json`, `index.md`, `getting-started.md`, folder and sidebar layout), `docs/plans/07-site.md` |
| **Pull request** | #344 (WS-03, merged), #348 (WS-05.1, WS-06.1) |
| **Status** | ready to merge: #348, all 21 checks green on a7b7ef0 (CodeQL included), mergeable |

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
| Saving | `docs/wiki/editor/saving.md` | storage writes it ("Your diagrams and saving", #346), moved to `docs/wiki/editor/saving.md` at the adviser's request; once #346 is in develop, add `docs/wiki/editor/meta.json` if missing and list it |
| Keyboard shortcuts | `docs/wiki/editor/keyboard-shortcuts.md` | missing |
| Deploying static mode | `docs/wiki/self-hosting/static-mode-on-github-pages.md` | missing; this worktree writes it with WS-05.2 (adviser, 2026-11-30) |

## Next up

1. #348: every check green on a7b7ef0; waiting for the adviser to merge. If it merges after #346, merge develop and recount the ticked criteria (adviser says when).
2. When #346 is in develop: merge develop; storage adds `editor` to the root `meta.json` and `docs/wiki/editor/meta.json` ("Using the editor", `saving`) itself (adviser, 2026-11-30), so this worktree only retitles or reorders. Feature worktrees add their pages to `meta.json` the same minimal way from now on.
3. WS-02 landing page: copy sent to the adviser 2026-11-30 (sections 1 to 9, numbers from the app's export format and PostgreSQL type registries); waiting for the answer before publishing.
4. WS-05.2 in its own pull request: `self-hosting/static-mode-on-github-pages.md` from `website.yml` and `build-pages-site.ts`, and the Install with AI prompt on getting started.
5. WS-10: Playwright for every page and link, axe, Lighthouse CI (workflow change through the adviser).

## Update log

- 2026-11-30: WS-03 docs: `meta.json` page order reader with a unit test that every wiki page is in the sidebar, WS-03.1 sync and not-committed tests, WS-03.2 Playwright test (sidebar, table of contents, previous / next), changelog link at the end of the docs sidebar, duplicate header links dropped from the docs sidebar, docs folder layout written into `07-site.md`.
- 2026-11-30: opened #344; ticked WS-03.1 to WS-03.3 (29 / 262), WS-03 in progress.
- 2026-11-30: #344 merged (adviser). WS-06.1 Playwright test of the changelog page against `CHANGELOG.md`; WS-05.1 `/llms.txt` and `/llms-full.txt` built at export from the docs in sidebar order, with unit and Playwright tests.
- 2026-11-30: opened #348; ticked WS-05.1 and WS-06.1, WS-05 and WS-06 in progress.
