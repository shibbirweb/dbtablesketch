# version-storage Where tagged versions are kept (#153)

A version is a named copy of a saved diagram that stays until the user deletes it (D23 in `docs/plans/04-decisions.md`). This task stores them, on the server and in the browser, behind one storage port. The dialog, the History panel, the preview and Restore come later, after the owner has seen them in the design preview, so nothing in the app shows versions yet.

It covers VH-01.3, VH-01.5 and VH-02.2, and the storage half of VH-01.4, VH-02.3 and VH-03.3, in `docs/plans/acceptance/02-diagrams-and-storage.md`.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue version-storage part N from docs/plans/tasks/version-storage/README.md.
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
| Worktree | `worktrees/version-storage` | 2026-12-23 |
| Branch | `feat/version-storage` from `origin/develop` at `720deb8a`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#153] summary` | 2026-12-23 |
| Pull request | #907 (draft; part 3 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #153 (VH-01), #154 (VH-02), #155 (VH-03); part sub-issues #908 to #910 under #153 (label `part`) | 2026-12-23 |
| Criteria | VH-01.3, VH-01.5, VH-02.2 in full; the tests of the halves name VH-01.4, VH-02.3 and VH-03.3 (the adviser ticks at the fold) | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/version-storage`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, an apt 403 while installing Playwright. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/import-into-diagram` (imports, the paste, `import-dialog.svelte`, `editor-messages.ts`). Stay out of those files. The laptop has 8 GB of memory: one `cargo` command at a time.
- The server's layers (`10-architecture.md`, Server patterns): handlers parse, call and respond; services hold the rules and know no HTTP status or SQL; ports are `#[async_trait]` traits in `AppState`; SQL only in `infrastructure/db/`, for SQLite and PostgreSQL both; one `AppError` with stable snake case codes; time from the `Clock` port.
- Never edit a migration that exists: add a numbered one in `migrations/sqlite/` and `migrations/postgres/` with the same name.
- `dbtablesketch-core` and both WebAssembly modules stay as they are.
- A stored version is never changed and never read into a log line.
- Rust tests carry `// AC: <id>` directly above the test function; Vitest names the criterion in its title. Never run Playwright locally.
- Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/version-storage/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-versions-in-the-database.md` | opus | #908 | A repository that tags, lists, reads and deletes versions in SQLite and PostgreSQL |
| 2 | `part-02-versions-api.md` | opus | #909 | The four endpoints under `/api/diagrams/{diagram_id}/versions` |
| 3 | `part-03-versions-in-the-web-app.md` | opus | #910 | The storage port's version methods, in the browser and against the server; the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Versions in the database (2026-12-23)
- [x] Part 2 Versions API (2026-12-23)
- [ ] Part 3 Versions in the web app

## Decisions

- D1 (2026-12-23, adviser): only storage now, no screen. Reason: VH-01 to VH-05 put their screens in the design preview first for the owner's look, and storage needs none of them.
- D2 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/version-storage`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D3 (2026-12-23, adviser): versions have a repository port of their own beside `DiagramRepository`. Reason: that trait has nine methods, and a version has rules of its own.
- D4 (2026-12-23, adviser): tagging copies the saved document inside the storage, in the browser as on the server, so the port's `saveVersion` takes no bytes. Reason: a version is always a saved document (VH-01.2), and a copy made in one transaction cannot be of anything else.
- D5 (2026-12-23, adviser): a version keeps its author's id, set to nothing when that account is deleted; the name is read when versions are listed. Reason: today the author is always the owner, whose deletion takes the diagram along, but teams (Phase 3) will have others.
- D6 (2026-12-23, part 1): `diagram_versions` has a second index, on `author_user_id`. Reason: deleting an account looks for the versions its user tagged, as `diagram_favorites_user_id` does for favorites.
- D7 (2026-12-23, adviser): reading one version answers its name, note, revision, time and author with the document. Reason: the preview's bar shows the name and the date (VH-03.1), and one request is enough.
- D8 (2026-12-23, adviser): versions have a port of their own, `VersionStorage`, in place of more methods on `StorageAdapter`. Reason: drafts and file links are classes of their own already, and what only saves diagrams needs no versions.
- D9 (2026-12-23, adviser): the version classes load with the History panel, not with the page. Reason: the first load has 3,149 bytes left.

## Handoff

- Done: parts 1 and 2. Part 1: migration `0008_diagram_versions.sql`, the port `VersionRepository` with both adapters, `AppState.versions`. Part 2: the four endpoints under `/api/diagrams/{diagram_id}/versions` in `features/versions/` (`routes.rs`, `handlers.rs`, `service.rs`, `dto.rs`), the error `invalid_version`, 13 tests in `tests/version_api.rs`, and the four routes in the signed-out list of `tests/guards.rs`. The port's `find_document` is now `find` and answers `StoredVersion` (the list's fields and the document).
- For part 3, the wire:
  - A version is `{ version_id, name, note, revision, created_at, author }`; `note` is `""` without one, `author` is null when that account is gone. The list is a plain array, newest first. Reading one version adds `document`, a JSON value and not text.
  - `POST` takes `{ name, note?, revision }` and answers 201 with the version, its name trimmed.
  - Errors: 422 `invalid_version` with `fields` (`name_required`, `name_too_long`, `note_too_long`), 409 `revision_conflict` with `revision`, 400 `invalid_json` (a missing `revision` too), 413 `body_too_large` over 64 KiB.
  - 404 `not_found` says "No diagram has this id." for tagging and listing, "No version has this id." for reading and deleting one version. The code is the same, so the client tells them apart by the request.
  - Lengths count Unicode code points (`[...text].length`, not `text.length`).
- For part 3, the worktree: it has no WebAssembly modules yet, so `bun run check` stops on two missing modules in `apps/web/src/lib/core/`, and the script tests that build the app fail; run `bun run build:wasm` first, then `cargo clean`. Part 2 ran Prettier, ESLint and `tsc` on the scripts only, and left the full check to CI.
- Changed beside the Code section: `user_id_at` moved from `auth/setup_service.rs` to `auth/clock.rs` as `uuid_v7_at`, since versions make their ids the same way. No plan doc lists the diagram endpoints one by one (D23 in `04-decisions.md` already names the versions paths), so none changed; the error codes are listed at the top of `error.rs`.
- Left: part 3.
- Decisions: D1 to D9 (D8 and D9 are for part 3).
- Files: `crates/dbtablesketch-server/src/features/versions/`, `src/error.rs`, `tests/version_api.rs`.
- Open questions: none.
