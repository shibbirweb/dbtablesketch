# Part 5: The page of a version

## Goal

A version opens read-only on a page of its own in a new tab.

## Read first

1. This plan's README and part 4's Handoff.
2. VH-03 and SH-01.5 in `docs/plans/acceptance/02-diagrams-and-storage.md` and `05-*.md` (`grep -rn 'SH-01.5'`), and Routes in `docs/plans/11-ui-architecture.md`.
3. The files the Code section names.

## Known facts

- `DiagramCanvas` reads its commands, actions, layout and viewport from context; `diagram-editor.svelte` provides them and hides chrome while presenting. `canvas.isEditable` is what makes the canvas read-only.
- The shared view (SH-01.5) and snapshots will want the same read-only canvas later.
- The static site answers an unknown path with the website's 404 page, which `website/public/app-redirect.js` sends on to the app; the server answers the app for any page path (check both for a path with four parts).
- The sample's id opens the design preview through `sampleDiagramName`.
- `open` answers `read_only` for a file of a newer app, which is how the page knows it (VH-04.4). A page of an older version opens it upgraded, and stores nothing.
- `ServerVersions.load` and `BrowserVersions.load` reject with `not_found` for an unknown version or diagram.
- The address `/d/<id>?restore=<version id>` does nothing until part 6; the bar's Restore links to it already, and its end-to-end test comes with part 6.
- This part changes no Rust. The first load has about 4,700 bytes left: the page's route must not pull the editor or the canvas into it.

## Code

Files: `apps/web/src/routes/d/[id]/versions/[versionId]/+page.svelte`, `features/version-history/version-page.svelte` and `version-bar.svelte` (new), `features/shell/read-only-canvas.svelte` (new: a session, its index and render cache, the providers and the canvas with zoom, fit, minimap and selection), `design-preview/` for D6, `app-prefetch.ts`.

1. **The page** loads the version with `VersionStorage.load`, opens its bytes in a core session of its own and draws it read-only. No tab lock, no storage controller, no recovery draft, no last-opened diagram, no thumbnail.
2. **The bar** (VH-03.1): "Version <name>, tagged <date>" and Restore, which goes to the address of D5. No Compare with current (D3). A version of a newer app says so and its Restore is disabled with "This version was tagged by a newer app." (VH-04.4).
3. **Nothing changes it**: no editing toolbar, menus or shortcuts; dragging a table, Delete, Ctrl/Cmd+Z, typing, paste and a double-click do nothing, and Ctrl/Cmd+S does not save.
4. **Not found** (VH-03.3): an unknown version, diagram or another user's shows the editor's not found page; signed out in server mode goes to sign-in and comes back.
5. **Open preview** joins the version's menu in the real editor, opened in a new tab.
6. **Tests**: `version-page.spec.ts` on both builds for VH-03.1 and VH-03.2 (two pages: the first goes on editing and saving, and storage and the server's revision are the same after the preview closed); VH-03.3 on the server the bytes as tagged after an edit and a save, 404 for another user; the page in `axe-every-screen.spec.ts`; the address opened directly on the Pages site.

## Steps

1. `git pull` on `feat/version-history`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- VH-03.1 (but for Compare with current), VH-03.2 and VH-03.3 have tests on both builds.
- Opening a version sends no write to storage or to the server.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the page is not in the first load.
- Tick this part in README Status and rewrite README Handoff.
