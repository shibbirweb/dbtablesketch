# sharing Sharing (#161)

On a server, the owner of a diagram makes it public and shares a link, an embed or an image of it; everybody else can look and change nothing. It covers SH-01 to SH-04 in `docs/plans/acceptance/05-sharing-teams.md` and DM-09 and VH-06 in `docs/plans/acceptance/02-diagrams-and-storage.md`, decided in D21 of `docs/plans/04-decisions.md`.

Nothing of it exists yet but the read-only canvas that version pages use. The docs forms of these pages (DC-06) come with the docs view, the snapshot link (PG-07) with its own plan.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue sharing part N from docs/plans/tasks/sharing/README.md.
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
| Worktree | `worktrees/sharing` | 2026-12-24 |
| Branch | `feat/sharing` from `origin/develop` at `5d714f84`; each part pulls it first | 2026-12-24 |
| Commits | `<type>:[#161] summary` | 2026-12-24 |
| Pull request | #1014 (draft; part 7 marks it ready) | 2026-12-24 |
| CI | every part | 2026-12-24 |
| Issues | #161 (SH-01), with #162 (SH-02), #163 (SH-03), #164 (SH-04), #109 (DM-09), #158 (VH-06); part sub-issues #1007 to #1013 (label `part`) | 2026-12-24 |
| Criteria | SH-01.1 to SH-01.8, SH-02.1 to SH-02.6, SH-03.1 to SH-03.7, SH-04.1 to SH-04.5, DM-09.1 to DM-09.4, VH-06.1 to VH-06.3; SH-01.9 but for the snapshot link, SH-03.1 but for Docs (tests name them; the adviser ticks them at the fold) | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/sharing`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#161] merge develop into feat/sharing"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/sharing/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Another session builds code mode (`crates/dbtablesketch-core/src/dbml/`, `code_mode/`, `file_format/`, `apps/web/src/lib/core/`, `state/core-session.svelte.ts`, later the top bar and the canvas area of `diagram-editor.svelte`): change those files only where a part needs it, and little.
- Private stays private: a page or an answer for a share id never holds the diagram's own id beyond the document itself, the owner's id, name or email, a note or an author. Look at the whole answer in a test, not at the fields you know.
- A wrong, old and malformed share id cannot be told apart by code, body, headers or a redirect. Share ids do not go into the log.
- The design preview gets each screen as the real app does, from shared components, and behavior tests run the same steps where both pages have the screen. A private diagram's editor looks as today but for the Share button.
- Every Rust server test runs on SQLite and PostgreSQL (`databaseTestFiles` in `scripts/ci/server-tests-on-both-databases.ts`).
- Sizes on `develop` (gzip): first load 209,042 of 210,000, so every new screen and its words load when first shown; all JavaScript 591,708 of 600,000 (620,000 on this branch, D14). The Docker image has about 1,500,000 bytes of room. Write them in Handoff after every part.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-public-and-private.md` | opus | #1007 | Visibility, share ids and the shared document (SH-01.1 to SH-01.4, SH-01.8, SH-02.4's request) |
| 2 | `part-02-headers-image-and-versions.md` | opus | #1008 | Framing and robots headers, the share image and the shared versions (SH-01.7, SH-03.3, SH-04.2 and SH-04.3 on the server, VH-06.2) |
| 3 | `part-03-the-shared-view.md` | opus | #1009 | `/s/<share id>`, read-only and up to date (SH-01.5, SH-01.6, SH-03.6 and SH-03.7 for the view) |
| 4 | `part-04-share-and-manage-access.md` | opus | #1010 | The Share menu, Manage access, the badges and Diagram settings (SH-02.1 to SH-02.6, DM-09.1 to DM-09.3) |
| 5 | `part-05-embeds.md` | opus | #1011 | `/embed/<share id>` and its dialog (SH-03.1, SH-03.2, SH-03.4 to SH-03.7) |
| 6 | `part-06-links-and-images.md` | opus | #1012 | Copy as Markdown and an image that follows every save (SH-04.1, SH-04.2, SH-04.4, SH-04.5) |
| 7 | `part-07-shared-history-and-the-whole.md` | opus | #1013 | Versions of a public diagram, the static build, and the pull request ready (VH-06.1, VH-06.3, SH-01.9, DM-09.4) |

## Status

- [x] Plan drafted 2026-12-24.
- [x] Part 1 Public and private on the server (2026-12-24)
- [x] Part 2 Headers, image and versions on the server (2026-12-24)
- [x] Part 3 The shared view (2026-12-24)
- [x] Part 4 Share and Manage access (2026-12-24)
- [x] Part 5 Embeds (2026-12-24)
- [x] Part 6 Links and images (2026-12-24)
- [x] Part 7 Shared history and the whole (2026-12-24)

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/sharing`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): new screens go into the design preview and the app in one task, without waiting for a look (owner, 2026-12-24; the owner may change what they look like). Reason: the owner's answer.
- D3 (2026-12-24, adviser): the static build shows no Share button in this task: its only entry, the snapshot link, comes with PG-07. Reason: only what works today is shown.
- D4 (2026-12-24, adviser): a page of a share id is answered as the app's page with status 200 and says itself that the diagram is not shared; only the API answers 404. Reason: the page cannot give away whether an id exists, and the app's own pages work this way.
- D5 (2026-12-24, part 1): the diagram list answers `share_id` beside `visibility`, as SH-01.1 says, where part 1's Code section named only `visibility`. Reason: the criterion wins, and only the owner reads the list.
- D6 (2026-12-24, part 2): one shared version answers `version_id`, `name` and `created_at` beside its `document`, as the owner's request does without its private fields. Reason: the page needs the name and date without reading the whole list.
- D7 (2026-12-24, part 2): the framing headers go on every path outside `/api/`, refusals and redirects too; API answers get none. Reason: SH-03.3 names pages, and the health check stays as it was.
- D8 (2026-12-24, part 3): a newer save is opened in the page's session with `open`, not `document.replace`. Reason: a page left open for days would keep an undo step of every save, and `document.replace` refuses a newer format.
- D9 (2026-12-24, part 3): a tab opened in the background still reads the diagram once; only the checks for a save wait until it is shown. Reason: the tab then has its name and diagram when it is looked at.
- D10 (2026-12-24, part 3): Open in editor is asked for with `HEAD /api/diagrams/{diagram_id}` (200 for the owner, 401 or 404 for others). Reason: the document is already on the page.
- D11 (2026-12-24, part 4): the design preview shows sharing at `/d/online-shop?show=sharing` in the static build, and without it in the server build; its links are pretend ones. Reason: as Save to account's `?show=playground`, so the static build shows no Share (D3).
- D12 (2026-12-24, part 4): the budget of all JavaScript rises from 600,000 to 610,000 bytes; 606,394 measured, 7,168 more than part 3. Reason: the menu, the dialogs, the badge and their words, which the static build has for the preview alone.
- D13 (2026-12-24, part 4): Diagram settings sends View access before the document's changes. Reason: when the server refuses it nothing has changed yet, and Apply can be pressed again.
- D14 (2026-12-24, part 5): the budget of all JavaScript rises from 610,000 to 620,000 bytes; 612,037 measured, 5,643 more than part 4. Reason: the embed's page and bar, the Embed dialog and their words, which the static build has for the preview.
- D15 (2026-12-24, part 5): `app.html` gives an embed a local storage in the page's memory. Reason: the theme library reads local storage while it loads, which throws in a frame whose storage is blocked, and the embed's theme follows the visitor's system without reading or changing the one kept for the app.
- D16 (2026-12-24, part 5): the Embed dialog has no choice between Canvas and Docs yet. Reason: one choice is none; the docs view adds it (DC-06.3).
- D17 (2026-12-24, part 6): the image is drawn from the document read from the server again, in a core session of its own, not from the open editor. Reason: unsaved changes are never in it, its revision is always the right one, and leaving the editor does not stop it.
- D18 (2026-12-24, part 6): a public diagram with nothing in it gets an image of the empty canvas, 640 by 400. Reason: otherwise the image keeps showing tables that were deleted.
- D19 (2026-12-24, part 6): an image over 5 MiB is drawn again with a longer side of 2896, then 2048 pixels. Reason: the server refuses a larger one, and a smaller image is better than an old one.
- D20 (2026-12-24, part 7): the first load's budget goes down from 210,000 to 190,000 bytes; 164,598 measured in part 6, plus about 10%, rounded up to the next 10,000. Reason: it then notices the schema validator (45,000 bytes) coming back.
- D21 (2026-12-24, part 7): a version that is missing and one of a diagram that is not shared both say "This version is not shared." Reason: the server answers both with the one 404 (VH-06.2).
- D22 (2026-12-24, part 7): Compare with current on a shared version's page opens the shared view with `?compare=<version id>`, which is taken off the address at once, as the editor does. Reason: only the shared view holds the current diagram, and a reload shows the diagram again.
- D23 (2026-12-24, part 7): the version list is asked for when History is opened, and again at each opening, not with the checks for a save. Reason: most visitors never open it.

## Handoff

- Done: all seven parts: 1 and 2 (the whole server side), 3 (the shared view), 4 (Share and Manage access), 5 (the embed), 6 (Copy as Markdown and the share image) and 7 (the shared history, the static build's tests, the whole).
  - Part 1: `features/sharing/` with `PUT /api/diagrams/{id}/visibility`, `POST /api/diagrams/{id}/share-link` and `GET /api/shared/{share_id}`.
  - Part 2: the share image, the shared versions, the framing and robots headers; `/s/` and `/embed/` open signed out.
  - Part 3: `/s/[shareId]` (`apps/web/src/routes/s/`), the static build answers not found. `features/sharing/`: `shared-view.svelte` (the page), `shared-diagram.svelte.ts` (`SharedDiagram`: reads, checks every 30 seconds, `opening`, `shown`, `not_shared`, `not_opened`), `shared-table-panel.svelte` (the selected table as text), `shared-message-page.svelte`. `lib/server-api/sharing-client.ts` (`SharingClient`), `i18n/sharing-messages.ts`. The design preview has it at `/design-preview/shared-view` and `/design-preview/shared-view/not-shared`.
  - Tests of part 3: `sharing-client.test.ts`, `shared-diagram.svelte.test.ts`, `tests/server/sharing-shared-view.spec.ts` (SH-01.5, SH-01.6, SH-03.6, SH-03.7), `tests/e2e/sharing-shared-view.spec.ts` (the preview, the same steps from `tests/e2e/shared-view-pages.ts`).
  - Part 4, in `features/sharing/`: `diagram-access.svelte.ts` (`DiagramAccess`: `visibility`, `shareId`, `choose`, `makeNewLink`, `openDialog`), `share-menu.svelte`, `public-badge.svelte`, `manage-access-dialog.svelte`, `new-link-dialog.svelte`, `visibility-choice.svelte` (also View access in Diagram settings), `share-link.ts` (`shareLinkOf`, `copyShareLink`), `load-share-controls.ts` (all of it loads on demand). Words: `i18n/share-messages.ts`. `ServerStorage` has `accessOf`, `setVisibility` and `makeNewLink`; the preview's pretend server is `design-preview/preview-access.ts`.
  - Tests of part 4: `diagram-access.svelte.test.ts`, `server-storage.test.ts`, the steps in `tests/e2e/manage-access-pages.ts`, run by `tests/e2e/sharing-manage-access.spec.ts` (the preview) and `tests/server/sharing-manage-access.spec.ts`. An axe scan of the whole editor takes about 3 seconds in CI, so each theme is a test of its own. `expectNoAxeViolations` leaves frames out: the embed in the Embed dialog has landmarks of the same names and its own scan.
  - Part 5: `/embed/[shareId]` (`apps/web/src/routes/embed/`) with `embed-view.svelte` and `embed-bar.svelte`; the Embed dialog `embed-dialog.svelte`, opened and loaded by `share-menu.svelte`, with `embed-snippet.ts`. The shared view and the embed share `shared-diagram-session.svelte.ts` (`SharedDiagramSession`: the core session and the saves) and `shared-diagram-page.svelte` (title, loading, not shared, not opened). `ReadOnlyCanvas` takes a `controls` snippet in place of the minimap and the controls. The root layout loads nothing ahead and asks for no source link in an embed. The preview has it at `/design-preview/shared-view/embed`.
  - Tests of part 5: `embed-snippet.test.ts`, the steps in `tests/e2e/embed-pages.ts`, run by `tests/e2e/sharing-embed.spec.ts` (the preview) and `tests/server/sharing-embed.spec.ts`, where `embedding-site.ts` serves another site's page from `localhost`. Blocked cookies are simulated: every storage of the frame throws.
  - Part 6, in `features/sharing/`: `copy-as-markdown-dialog.svelte` with `markdown-texts.ts`, opened by `share-menu.svelte`; `share-image.ts` (draws the image) with `share-image-sender.ts` (when it is sent) and `share-image-scale.ts`. `sendShareImage` in `diagram-editor.svelte` asks for one after a save, going public and New link; `loadShareImage` exists only in the server build. `ServerStorage` has `uploadShareImage` and `readPublicDocument` (reads without changing the revision this tab knows). In `canvas-ui/image-export/`: `diagramSvgLayers` (the drawing in short pieces, the same as `diagramSvg` together), `rasterizeSvgLayers`, `png-writer-worker.ts` and `lightThemeColors`.
  - Tests of part 6: `share-image-sender.test.ts`, `share-image-scale.test.ts`, `markdown-texts.test.ts`, `image-colors.test.ts` (the light colors are the ones of `theme.css`), `diagram-svg.test.ts`, `server-storage.test.ts`; the steps in `tests/e2e/markdown-pages.ts`, run by `tests/e2e/sharing-markdown.spec.ts` (the preview) and `tests/server/sharing-image.spec.ts`, which also compares the served image with the PNG export and times 2,000 tables.
  - 2,000 tables (`sharing-image.spec.ts`, CI on `da5c27c5`): 2089 by 4096 pixels, 3,287,830 bytes, 6.9 seconds from the click on Public. Three tasks are still over 50 ms: 64, 74 and 58 ms. Each canvas call takes at most 31 ms, but one step is a drawImage and a getImageData, and the step before a layer also writes its SVG. Painting the grid in one go was the long one (276 of 301 ms); it is now painted in bands of 256 rows. The test prints the slow calls and fails over 200 ms.
  - Part 7, on the server: the answer of a save (`PUT /api/diagrams/{diagram_id}`) also has `visibility` and `share_id`, read in the same statement as the save. `ServerStorage` takes them in unless this tab's own choice was answered meanwhile, so the badge, the menu and the image of a tab that did not know follow at its next save.
  - Part 7, in `features/sharing/`: `shared-history.svelte` (the editor's `history-panel.svelte` with only Open preview and Compare with current), `shared-versions.svelte.ts` (`SharedVersions`, `SharedVersionsSource`), `shared-version-page.svelte` (`/s/[shareId]/versions/[versionId]`), `load-shared-history.ts` (also compare mode's loader, on purpose apart from `load-compare-mode.ts`, which would add a file to the first load). `SharingClient` has `listVersions` and `readVersion`, null for the 404. `version-page.svelte` now takes its addresses and what it shows before the version is there, so the owner's page and the shared one are the same component; without `restoreAddressOf` there is no Restore. The canvas is taken off the page while compare mode is open and drawn again at the same place.
  - The preview has the versions at `/design-preview/shared-view/first-draft` and `/reviewed-with-the-team`; both are the sample as it ships, so comparing them finds no difference.
  - Tests of part 7: `shared-versions.svelte.test.ts`, `sharing-client.test.ts`, `server-storage.test.ts`, `version-bar.test.ts`, `a_save_answers_who_can_open_the_diagram_now` in `tests/sharing.rs`; the steps in `tests/e2e/shared-history-pages.ts`, run by `tests/e2e/sharing-history.spec.ts` (the preview) and `tests/server/sharing-history.spec.ts` (VH-06.1, VH-06.3); `tests/e2e/sharing-static-build.spec.ts` (SH-01.9, DM-09.4); `tests/server/sharing-whole.spec.ts` (start to end, and the two tabs of SH-04.2).
  - Known limit: a version's page that is open when the diagram is made private keeps showing the version until it is reloaded; the shared view and the embed follow within 30 seconds (SH-03.7).
- Checked by the adviser on 2026-12-24: every check on `002a9152` (part 1), `ebf7775f` (part 2), `d1164995` (part 3), `95beefe0` (part 4), `d38f473d` (part 5) and `b4d30184` (part 6) passed; the budgets of D12 and D14 are accepted.
- Left: nothing to build. For the adviser: check part 7, merge, fold and archive. Ready to tick: every criterion of Base; SH-01.9 but for the snapshot link (PG-07) and SH-03.1 but for Docs stay open. Docs in the shared view and in the Embed dialog wait for the docs view.
- All answers and error codes: `docs/plans/09-core-interface.md`, Sharing.
- `tests/server/sharing-steps.ts` has `setVisibility`, `shareOnlineShop`, `openVisitorPage`, `recordApiRequests`, `saveWithGiftCards` and `setPageVisibility`; `checkShareMenuOfAPrivateDiagram` lists the entries of the Share menu.
- Any site can frame every path that starts with `/embed/`, so nothing but the embed may ever show there. Words: the visitor's pages use only `sharing-messages.ts`, the owner's dialogs only `share-messages.ts`.
- A missing version, a wrong share id and a private diagram all answer the one 404. `ETag`s: the diagram `W/"<revision>"`, the image `"<SHA-256>"`, a version `W/"<version id>"`; the version list has none.
- For every part with server code: `tests/common/sharing_server.rs` (`SharingServer`) is the server with an owner, a member and the library diagram; add each new test file to `databaseTestFiles`. The request log writes `***` for the id after the `SHARE_ID_PATH_PREFIXES` (`features/sharing/routes.rs`).
- Decisions: D1 to D23.
- Files: those above, `app.html`, `routes/+layout.svelte`, `canvas/diagram-canvas.svelte`, `canvas/canvas-controls.svelte` (its button classes are in `canvas-control-button.ts`), `shell/read-only-canvas.svelte`, `shell/diagram-editor.svelte`, `shell/editor-top-bar.svelte` (the `afterName` snippet), `canvas-ui/diagram-settings*`, `diagrams/diagram-settings-dialog.svelte`, `dashboard/diagram-card.svelte`, `performance-budgets.json`. Rust (part 7): `features/diagrams/` (`dto.rs`, `handlers.rs`, `repository.rs`, `service.rs`) and `save` in both database adapters.
- Sizes (gzip, the static build, built locally): first load 164,678 of 190,000, 97 bytes more than part 6 built the same way, which is the new route's entry in the list of routes; all JavaScript 619,370 of 620,000, 4,935 more, so the next feature needs its budget raised or something made smaller first. What moved out in part 6 of the first load is the file format's reader with its schema validator (Ajv): `opened-files.ts`, `create-new-diagram.ts` and `ServerStorage.rename` load it with the first file, and `app-prefetch.ts` loads it at idle, so files still open offline. Import `@dbtablesketch/file-format/format` for the constants alone; one static import of `@dbtablesketch/file-format` or `diagram-summary.ts` from the start page brings the 45,000 bytes back, which the budget now notices. Still to find: the words of `en.ts` that the start page does not use (14,647 bytes in all).
- Run prettier from the repository's root: from `apps/web` it misses `.prettierignore` and rewrites the fixtures and the WebAssembly modules, which then no longer build.
- Local checks: `bun run check` needs the WebAssembly modules, which now are in this worktree (not committed). To build them again: `bun scripts/ci/install-wasm-bindgen.ts <folder>`, then `WASM_BINDGEN=<the binary> bun run build:wasm` in `apps/web`, then `cargo clean`.
- Changelog: one line for the shared view with its history, Manage access, the embed and Copy as Markdown.
- Open questions: none.
