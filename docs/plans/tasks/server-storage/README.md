# server-storage Server storage with autosave (#268, SV-06)

SV-06: the server side of saving. Diagrams are stored per user, with a revision on each, behind a repository port with a SQLite and a PostgreSQL adapter; the API creates, reads, saves, deletes and lists them and keeps their thumbnails; the editor's server build saves through a server storage adapter with the revision it holds, autosaves only with unsaved changes, and handles a revision conflict and a failed save. It covers SV-06.1 to SV-06.14 in `docs/plans/acceptance/07-platform.md`, and SV-07.6 (50 diagram saves at the same time on SQLite), moved here by the archived `server-postgres` plan's D2.

Decision D6 in `docs/plans/04-decisions.md` sets the storage: documents stored as text exactly as the editor sent them, never `jsonb`, with the list fields (name, description, dialect, table count) copied into columns at each save. D7 and `06-data-model.md` (Meta and things outside the document) set the document and what lives beside it. The server so far: `docs/plans/archive/rust-server/` (SV-01), `docs/plans/archive/server-accounts/` (SV-03, SV-04: sessions, `CurrentUser`, the server build of the app and its Playwright harness in `apps/web/tests/server/`) and `docs/plans/archive/server-postgres/` (SV-07: `AppDatabase`, both adapters, `test_database`, the PostgreSQL CI run and `scripts/ci/server-tests-on-both-databases.ts`).

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue server-storage part N from docs/plans/tasks/server-storage/README.md.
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
| Worktree | `worktrees/server-storage` (the only feature worktree) | 2026-12-16 |
| Branch | `feat/server-storage` from `origin/develop` at `9ea0e53`; each part pulls it first | 2026-12-16 |
| Commits | `<type>:[#268] summary` | 2026-12-16 |
| Pull request | #747 (draft; part 7 marks it ready) | 2026-12-16 |
| CI | every part | 2026-12-16 |
| Issues | #268 (SV-06, the feature); part sub-issues #740 to #746 (label `part`) | 2026-12-16 |
| Criteria | SV-06.1 to SV-06.14 and SV-07.6 (tests name them; the adviser ticks them at the fold) | 2026-12-16 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/server-storage`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 32 runs) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1 (the 1 MiB import at about 1,100 to 1,200 ms on a slower runner kind), RL-09.2, SE-04.1, PG-11.2, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and the core's auto layout timing test on macOS. A part that adds or renames a CI job says so in Handoff.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The server's layers (`10-architecture.md`, Server patterns): `features/diagrams/` holds `routes.rs`, `handlers.rs` (thin), `service.rs` (the rules: reading the document with the core, owners, revisions), `repository.rs` (the port), `dto.rs`; SQL only in `infrastructure/db/{sqlite.rs, postgres.rs}`; every port method has both adapters with the same behavior; `AppState` holds `Arc<dyn ...>` ports.
- Never edit an applied migration; add numbered files, the same version and name in `migrations/sqlite/` and `migrations/postgres/`. Times are RFC 3339 text and ids `TEXT` in both, as before.
- Server tests that open a database go through `test_database` (`tests/common/test_database.rs`), so they run on SQLite and on PostgreSQL; a new test file is added to `databaseTestFiles` or `otherTestFiles` in `scripts/ci/server-tests-on-both-databases.ts`, and a test that must stay on SQLite (SV-07.6) to `SQLITE_ONLY_TESTS`.
- API errors are `{"error":{"code","message"}}` through `AppError`; another user's diagram answers exactly as a missing one (404 `not_found`).
- Dependencies pinned `=x.y.z`, only the features needed, `scripts/ci/crate-licenses.ts` passes. The server reads documents with `dbtablesketch-core` built without its `import` feature (D4).
- Test passwords built at run time (CodeQL flags literals). Rust tests name criteria with `// AC: <ID>` above `#[test]` or `#[tokio::test]`; Vitest and Playwright tests name them in the title.
- The app: the editor matches the design preview (`/d/online-shop`); new UI (the conflict dialog, "Not saved") uses the shared components in `apps/web/src/lib/features/canvas-ui/` and `@dbtablesketch/ui`, strings in `lib/i18n/en.ts`, design tokens only. Static mode behaves as before: every change keeps the static build's tests green.
- Playwright tests against the server go in `apps/web/tests/server/<area>-<feature>.spec.ts`, each test on its own fresh server (`server-fixture.ts`). Never run Playwright locally; CI's `server e2e` job runs them.
- Rust: fmt, clippy (`--workspace --all-targets --locked -- -D warnings`), `cargo test -p dbtablesketch-server --locked`, then `cargo clean`. App: the changed package's Vitest and `bun run check`.
- No user-visible change until part 7, which adds the `CHANGELOG.md` line. Never read a file through a path with a glob or `..` outside the worktree. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/server-storage/`.

## Shared result files

- `crates/dbtablesketch-server/migrations/sqlite/` and `migrations/postgres/`: each part that adds a table adds the same numbered migration to both.
- `scripts/ci/server-tests-on-both-databases.ts`: each new server test file is listed there.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-diagrams-table-and-repository.md` | opus | #740 | The `diagrams` table in both migration folders, the `DiagramRepository` port with SQLite and PostgreSQL adapters (create, find, save with a base revision in one statement, delete, list), and repository tests on both databases |
| 2 | `part-02-diagram-api.md` | opus | #741 | `POST`, `GET`, `PUT` and `DELETE` on `/api/diagrams`, the document read with the core, owners and revision conflicts (SV-06.1 to SV-06.5, SV-06.7) |
| 3 | `part-03-diagram-list-and-restart.md` | opus | #742 | `GET /api/diagrams` with the list fields and `is_favorite`, the Rust half of SV-06.8 (a new `AppState` on the same file) and 50 saves at once on SQLite (SV-06.6, SV-06.12, SV-07.6) |
| 4 | `part-04-thumbnails.md` | opus | #743 | The thumbnail upload and read with their limits, deleted with the diagram (SV-06.13, SV-06.14) |
| 5 | `part-05-server-storage-adapter.md` | opus | #744 | The app's `ServerStorage` in the server build, saves with the revision the editor holds, autosave only with unsaved changes and at once when the tab is hidden (SV-06.9) |
| 6 | `part-06-conflicts-and-failed-saves.md` | opus | #745 | The revision conflict choice (Reload, Save as a copy), "Not saved" with the reason and a retry, and the close-tab question, tested against the server (SV-06.10, SV-06.11) |
| 7 | `part-07-round-trip-and-ready.md` | opus | #746 | The Playwright half of SV-06.8 (edit, save, reload), the CHANGELOG line and the pull request ready |

## Status

- [x] Plan drafted 2026-12-16.
- [x] Part 1 Diagrams table and repository (2026-12-16)
- [x] Part 2 Diagram API (SV-06.1 to SV-06.5, SV-06.7) (2026-12-16)
- [x] Part 3 Diagram list and restart (SV-06.6, SV-06.12, SV-07.6) (2026-12-16)
- [x] Part 4 Thumbnails (SV-06.13, SV-06.14) (2026-12-16)
- [x] Part 5 Server storage adapter (SV-06.9) (2026-12-16)
- [x] Part 6 Conflicts and failed saves (SV-06.10, SV-06.11) (2026-12-16)
- [ ] Part 7 Round trip and ready (SV-06.8)

## Decisions

- D1 (2026-12-16, adviser): SV-07.6 (50 saves of different diagrams at the same time on SQLite, through the busy timeout and the one writer connection SV-01 built) is written in part 3, as the archived `server-postgres` plan's D2 says; it stays a SQLite-only test.
- D2 (2026-12-16, adviser): one `diagrams` table, `id` the document's `id` and the primary key across all users, `owner_user_id` referencing `users(id) ON DELETE CASCADE`, `revision` from 1, `document` as text (D6), the list fields as columns, `created_at` and `updated_at`. `POST` with an id that exists for any user answers 409 `diagram_exists`: ids are UUID v7s the editor makes, so this tells nothing useful about another user's diagrams, and a global key keeps the thumbnail and favorite rows simple.
- D3 (2026-12-16, adviser): favorites and thumbnails live in tables of their own (`diagram_favorites`, `diagram_thumbnails`), added in their own migrations by the parts that use them (3 and 4), each deleted with its diagram by `ON DELETE CASCADE`. DM-10 adds the favorite endpoints later; until then `is_favorite` is read from the empty table.
- D4 (2026-12-16, adviser): the server depends on `dbtablesketch-core` with `default-features = false` (no `import`, so no sqlparser) and reads each document with `read_document`: an error is 422 `invalid_document`, a read-only result (a newer `format_version`) is 422 `format_too_new`. The list fields come from the read diagram.
- D5 (2026-12-16, adviser): a save is one conditional statement (`UPDATE ... WHERE id = ? AND owner_user_id = ? AND revision = ?`), so two saves with the same base revision give one 200 and one 409 on both databases without a lock; when it changes no row, a read tells 404 from 409.
- D6 (2026-12-16, part 1): `list` sorts newest first on the read times in Rust (`sort_newest_first` in `infrastructure/db/mod.rs`, the newer id first on a tie), after `ORDER BY updated_at DESC`. Times are RFC 3339 text whose fraction of a second has no fixed length (`10:00:00Z`, `10:00:00.5Z`, `10:00:00.55Z`), so the text alone does not sort in time order; a test covers it.
- D7 (2026-12-16, adviser): `POST` and `PUT` take the document itself as the body, stored as the bytes received; `PUT` takes `base_revision` as a query parameter; `GET` answers `{"revision", "updated_at", "document"}` with the document as raw JSON text, byte for byte the stored one. A `PUT` whose document `id` is not the path's answers 422 `invalid_document`. Reason: SV-06.2's byte-for-byte round trip and SV-06.7's "a body that is not a D7 document" both read the body as the document.

- D8 (2026-12-16, part 2): the diagram routes take bodies up to 32 MiB (`DIAGRAM_BODY_LIMIT_BYTES` in `features/diagrams/routes.rs`, a `DefaultBodyLimit` layer on those routes only); above it 413 `body_too_large`. Measured: the performance suite's 2,000-table diagram (`generateDiagram` with PF-01.5's groups, notes, enums and badges) is 3,575,154 bytes, without them 2,967,012, so 32 MiB leaves about nine times that for wide tables and long notes.
- D9 (2026-12-16, part 2): the stored text is the body exactly as received, but for a leading byte order mark, which the core reads past and the service leaves out, since `GET` could not put a document starting with one into its JSON answer. `GET`'s `document` is a `RawValue`, which holds the JSON value without the whitespace around it (the online shop fixture's trailing newline): the table holds the exact bytes, and the answer holds the value's bytes. The SV-06.2 test checks both.
- D10 (2026-12-16, adviser, changes D1): SV-07.6's test opens its database through `test_database` like the others, so it runs on SQLite (the criterion: the busy timeout and one writer) and on PostgreSQL as well; it is not listed in `SQLITE_ONLY_TESTS`. Reason: a test of 50 saves at once is worth having on both, and the both-databases check needs no exception.
- D11 (2026-12-16, part 3): SV-06.12's seven-table document is a new fixture, `crates/dbtablesketch-server/tests/fixtures/library-seven-tables.dbts.json` (a library: seven tables, three relationships, a description, id `0193b8a0-0000-7000-8000-000000000701`), not the online shop cut down; the test checks it with the core's `read_document` first. Reason: cutting the online shop means removing its groups, notes, layout and relationships that name the other ten tables, which is more to get wrong than seven small tables.
- D12 (2026-12-16, part 4): a thumbnail's `revision` must be one the diagram has had, from 1 to its current revision; above it, 0 or below, missing or not a whole number answers 422 `invalid_fields` with the field `revision` (`thumbnail_revision_invalid`). The checks run in the order of part 4's fact 4 (owner, content type, size, revision), so `DiagramService::save_thumbnail` takes the body as `Result<Bytes, AppError>` and the revision as `Option<i64>` and decides the order itself. A thumbnail body that could not be read for another reason than its size is a 500 (`internal`), not `invalid_document`.

- D13 (2026-12-16, part 5): the storage port keeps no revision. `ServerStorage` remembers the revision of each diagram it loaded or saved (a `Map` by diagram id, `revisionOf(diagramId)` reads it), sends it as `base_revision` and keeps the answer's; a diagram it never loaded or saved is created with `POST`. A failed save (conflict, offline, failed) keeps the remembered revision. `list` does not remember the list's revisions, since they are not the ones the tab opened. Reason: a revision on the port changes every adapter for one of them.
- D14 (2026-12-16, part 5): `StorageProblem` gains `conflict` (409 `revision_conflict`; `StorageError.storedRevision` holds the answer's `revision`) and `offline` (`fetch` threw). Every other failure is `failed` with the server's message, or `messages.serverStorage.unexpectedAnswer` for an answer that is not the API's; 404 is `not_found`; a `POST` answered 409 `diagram_exists` is `failed`. `load` gives the envelope's document as `JSON.stringify(document, null, 2)` plus a newline (the file format's layout, as `diagram-document.ts`), not the raw text cut out. `messages.storageProblems` gained `conflict` (SV-06.10's sentence) and `offline`.
- D15 (2026-12-16, part 5): `ServerStorage.rename` loads the document (remembering its revision), changes `name` with `renameDiagramDocument`, saves it with that revision and returns the summary read from the renamed bytes with `savedAt` from the answer's `updated_at`; any failure is the `StorageError` of the request that failed.
- D16 (2026-12-16, part 5): `SavePlace` stays Save as's three places; the save status takes `SaveStatusPlace = SavePlace | "server"` (`save-places.ts`). The controller option `isServerStorage` (the editor passes `isServerMode`) makes a saved diagram's `savePlace` `server`, which the status shows with no place words ("saved 2 minutes ago", "unsaved changes"); `describeSavePlace("server")` is "on this server" (`messages.saveStatus.onServer`).
- D17 (2026-12-16, part 5): the hidden tab's save is `controller.saveWhenHidden()`, called by the editor's `flushDraftWhenHidden` next to `flushDraft`: in server mode only, when `canAutosave` and `hasUnsavedChanges`, it runs `AutosaveTimer.saveNow()`, which goes through the timer's one-save-at-a-time rule. Static mode is unchanged (its hidden tab leaves the save to the timer; a test covers it).
- D18 (2026-12-16, part 5): the Playwright hidden-tab test clears every pending timer of the page in the same step that sets `visibilityState` to hidden and fires `visibilitychange` (a browser may freeze a hidden tab), so the waiting autosave cannot send the save and the test proves the hide sends it.
- D19 (2026-12-16, part 6): a conflict sets `controller.conflictQuestion` (`{ storedRevision }`) and `isConflictDialogOpen`, and cancels the autosave timer; `canAutosave` is false while the question waits. Closing the dialog (its Close button or Escape) keeps the question: the status reads "not saved" with the conflict sentence as its hint, and Save (or a click on the status) writes nothing, answers `{ ok: false, reason: "storage", problem: "conflict" }` and opens the dialog again. Reload (`reloadStoredVersion`) loads the stored version through the adapter (its revision is remembered) and drops this tab's recovery draft only once it opened; a failed reload shows the editor's failure screen and keeps the draft. Save as a copy (`saveConflictAsCopy` in the commands) is `makeDiagramCopy` ("Copy of <name>", new ids, created with `POST`), then `controller.dropChangesKeptInCopy()` and `openDiagram(copyId, { isLeavingChanges: true })`, which sets the editor's `isLeaveConfirmed` so leaving does not ask; a copy that fails leaves the question waiting.
- D20 (2026-12-16, part 6): the failed save status is `{ kind: "not_saved", place, fileName, reason }`, server mode only (static mode keeps "unsaved changes" and its toasts' wording). It reads "not saved", lowercase like the other status words, with the reason as the status button's `title` (tooltip) and the text in `text-destructive` (`saveProblem` prop of `editor-top-bar.svelte`), not appended to the bar, since the reasons are full sentences. The reason is `controller.storageProblemReason`: the server's own message for `failed`, else `messages.storageProblems[problem]`; Save's toast uses it too.
- D21 (2026-12-16, part 6): in server mode any `offline` or `failed` save (autosave, Save or the hidden tab's) calls `AutosaveTimer.retryLater()` while `canAutosave`, which starts the longest wait (20 s) if none runs, so it is tried again with no new edit; a change still saves after the quiet second. With autosave off only Save tries again.
- D22 (2026-12-16, part 6): the Playwright conflict tests open the diagram in two browser contexts (`pageInAnotherBrowser`, signed in through `/api/auth/sign-in`), since two tabs of one context open the second read-only (PG-08.6). Failed saves are routed with a URL predicate that fails only `PUT`. Part 5's spec helpers moved to `apps/web/tests/server/diagram-steps.ts`, shared by both server diagram specs.

## Handoff

- Done: part 6. Controller (`diagram-storage-controller.svelte.ts`): `conflictQuestion`, `isConflictDialogOpen`, `closeConflictDialog()`, `reloadStoredVersion()`, `dropChangesKeptInCopy()`, `storageProblemReason`, the `not_saved` save status, `#keepStorageProblem` and `#clearStorageProblem` (D19 to D21); `canAutosave` false while the conflict waits. `AutosaveTimer.retryLater()`. `save-places.ts`: the `not_saved` kind, "not saved". New `revision-conflict-dialog.svelte` (props only); `create-diagram-commands.ts`: `reloadStoredVersion`, `saveConflictAsCopy`, `closeConflictQuestion` (also in `diagram-commands.ts`), no toast for a conflict, the server's reason in Save's toast; `openDiagram` takes `{ isLeavingChanges }`. Editor: renders the dialog (`answerConflict` runs one answer at a time), passes `saveProblem` to the top bar. `en.ts`: `saveStatus.notSaved`, `revisionConflict.*`. Tests: 5 controller tests (SV-06.10, SV-06.11, fake server with `POST`, `saveElsewhere` and `failure`), 1 static-mode test, 1 timer test (SV-06.11, fake clock, 20 s), 1 `save-places` test; Playwright `apps/web/tests/server/diagrams-conflicts.spec.ts` (5 tests: Reload, Save as a copy, no answer, 500 with the 20 s retry, closing the tab after a failed save) and the shared `diagram-steps.ts`.
- Checks: `bun run check`; the web package's Vitest (880 passed). No Rust changed. CI on the part's head commit: see the commit's check runs.
- Left: part 7 (the Playwright half of SV-06.8, the CHANGELOG line, the pull request ready). It can reuse `diagram-steps.ts` (`openOnlineShopFromServer`, `renameDiagram`, `storedDiagram`, `pageInAnotherBrowser`). Save as in server mode still offers This device, Browser and Download (part 5's note); the static diagram list is still the one the server build shows (DM-01 later).
- Decisions: D19 to D22.
- Files: `apps/web/src/lib/features/diagrams/{diagram-storage-controller.svelte.ts, diagram-storage-controller.svelte.test.ts, autosave-timer.ts, autosave-timer.test.ts, save-places.ts, save-places.test.ts, create-diagram-commands.ts, diagram-commands.ts, revision-conflict-dialog.svelte}`, `apps/web/src/lib/features/shell/{diagram-editor.svelte, editor-top-bar.svelte}`, `apps/web/src/lib/i18n/en.ts`, `apps/web/tests/server/{diagram-steps.ts, diagrams-saving.spec.ts, diagrams-conflicts.spec.ts}`.
- Open questions: none.
