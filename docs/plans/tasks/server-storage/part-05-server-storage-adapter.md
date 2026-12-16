# Part 5: the app saves to the server

## Goal

In the server build (`PUBLIC_APP_MODE=server`) the app's storage is a `ServerStorage` adapter over `/api/diagrams`, opening `/d/<id>` from the server and saving with the revision it opened or last saved (`base_revision`); autosave sends a save only when the diagram has unsaved changes, and at once when the tab is hidden with unsaved changes. Static mode is unchanged.

## Read first

1. This plan's README (Rules, Decisions D7, D9, Handoff: the API parts 2 to 4 built).
2. `docs/plans/acceptance/07-platform.md`, SV-06.9 (SV-06.10 and SV-06.11 are part 6's); `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-03 (context only, a later task).
3. `apps/web/src/lib/storage/storage-adapter.ts` (the port, `StorageError`, `StorageProblem`), `storage-context.ts` (`AppStorage`, `createBrowserAppStorage`), `browser-storage.ts` lines 1 to 90 (an adapter).
4. `apps/web/src/lib/server-api/auth-client.ts` (same-origin `fetch`, `AuthRequestError`, `unreachableCode`, `unexpectedAnswerCode`: the pattern for the diagrams client).
5. `apps/web/src/lib/app-info.ts` (`isServerMode`) and `apps/web/src/routes/+layout.svelte`.
6. `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` lines 90 to 340 (options, state, `savePlace`, `saveStatus`, `hasUnsavedChanges`, `openSaved`, `noteChange`, `canAutosave`, `#autosave`) and 415 to 505 (`save`, `#write`).
7. `apps/web/src/lib/features/shell/diagram-editor.svelte` lines 130 to 160 (the controller is built) and 680 to 700, 985 to 992 (autosave off, `flushDraftWhenHidden`, `onpagehide`).
8. `apps/web/tests/server/server-fixture.ts` and `account-steps.ts` (a fresh server per test, a signed-in page).

## Known facts

1. Checked 2026-12-16 on `ed21edf`: the API (D7): `POST /api/diagrams` with the document as the body (201 `{id, revision, updated_at}`); `GET /api/diagrams/{id}` (200 `{revision, updated_at, document}`); `PUT /api/diagrams/{id}?base_revision=<n>` with the document as the body (200 `{revision, updated_at}`; 409 `revision_conflict` with `error.revision`); `GET /api/diagrams` (an array with `id`, `name`, `description`, `dialect`, `revision`, `table_count`, `created_at`, `updated_at`, `thumbnail_revision`, `is_favorite`); `DELETE` 204; errors `{"error":{"code","message"}}`; 401 `unauthenticated` signed out.
2. `StorageAdapter` (`list`, `load`, `save`, `rename`, `remove`) has no revision. Keep the port as it is: `ServerStorage` remembers the revision of each diagram it loaded or saved (a `Map<diagramId, revision>`), sends it as `base_revision`, and keeps the answer's revision; a diagram it never loaded or saved is created with `POST`. Record this as a decision (the alternative, a revision on the port, changes every adapter).
3. `StorageProblem` gains `conflict` (a 409 `revision_conflict`, with the stored revision on the error) and `offline` (no answer: `fetch` threw) next to `failed` (a 5xx or an answer that is not the API's). Part 6 shows them; this part only reports them through `storageProblem` and `SaveResult`, as today.
4. In server mode `AppStorage.diagrams` is `ServerStorage`; recovery drafts, file links and files stay as in static mode (crash recovery keeps working). `+layout.svelte` picks with `isServerMode` (a `createServerAppStorage()` beside `createBrowserAppStorage()`).
5. The controller's `savePlace` is `"browser"` once `savedAt` is set, so a diagram opened from the server can save and autosave without changes to `savePlace`. The save status words (`save-places.ts`, "in this browser") are wrong for the server: add a `server` place, shown as "saved 2 minutes ago" with no place words, set by the controller in server mode (an option such as `isServerStorage`), recorded.
6. Autosave in server mode: on by default (`savingPreferences.isAutosaveOn` defaults to `true`), timed by the existing `AutosaveTimer`; `#autosave` already skips a diagram without unsaved changes. Add: when the tab is hidden with unsaved changes and autosave may run, save at once (`diagram-editor.svelte`'s `flushDraftWhenHidden` also calls a new `controller.saveNowIfHidden()` or similar), recorded. A save never runs twice at once (the timer's rule; DM-03.7 builds on it later).
7. `rename(diagramId, name)` is only used by the static diagram list (`diagram-list-state.svelte.ts`); the server's dashboard is DM-01, later. `ServerStorage.rename` loads the document, changes `name`, saves with the remembered revision and returns the summary, or throws `StorageError("failed")` with a message; record the choice.
8. `GET` answers the document as JSON inside the envelope (D9: the value's bytes, without surrounding whitespace). `load` returns those bytes as an `ArrayBuffer`: take them with a JSON parse of the envelope and `JSON.stringify(envelope.document)`, or cut the raw text; either is a document the core reads.

## Code

Files: new `apps/web/src/lib/storage/server-storage.ts` and `server-storage.test.ts`, `storage-adapter.ts` (the two problems), `storage-context.ts` (`createServerAppStorage`), `routes/+layout.svelte`, `lib/features/diagrams/{diagram-storage-controller.svelte.ts, save-places.ts}` and their tests, `lib/features/shell/diagram-editor.svelte`, `lib/i18n/en.ts` if a string changes, new `apps/web/tests/server/diagrams-saving.spec.ts`, this plan's README.

1. `ServerStorage implements StorageAdapter` with an injectable `fetch` (tests pass a fake) and the revision map (fact 2): `list` maps the API's items to `DiagramSummary` (`savedAt` from `updated_at`, `tableCount` from `table_count`); `load` (fact 8, remembers the revision; 404 is `StorageError("not_found")`); `save` (`PUT` with `base_revision` or `POST` for a new one, remembers the answer's revision; 409 `revision_conflict` is `StorageError("conflict")` with the stored revision); `remove` (`DELETE`, forgets the revision); `rename` (fact 7). Every request same-origin with `credentials: "same-origin"`.
2. `server-storage.test.ts` (Vitest, a fake `fetch` that records requests): SV-06.9's adapter half: load then save sends `base_revision` of the loaded revision; a second save sends the revision the first answered; a 409 gives `conflict` and keeps the remembered revision; a thrown `fetch` gives `offline`; a 500 gives `failed`.
3. Controller and editor (facts 5, 6): the `server` save place in server mode; the hidden-tab save; a controller test that autosave sends no save without unsaved changes, and one at once on hide with unsaved changes (the existing controller tests' fakes).
4. `apps/web/tests/server/diagrams-saving.spec.ts` (Playwright on the server build, never run locally): a signed-in user, the online shop document posted with `page.request`, `/d/<id>` opened; an edit is saved by autosave with `base_revision` 1 (watch the `PUT` with `page.waitForRequest`), and no `PUT` is sent while nothing changes; switching the page hidden (`document.dispatchEvent` after setting `visibilityState`, or a second page brought to front) with unsaved changes sends the save at once. Titles start with `SV-06.9`.

## Steps

1. `git pull` on `feat/server-storage`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the SV-06.9 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
