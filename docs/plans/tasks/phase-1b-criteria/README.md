# phase-1b-criteria Acceptance criteria for Phase 1b (#650)

Milestone 0.2.0 (Phase 1b, server mode) has 20 features and no acceptance criteria yet. The acceptance README says criteria are written per phase, before the phase starts. This task writes numbered, testable criteria for every Phase 1b feature in `docs/plans/acceptance/`, following its README, and settles the decisions the server needs first: D3's other rows (the server's crates) and D6 (the app database), both in `docs/plans/04-decisions.md`. The two Phase 1b spikes are done: #306 (sqlparser-rs, D3's SQL DDL parsing row) and #307 (WASM sizes, D10 and D11).

The features, from `docs/plans/03-feature-scope.md` (Phase 1b):

- Core: CR-03 Rust core crate, CR-04 WASM build replacing the TypeScript core.
- Server: SV-01 to SV-09 (Axum server, Docker image, first-run setup, accounts, instance settings, server storage, SQLite or PostgreSQL, update check, source link).
- Accounts: AC-01, AC-02.
- Diagrams: DM-01 dashboard, DM-03 save and autosave, DM-05 settings, DM-07 launchpad, DM-08 name and description, DM-10 favorites, DM-11 diagram cards.
- Release and website: DR-05 release build, WS-07 download page; and the landing page's Self-host button and Docker quick start, which the owner moved to the Docker image (2026-12-12; WS-05.2 already waits for it).

The work is seven parts, one area each. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue phase-1b-criteria part N from docs/plans/tasks/phase-1b-criteria/README.md.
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
| Worktree | `worktrees/phase-1b-criteria` (the only feature worktree) | 2026-12-12 |
| Branch | `docs/phase-1b-criteria` from `origin/develop` at `e6c2010`; each part pulls it first | 2026-12-12 |
| Commits | `docs:[#650] summary` | 2026-12-12 |
| Pull request | #658 (draft; part 7 marks it ready) | 2026-12-12 |
| CI | every part | 2026-12-12 |
| Issues | #650 (PLAN-05, the task, milestone 0.2.0, created by the roadmap sync); part sub-issues #651 to #657 (label `part`); the feature issues are listed per part | 2026-12-12 |
| Criteria | written here, none ticked: every new criterion is `- [ ]` | 2026-12-12 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (commits, CI, end report line). This task changes docs only: no CHANGELOG line, nothing in `apps/`, `website/`, `crates/` or `packages/`, and `docs/wiki/` stays as it is.
- Commit only to `docs/phase-1b-criteria`, push only to it, after every commit, with this README's Status and Handoff staged in the commit that ends the part. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 29 runs) before writing that CI is green; RL-09.2 and PF-01.5 are known near-flakes, re-run them once (`gh run rerun <run> --failed`).
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Criteria follow `docs/plans/acceptance/README.md`: a `## <ID> <name>` heading, a `Phase 1b.` line with a plan link, then `- [ ] <ID>.<n> ...` items, each one testable by an automated test that runs in CI (Rust `// AC: <ID>.<n>`, Vitest or Playwright `test("<ID>.<n> ...")`). One behavior per criterion; say what a test can check (a status code, a file, a count, a message), not a feeling. IDs never change; new numbers only.
- Write only the Phase 1b part of a feature. Where the inventory line names something a later phase brings (sharing, teams, AI, real-time, version history), leave it out and add one line under the criteria: `Later: <what> (<phase>, <feature ID>).` Never add plans, tiers or limits that gate a feature (AGENTS.md: all features free; optional limits are admin settings, off by default).
- Self-host means the Docker image with every feature (owner, 2026-12-12). Never describe the GitHub Pages copy as a way to self-host.
- Where the design preview (`/d/online-shop`) shows a behavior, the criterion matches it; for pages the preview does not have (the dashboard, setup, sign-in), follow `11-ui-architecture.md` and the app's existing components.
- A decision the part has to make: take the recommended option, record it in Decisions with its reason, and keep going (owner, 2026-12-11). Plan changes go into the relevant `docs/plans/` doc in the same part (`04-decisions.md`, `03-feature-scope.md`, `10-architecture.md`).
- Human-readable names, no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/phase-1b-criteria/`. Before committing run `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` (both must pass) and `bun scripts/ci/no-em-dash.ts`.

## Shared result files

None beyond the acceptance files and the decision docs each part names. Handoff carries the criteria count each part added, so part 7 can check the totals.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-rust-core-and-wasm.md` | opus | #651 | CR-03 and CR-04 criteria in `07-platform.md`, from D3, D4, D10, D11 and the two spikes' recommendations |
| 2 | `part-02-server-and-accounts.md` | opus | #652 | SV-01 to SV-04 criteria in `07-platform.md`; D3's other rows decided |
| 3 | `part-03-server-settings-and-storage.md` | opus | #653 | SV-05 to SV-09 criteria in `07-platform.md`; D6 decided |
| 4 | `part-04-accounts-and-diagram-settings.md` | opus | #654 | AC-01, AC-02, DM-03, DM-05, DM-08 criteria in `02-diagrams-and-storage.md` |
| 5 | `part-05-dashboard-and-launchpad.md` | opus | #655 | DM-01, DM-07, DM-10, DM-11 criteria in `02-diagrams-and-storage.md` |
| 6 | `part-06-release-build-and-download.md` | opus | #656 | DR-05 and WS-07 criteria and the landing page's Self-host criterion in `08-distribution-website.md` |
| 7 | `part-07-status-and-checks.md` | sonnet | #657 | The status table rows and counts in `acceptance/README.md`, the checks, the pull request description, ready |

## Status

- [x] Plan drafted 2026-12-12.
- [x] Part 1 CR-03 and CR-04 (2026-12-12: CR-03.1 to CR-03.13, CR-04.1 to CR-04.12)
- [x] Part 2 SV-01 to SV-04 and D3 (2026-12-12: SV-01.1 to SV-01.12, SV-02.1 to SV-02.9, SV-03.1 to SV-03.6, SV-04.1 to SV-04.14)
- [x] Part 3 SV-05 to SV-09 and D6 (2026-12-12: SV-05.1 to SV-05.8, SV-06.1 to SV-06.11, SV-07.1 to SV-07.8, SV-08.1 to SV-08.8, SV-09.1 to SV-09.3, and SV-04.15)
- [x] Part 4 AC-01, AC-02, DM-03, DM-05, DM-08 (2026-12-12: DM-03.1 to DM-03.7, DM-05.1 to DM-05.7, DM-08.1 to DM-08.5, AC-01.1 to AC-01.8, AC-02.1 to AC-02.5)
- [x] Part 5 DM-01, DM-07, DM-10, DM-11 (2026-12-12: DM-01.1 to DM-01.8, DM-07.1 to DM-07.6, DM-10.1 to DM-10.4, DM-11.1 to DM-11.5, and SV-06.12 to SV-06.14)
- [x] Part 6 DR-05, WS-07 and Self-host (2026-12-12: DR-05.1 to DR-05.9, WS-07.1 to WS-07.8, WS-02.4)
- [ ] Part 7 Status table, counts, ready

## Decisions

- D1 (2026-12-12, adviser): a planning task PLAN-05 (#650) in `scripts/roadmap/config.ts`, created by the roadmap sync, as PLAN-04 was for Phase 0 and Phase 1 criteria. Reason: the commits need an issue, and task issues live in the sync's config.
- D2 (2026-12-12, adviser): one area per part, the server split in two (SV-01 to SV-04 with D3, SV-05 to SV-09 with D6). Reason: each part writes about 4 to 8 features' criteria, small enough for one session; the decisions sit with the features that need them.
- D3 (2026-12-12, adviser): parts 1 to 6 on Opus, part 7 on Sonnet. Reason: writing testable criteria and deciding crates is judgment; part 7 is counting and checks with exact steps.
- D4 (2026-12-12, adviser): later-phase pieces of a Phase 1b feature get a `Later:` line, not criteria. Reason: criteria for Phase 2 to 4 work would sit unticked through 0.2.0 and block its acceptance; the line keeps them on record.
- D5 (2026-12-12, part 1): the TypeScript core leaves the app build in CR-04 and stays in the repository only as the test reference (conformance suite, fixture comparisons), with no new features (CR-04.12, `09-core-interface.md`, Temporary TypeScript core). Reason: the app runs one core, while the Rust core still needs a reference to equal, which the fixture comparisons of CR-03 and CR-04.4 use.
- D6 (2026-12-12, part 1): CR-02.2, CR-05.2, PF-03.1 and PF-03.2 stay as they are (ticked, Phase 1); CR-04.3, CR-04.9 and CR-04.10 prove them again on the WASM core, and CR-04's intro line says so. Reason: rewording a ticked Phase 1 criterion would untick a finished Phase 1 feature for work that belongs to Phase 1b.
- D7 (2026-12-12, part 1): each part adds its own features' rows to the status table in `acceptance/README.md` (status `Not started`) and updates the status line counts, since `bun scripts/acceptance.ts` fails while a section has no row. Part 7 checks the rows and totals and rewrites the line under the Status heading. Reason: every part must pass that check before it commits.
- D8 (2026-12-12, part 1): two criteria beyond the Code list, both from the plan docs: CR-03.13 (protocol types generated with `ts-rs`, `09-core-interface.md`, Pieces) and CR-04.8 (the import worker's time limit, D3's spike #306 paragraph). Reason: both are decided behavior of CR-03 and CR-04 with no other criterion.
- D9 (2026-12-12, part 2): sessions are our own `sessions` table through SQLx, the cookie holding a random 32-byte token and the table only its SHA-256 hash; idle expiry 30 days, renewed at most once a day; sign out everywhere is taken (SV-04.8, SV-04.9; D3 Sessions row). Reason: one repository port for SQLite and PostgreSQL with no session crate's own schema, a leaked database holds no usable token, and sign out everywhere is one delete.
- D10 (2026-12-12, part 2): the setup token is optional: when `DBTABLESKETCH_SETUP_TOKEN` is set setup requires it, when not the server logs a warning while no user exists (SV-03.6). Reason: a local `docker run` should open setup at once (SV-02.6); an operator who exposes the instance before setup sets the token.
- D11 (2026-12-12, part 2): the sign-in rate limit counts failures per email with client address (5 in 15 minutes) and per client address (20), in memory, so it resets on restart; `X-Forwarded-For` only with `DBTABLESKETCH_TRUST_PROXY=true` (SV-04.11, SV-04.12). Reason: a limit per email alone lets anyone lock the admin out; a crate waits for the REST API's limits (Phase 4).
- D12 (2026-12-12, part 2): passwords take 12 to 128 characters with no character class rules, one rule for setup, sign-up and password change (SV-04.10). Reason: length is what current password guidance weighs (verify: NIST SP 800-63B); the upper bound keeps argon2 input small.
- D13 (2026-12-12, part 2): the `/login` page and sign-in belong to SV-04 (`11-ui-architecture.md`, Routes, lists `/login` under SV-03 and SV-04); AC-01 (part 4) covers sign-up, profile and managing an account and refers to SV-04 for signing in and SV-04.10 for passwords. Reason: one owner per behavior, as the part file asked.
- D14 (2026-12-12, part 2): Docker details: a `dbtablesketch healthcheck` subcommand so the image needs no shell or curl; the binary listens on `127.0.0.1:8080` by default and the image on `0.0.0.0:8080`; arm64 is built only for releases, on an arm64 runner; the image size budget is set from the first real image plus about 10% (SV-02.5, SV-01.1, SV-02.4, SV-02.7, SV-02.9). Reason: a minimal image, a binary that is not reachable from the network before setup unless asked, fast pull request builds, and a budget like CR-04.10's instead of a guessed number.
- D15 (2026-12-12, part 2): D3's image and PDF row now says the browser renders images and the docs PDF, as `09-core-interface.md` (`render.get`) already plans; D3 gained Sessions, Sign-in rate limit and Command line, settings and logs rows; `10-architecture.md`'s server tree names the `healthcheck` subcommand and the auth folder's rate limit. Reason: D3 had to match the plan docs and name every crate the SV criteria rely on.
- D16 (2026-12-12, part 3): D6 decided: SQLite by default and PostgreSQL optional, both in Phase 1b, picked by `DBTABLESKETCH_DATABASE_URL`; one migrations folder per database with the same versions (SV-07.4); CI runs the server tests a second time on a PostgreSQL service container (oldest supported major, 15, verify); switching databases moves no data; `03-feature-scope.md` Phase 3 no longer lists PostgreSQL. Reason: the adviser's recommendation; a second database is harder to add once instances hold data.
- D17 (2026-12-12, part 3): SMTP moves to Phase 3 with invites, notifications and password reset by email (D6 Email, `03-feature-scope.md`, inventory SV-05 line); Phase 1b gets an operator command `dbtablesketch reset-password` as SV-04.15 (a new number on part 2's feature). Reason: no Phase 1b feature needs to send mail, and a forgotten password still needs a way back.
- D18 (2026-12-12, part 3): no limit settings in Phase 1b; one request body safety bound `DBTABLESKETCH_MAX_DIAGRAM_BYTES` (64 MiB, 413, SV-05.8), not a feature limit. Reason: AGENTS.md (all features free, limits optional and off); the server still needs a body bound, and 64 MiB is far above PF-01's largest diagram.
- D19 (2026-12-12, part 3): instance settings (sign-up, update check mode) live in the app database and change at run time on `/settings/instance`; public sign-up is off on a new instance; `GET /api/instance/public` gives signed-out pages only `sign_up_open` and `source_url`. Reason: a self-hosted instance starts closed; startup settings stay in SV-01.5's sources.
- D20 (2026-12-12, part 3): saves are conditional on the revision: a stale `base_revision` answers 409 `revision_conflict` and the editor offers Reload or Save as a copy (SV-06.4, SV-06.10); documents are stored as text exactly as sent (byte for byte round trip), created under the document's own `id` (409 `diagram_exists` when taken); another user's diagram answers 404, as a missing one. Reason: two tabs never silently overwrite each other, and the server never rewrites a document it cannot fully read.
- D21 (2026-12-12, part 3): update check: the releases list endpoint (beta installs need pre-releases, which `releases/latest` leaves out), the install method from `DBTABLESKETCH_INSTALL_METHOD=docker` set in the image, development builds make no request. Source link: the tag for a release, the full commit otherwise, also in the footer of the dashboard, `/login` and `/setup`, and `DBTABLESKETCH_SOURCE_URL` for modified builds (SV-09.3). Reason: the AGPL offer must reach every network user, signed in or not, and a modified build must point to its own source.
- D22 (2026-12-12, part 4): server autosave is timed as static mode's PG-17.1: about a second after editing stops and at least every `autosave_seconds` while editing goes on, 20 by default, with 20 seconds, 1 minute or 5 minutes in Diagram settings (DM-03.3, DM-05.6; `06-data-model.md` Settings, `09-core-interface.md` ServerStorage, inventory DM-03 line). Reason: the two modes feel alike and less work is lost than with 300 seconds.
- D23 (2026-12-12, part 4): autosave off is `autosave_seconds: null`, from the next `format_version`; its upgrade step turns an older file's `null` into 20, and static mode ignores the field (PG-17.2 keeps the File menu switch) (DM-03.4, DM-03.5). Reason: every existing file holds `null`, which no app could set, and the schema's minimum of 1 leaves no other value for off; without the upgrade every uploaded file would open with autosave off.
- D24 (2026-12-12, part 4): no URL slug: a diagram's URL is `/d/<id>`, so renaming never breaks a link (DM-05.7; inventory DM-05 line reworded). Reason: the routes and D7 already use UUIDv7 ids, and a slug adds a redirect table for no gain.
- D25 (2026-12-12, part 4): Diagram settings gains description, default table color, default column type and comments collapsed in both modes, autosave only in server mode; comments collapsed sets how View > Show comments (CO-12.3) starts when a diagram opens, overriding the remembered choice only when on (DM-05.1, DM-05.5; `11-ui-architecture.md` Dialogs and flows). Reason: they are document settings the shared dialog edits; the default keeps Phase 1 behavior.
- D26 (2026-12-12, part 4): sign-up is the public page `/sign-up`, so SV-04.14 now lets `/sign-up` through and the routes table lists it; new users get the role `member`; a 409 `email_taken` (one account per email, compared without case) counts toward SV-04.11's per address limit (AC-01.1, AC-01.3, AC-01.4). Reason: SV-05.6 already names a sign-up page; with no email checks in Phase 1b, sign-up must say an email is taken, and the limit keeps it from listing accounts.
- D27 (2026-12-12, part 4): account changes: a wrong `current_password` answers 422 `wrong_password` and counts as a failed sign-in (AC-01.7); deleting an account needs the password and the email typed out (AC-02.1, AC-02.2); the instance admin cannot delete their account (409 `last_admin`, AC-02.5). Reason: a stolen session alone cannot change the email or delete the account; Phase 1b has one admin and no user management, so deleting it would leave the instance without one.
- D28 (2026-12-12, part 4): the dashboard's Edit dialog saves name and description by loading the document, changing it through the core and saving it with SV-06.3, so there is no endpoint that edits a document's fields (DM-08.1, DM-08.2). Reason: the server stores documents exactly as sent (D20) and never rewrites one itself.
- D29 (2026-12-12, part 5): the list fields the cards need are a new criterion, SV-06.12 (`description`, `created_at`, `table_count`, `thumbnail_revision`, `is_favorite`), not a rewording of SV-06.6; the server reads them from the document with the Rust core at every save and keeps them next to it (`06-data-model.md`). Reason: SV-06.6 stays as part 3 wrote it, and the list never loads whole documents.
- D30 (2026-12-12, part 5): thumbnails are rendered by the browser after a save (a WebP at most 640 by 400 pixels through the image export, at most once every 60 seconds plus the last save before leaving the editor) and uploaded on their own with the revision they show (SV-06.13: at most 256 KiB, 415, 413, 409 `thumbnail_outdated` for an older revision); the server stores one per diagram and serves it (SV-06.14); without one the card shows a placeholder with the dialect and table count (DM-01.6, DM-01.7). Reason: D3 has the browser render images; a separate upload after the save request can never block or fail a save, and the revision check keeps a slow upload from replacing a newer image.
- D31 (2026-12-12, part 5): the dashboard is not paged in Phase 1b: one list request, a virtualized grid (fewer than 60 cards in the DOM at 500 diagrams) and thumbnails loaded only for cards in view and the next row (DM-01.8). Reason: counts, as PF-01.3 uses, are testable in CI without timing flakes, and 500 list rows without documents are a small response.
- D32 (2026-12-12, part 5): the launchpad (DM-07) is the dashboard's New diagram flow, not a screen in the editor: name, dialect and start Empty, Import SQL (the editor opens with IM-01's dialog) or Open a file (`.dbts.json`, a new id when its `id` is taken); the diagram is created on the server before the editor opens, and an empty diagram shows CV-24.1's card. Templates are Phase 5 (TP-01), so a Later line. Static mode keeps DB-01.1 and PG-09.1. `11-ui-architecture.md` (routes, New diagram row) and the inventory's DM-07 line say so. Reason: no duplicate of CV-24's card, and a reload or a closed tab never loses a just-created diagram.
- D33 (2026-12-12, part 5): favorites are `PUT` and `DELETE /api/diagrams/{diagram_id}/favorite` (204, safe to repeat, 404 for another user's diagram), shown through the list's `is_favorite`; the dashboard switches between All diagrams and Favorites with `/?view=favorites` in the URL; favorite rows go with their diagram and their user (DM-10.1 to DM-10.4). Reason: per user on the server as the part file asked, and the URL keeps the view across reloads with no extra setting.
- D34 (2026-12-12, part 5): the card's menu is Open, Open in a new tab, Edit, Make a copy and Delete (DM-11.3); Make a copy on the server build, from the card or from File > Make a copy in the editor, creates a new server diagram as DM-04.1 does (DM-11.4); times are relative up to 6 days and then a date, with the exact time in a tooltip (DM-11.2). Reason: the inventory's DM-04 line puts Make a copy in the card's menu, and DM-04.1 alone only covered a local copy.
- D35 (2026-12-12, part 6): release binaries for five targets, Linux `x86_64` and `aarch64` musl (static), macOS `aarch64` and `x86_64`, Windows `x86_64`, as `dbtablesketch-<version>-<target>.tar.gz` (`.zip` for Windows) with `LICENSE` and `README.md`; each smoke-tested on a runner of its own OS and architecture (macOS `x86_64` needs an Intel runner, label verify) before anything is published (DR-05.1, DR-05.2). Reason: the adviser's recommended targets; native runners test what users run, and musl gives one Linux binary for every distribution.
- D36 (2026-12-12, part 6): no code signing in Phase 1b; `SHA256SUMS` plus GitHub build provenance attestations for every archive and the image, checked by a verify job (DR-05.4, DR-05.5); signing and notarization get a Later line with the extra install channels before 1.0. Reason: the adviser's recommendation; checksums and attestations cost no certificates and are testable in CI.
- D37 (2026-12-12, part 6): `release.yml` attaches a `release-manifest.json` written by the same script that names the assets, and the site builds `/download/` from it and the release's asset list, failing on a name or hash the release lacks; no `/download/` page and no link to it exist until a release has a manifest; after the upload `release.yml` starts `website.yml` (DR-05.6, WS-07.1, WS-07.6, WS-02.4; `07-site.md` Download page and Deploys, `08-releases.md` workflows table). Reason: the page lists only what exists, from one source, and the beta `0.1.0-beta.1` (no binaries) never gets an empty page.
- D38 (2026-12-12, part 6): until a stable release exists `/download/` shows the newest pre-release labeled Beta with the `beta` tag, then the newest stable with `latest`; `/next/download/` comes with WS-04 (Later line) (WS-07.2). Reason: the adviser's recommendation; versioned docs are a later phase, and before 1.0 every release is a beta.
- D39 (2026-12-12, part 6): one new criterion WS-02.4 carries the Self-host button and the quick start's Docker and Binaries tabs; WS-02.1 is not reworded (its 0.1.0 clause already says no Self-host until the image ships). Its Phase 1b note sits inside the criterion text, since a line starting with "Phase" would change WS-02's phase in `scripts/acceptance.ts`. Reason: the Code section asked for one criterion, and a reword would untick WS-02.1.
- D40 (2026-12-12, adviser): part 6's WS-02.4 (Self-host button and the quick start's Docker and Binaries tabs) moves to WS-07 as WS-07.9. Reason: WS-02 is a Phase 1 feature with all 3 criteria ticked and is Accepted at `0.1.0-beta.1` (owner, 2026-12-11: accept after the beta); a Phase 1b criterion in it would block that, and the button belongs with the download page it opens.
- D41 (2026-12-12, adviser): the server build's append into another diagram (DM-04.2's server side, found missing by part 5) is DM-11.6, not a DM-04 criterion. Reason: DM-04 is a finished Phase 1 feature; DM-11 owns the server card's Make a copy (DM-11.4).

## Handoff

- Done: parts 1 to 6. Part 6: `docs/plans/acceptance/08-distribution-website.md` has `## DR-05 Release build` (DR-05.1 to DR-05.9) between DR-04 and DR-06, `## WS-07 Download page` (WS-07.1 to WS-07.8) between WS-06 and WS-10, and WS-02.4 (Self-host button, Docker and Binaries tabs), all unticked, with Later lines (code signing and other channels before 1.0, `/next/download/` with WS-04, the self-hosting docs link with WS-03.4). `acceptance/README.md` has the DR-05 and WS-07 rows (`Phase 1b`, `Not started`), WS-02's row at 4 criteria, and the status line reads 0 / 175 features, 352 / 536 criteria. `07-site.md` gained a Download page paragraph and a Deploys line; `08-releases.md`'s `release.yml` row names the targets, manifest, attestations and the website rebuild.
- Left: part 7. It also updates the sentence under the status line, which still names only Phase 0 and Phase 1. Note for the adviser: WS-02 (with WS-02.4) and WS-05 (with WS-05.2) are Phase 1 features holding a Phase 1b criterion, so neither can be Accepted at `0.1.0-beta.1`. Not covered by any criterion yet: DM-04.2 (append into another diagram) on the server build; DM-11.4 covers only the copy into a new diagram.
- Decisions: D1 to D4 (plan), D5 to D8 (part 1), D9 to D15 (part 2), D16 to D21 (part 3), D22 to D28 (part 4), D29 to D34 (part 5), D35 to D39 (part 6).
- Criteria added: part 1, 25 (CR-03: 13, CR-04: 12); part 2, 41 (SV-01: 12, SV-02: 9, SV-03: 6, SV-04: 14); part 3, 39 (SV-04: 1, SV-05: 8, SV-06: 11, SV-07: 8, SV-08: 8, SV-09: 3); part 4, 32 (DM-03: 7, DM-05: 7, DM-08: 5, AC-01: 8, AC-02: 5); part 5, 26 (DM-01: 8, DM-07: 6, DM-10: 4, DM-11: 5, SV-06: 3); part 6, 18 (DR-05: 9, WS-07: 8, WS-02: 1). Total 181 new criteria, 518 to 536 in part 6.
- Files: part 6 changed `docs/plans/acceptance/08-distribution-website.md`, `docs/plans/acceptance/README.md`, `docs/plans/07-site.md`, `docs/plans/08-releases.md`, this README.
- Pull request: #658 (draft).
- Open questions: none.
