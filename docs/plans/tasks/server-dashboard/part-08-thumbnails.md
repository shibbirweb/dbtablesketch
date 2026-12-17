# Part 8: thumbnails

## Goal

After a save the editor renders a WebP of the whole diagram (at most 640 by 400 pixels, the image export of EX-07 in the Online docs style) and uploads it with SV-06.13, at most once every 60 seconds while editing goes on and once more for the last save before leaving the editor inside the app; the save request always goes first, and a failed render or upload leaves the save status as it is; the card loads the image by revision (DM-01.6, DM-01.7).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what part 7 left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`: DM-01.6, DM-01.7; `docs/plans/acceptance/07-platform.md`: SV-06.13, SV-06.14 (the routes, done).
3. `apps/web/src/lib/features/import-export/editor-export-source.ts` (`writeImage`: render, `diagramSvg` in the Online docs style, `rasterizeSvg`), `apps/web/src/lib/features/canvas-ui/image-export/{diagram-svg.ts, image-size.ts, rasterize-image.ts}`, `apps/web/src/lib/features/diagrams/{diagram-storage-controller.svelte.ts (ControllerOptions, #write and #writeNow on the server, saveBeforeLeaving), autosave-timer.ts (the timer pattern)}`, `beforeNavigate` and `saveThenLeave` in `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/storage/server-storage.ts` (`revisionOf`, `thumbnailAddress`, `#request`), `apps/web/tests/server/{dashboard-pages.ts, dashboard-cards.spec.ts}` (DM-01.7's card test from part 3).

## Known facts

1. Checked 2026-12-17: the server takes `PUT /api/diagrams/{id}/thumbnail?revision=<n>` with an `image/webp` body of at most 256 KiB (204; 409 `thumbnail_outdated` when a newer one is stored, which keeps it; 413 larger; 415 another type) and serves it at `GET .../thumbnail` (SV-06.13, SV-06.14). `ServerStorage` has no upload method yet; after a save `revisionOf(diagramId)` is the revision the server answered.
2. The card side of DM-01.7 is done (part 3): `thumbnailAddress(id, revision)` and the placeholder, tested in `dashboard-cards.spec.ts`. The dashboard loads a fresh list each time `/` mounts, so a thumbnail uploaded before going back shows on the card.
3. `writeImage` in `editor-export-source.ts` already draws the whole diagram in the Online docs style (`session.renderScope`, `diagramSvg(render, { style: "onlineDocs", scale, notation, gridStyle, lineLabels, dialect, colors, measureText })`, `rasterizeSvg(drawn, "image/webp", 0.82, null)`). Reuse it: move the drawing into one exported function both use, never a copy.
4. In server mode saves run one at a time through `#write` (DM-03.7); `saveBeforeLeaving` and the editor's `beforeNavigate` / `saveThenLeave` handle leaving inside the app. Leaving with nothing unsaved returns early in `beforeNavigate`.
5. The static build never uploads a thumbnail, and its first load is near its budget (208892 of 210000 bytes after part 7): the uploader is server only and imported on demand.

## Code

Files: `apps/web/src/lib/features/import-export/editor-export-source.ts` (the drawing moved out), new `apps/web/src/lib/features/thumbnails/{diagram-thumbnail-image.ts, thumbnail-uploader.ts, thumbnail-uploader.test.ts}`, `apps/web/src/lib/storage/server-storage.{ts,test.ts}` (`uploadThumbnail`), `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` (an after-save callback), `apps/web/src/lib/features/shell/diagram-editor.svelte` (wiring, server only), new `apps/web/tests/server/dashboard-thumbnails.spec.ts`, this README.

1. Drawing: export one function from `editor-export-source.ts` (or a small `diagram-image.ts` beside it), for example `drawDiagramSvg({ session, scope, style, background, scale, canvasLook })`, used by `writeImage` and by the thumbnail; export behavior and its tests stay the same.
2. `diagram-thumbnail-image.ts`: `renderDiagramThumbnail({ session, index, canvasLook }): Promise<Blob | null>`: the whole diagram's bounds (`boundsOfEntries` of every index entry); null for an empty diagram (no upload; the card keeps what it had); scale = `Math.min(640 / width, 400 / height, 1)` so the image is at most 640 by 400; Online docs style with its background; `rasterizeSvg(drawn, "image/webp", 0.82, null)`; null when the blob is over 256 KiB (try once more at quality 0.6 first).
3. `ServerStorage.uploadThumbnail(diagramId, revision, image: Blob): Promise<void>`: `PUT` to `thumbnailAddress(diagramId, revision)` with `Content-Type: image/webp`; 409 `thumbnail_outdated` resolves quietly; other failures throw a `StorageError` (Vitest for both).
4. `thumbnail-uploader.ts`: `class ThumbnailUploader` with options `{ render: () => Promise<Blob | null>, upload: (revision, image) => Promise<void>, now?, setTimer?, clearTimer? }` (the timer port as `autosave-timer.ts` has it) and methods:
   - `saved(revision)`: called after each successful server save. When nothing was uploaded in the last 60 seconds, render and upload now; otherwise remember the newest revision and set one timer for the end of the 60 seconds, which renders and uploads that revision (the drawing is of the diagram as it is then, which that save or a later one holds; upload with the newest saved revision).
   - `flush(): Promise<void>`: when a revision waits, render it now (awaited) and start its upload without awaiting it; clears the timer. Used before leaving.
   - `stop()`: clears the timer (the editor closes).
   - Every render or upload failure is caught and dropped: never thrown, never shown, never touching the save status (DM-01.6).
   - Vitest with a fake clock: the first save uploads at once; a second save 10 s later uploads nothing until the timer, then once with the second revision; three saves in 60 s give two uploads; `flush` uploads a waiting revision and nothing when none waits; a failing `upload` or `render` does not throw.
5. Controller: an optional `ControllerOptions.afterServerSave?: (diagramId: string, revision: number) => void`, called after each successful server write (save, autosave, save before leaving), after the save has answered, so the save request always goes before any thumbnail work.
6. Editor (server mode only, `isServerMode` and server storage): import `ThumbnailUploader` and `renderDiagramThumbnail` on demand, wire `afterServerSave` to `uploader.saved(revision)` with `upload: (revision, image) => serverStorage.uploadThumbnail(diagramId, revision, image)`; before leaving inside the app (in `saveThenLeave` after the save, and in `beforeNavigate` when nothing is unsaved but a revision waits: cancel, `await uploader.flush()`, then `goto`), so the last save's thumbnail is rendered while the session is still open; `uploader.stop()` when the editor is destroyed.
7. `tests/server/dashboard-thumbnails.spec.ts` (each test its own server; tables through the API with the `dashboard-pages.ts` helper; record requests with `page.on("request")`):
   - `DM-01.6 a save uploads a WebP thumbnail after the save request, at most 640 by 400`: open a diagram with tables; make an edit and Save (Ctrl/Cmd+S); wait for the `PUT .../thumbnail?revision=<n>` response (204); the save's `PUT /api/diagrams/<id>` was sent before it; the body's type is `image/webp`; `GET .../thumbnail` decodes in the page (`createImageBitmap`) to width at most 640 and height at most 400.
   - `DM-01.6 while editing goes on, at most one upload every 60 seconds, and one more on leaving`: `page.clock.install()` before opening; edit and save twice within a few (fake) seconds: one thumbnail upload; `page.clock.runFor(60_000)`: a second upload with the newer revision; one more edit and save, then leave through the logo at once: a third upload with that revision is sent.
   - `DM-01.6 a failed thumbnail upload leaves the save status as Saved`: `page.route` the thumbnail `PUT` to answer 500; edit and Save: the save status reads "Saved" and stays so.
   - `DM-01.7 the card shows the new thumbnail after a later save`: open the diagram, edit, Save, wait for the upload of revision n; back through the logo: the card's `img` `src` ends with `revision=<n>` and the image loads (`naturalWidth > 0`).

## Steps

1. `git pull` on `feat/server-dashboard`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust (if changed): fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the Playwright tests for DM-01.6 (a failing upload still shows "Saved") and DM-01.7 (a later save shows the new image) pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
