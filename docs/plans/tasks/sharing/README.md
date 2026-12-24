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
- Sizes on `develop` (gzip): first load 209,042 of 210,000, so every new screen and its words load when first shown; all JavaScript 591,708 of 600,000. The Docker image has about 1,500,000 bytes of room. Write them in Handoff after every part.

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
- [ ] Part 3 The shared view
- [ ] Part 4 Share and Manage access
- [ ] Part 5 Embeds
- [ ] Part 6 Links and images
- [ ] Part 7 Shared history and the whole

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/sharing`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): new screens go into the design preview and the app in one task, without waiting for a look (owner, 2026-12-24; the owner may change what they look like). Reason: the owner's answer.
- D3 (2026-12-24, adviser): the static build shows no Share button in this task: its only entry, the snapshot link, comes with PG-07. Reason: only what works today is shown.
- D4 (2026-12-24, adviser): a page of a share id is answered as the app's page with status 200 and says itself that the diagram is not shared; only the API answers 404. Reason: the page cannot give away whether an id exists, and the app's own pages work this way.
- D5 (2026-12-24, part 1): the diagram list answers `share_id` beside `visibility`, as SH-01.1 says, where part 1's Code section named only `visibility`. Reason: the criterion wins, and only the owner reads the list.
- D6 (2026-12-24, part 2): one shared version answers `version_id`, `name` and `created_at` beside its `document`, as the owner's request does without its private fields. Reason: the page needs the name and date without reading the whole list.
- D7 (2026-12-24, part 2): the framing headers go on every path outside `/api/`, refusals and redirects too; API answers get none. Reason: SH-03.3 names pages, and the health check stays as it was.

## Handoff

- Done: parts 1 and 2, the whole server side.
  - Part 1: `features/sharing/` with `PUT /api/diagrams/{id}/visibility`, `POST /api/diagrams/{id}/share-link` and `GET /api/shared/{share_id}`.
  - Part 2: migration `0010_diagram_share_images.sql`; `PUT /api/diagrams/{id}/share-image?revision=<n>`, `GET /api/shared/{share_id}/image.png`, `GET /api/shared/{share_id}/versions` and `.../versions/{version_id}`; `/s/` and `/embed/` open signed out; the framing and robots headers (`send_framing_and_robots_headers` in `routes.rs`). Tests: `tests/share_image.rs` (SH-04.2's requests, SH-04.3, SH-01.8's image), `tests/shared_versions.rs` (VH-06.2), `tests/shared_page_headers.rs` (SH-01.7, SH-03.3).
- Checked locally for part 2: every server test on SQLite, and the sharing, migration, thumbnail, version repository and account deletion tests on PostgreSQL 17. CI on the head commit: read its check runs.
- Checked by the adviser on 2026-12-24: every check on `002a9152` (part 1) and on `ebf7775f` (part 2) passed.
- Left: parts 3 to 7. SH-02.4's dialog waits for part 4, SH-04.2's drawing and sending for part 6.
- All answers and error codes: `docs/plans/09-core-interface.md`, Sharing.
- For part 3 (the shared view):
  - `/s/<anything>` and `/embed/<anything>` answer the app's page with 200, also `/s/<id>/docs` and `/s/<id>/versions/<id>`; the page says itself when `GET /api/shared/{share_id}` answers 404 (D4). Before the first user exists they still go to `/setup`.
  - `ETag`s: the diagram `W/"<revision>"`, the image `"<SHA-256>"`, a version `W/"<version id>"`; the version list has none. All send `Cache-Control: no-cache`.
- For part 5: any site can frame every path that starts with `/embed/`, so nothing but the embed may ever show there.
- For parts 4 and 6: going private **and New link** delete the share image, so the editor sends it again after New link too, not only after a save and after going public. An upload for a private diagram answers 409 `diagram_private`; a `revision` the diagram has not had 422 `invalid_fields`.
- For part 7: a missing version, a wrong share id and a private diagram all answer the one 404.
- For every part: `tests/common/sharing_server.rs` (`SharingServer`) is the server with an owner, a member and the library diagram; use it for new sharing tests, and add each new test file to `databaseTestFiles`. `ShareId` hides itself in `Debug`, and the request log writes `***` for the id after the `SHARE_ID_PATH_PREFIXES` (`features/sharing/routes.rs`).
- Decisions: D1 to D7.
- Files: `crates/dbtablesketch-server/` (`src/features/sharing/`, `src/features/diagrams/`, `src/infrastructure/db/`, `src/error.rs`, `src/logging.rs`, `src/routes.rs`, `migrations/`, `tests/`), `docs/plans/09-core-interface.md` (Persistence, Sharing), `scripts/ci/server-tests-on-both-databases.ts`.
- Sizes: no web code changed, so first load and all JavaScript are as in Rules.
- Local checks: in this worktree `bun run check` stops at the web typecheck until `bun run build:wasm` has run in `apps/web` (the WASM modules are generated and not built here); CI builds them.
- Changelog: no line yet, nobody can see this before part 4.
- Open questions: none.
