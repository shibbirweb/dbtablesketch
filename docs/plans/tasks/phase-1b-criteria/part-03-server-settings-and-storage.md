# Part 3: SV-05 to SV-09 and D6

## Goal

`docs/plans/acceptance/07-platform.md` has SV-05 (instance settings), SV-06 (server storage with autosave), SV-07 (SQLite by default, PostgreSQL optional), SV-08 (update check) and SV-09 (source code link) with numbered, testable Phase 1b criteria, and D6 (app database) in `docs/plans/04-decisions.md` is decided, with `03-feature-scope.md` made consistent with it.

## Read first

- `README.md` (rules, D1 to D15) and the Handoff (part 2's notes for this part).
- `docs/plans/acceptance/07-platform.md`: `## SV-01` to `## SV-04` (the style and what they already cover: settings in `--help` and `config.example.toml`, `DBTABLESKETCH_PUBLIC_URL`, sessions).
- `docs/plans/acceptance/README.md` lines 95 to 130 (status rows; add yours and update the counts line).
- `docs/plans/02-feature-inventory.md` lines 636 to 645 (SV-01 to SV-09).
- `docs/plans/04-decisions.md`: D3 (as part 2 left it), D6 (grep `## D6`), D7 (one JSON document per diagram, `format_version`), D10 (server mode lines).
- `docs/plans/03-feature-scope.md` lines 99 to 150 (Phase 1b and Phase 3: Phase 3 lists "Postgres as optional app database" and "Email: invites, notifications (SMTP settings)", while SV-07 and SV-05's SMTP sit in Phase 1b).
- `docs/plans/08-releases.md` lines 125 to 145 (the update check: modes, the GitHub Releases request, cache, channels, the message when GitHub cannot be reached).
- `docs/plans/06-data-model.md`: only the storage and revision lines (grep `revision`, `server`).
- `docs/plans/11-ui-architecture.md` lines 75 to 90 (routes, `/settings/...`) and line 550 (Help > About, version, channel, source link).
- `docs/plans/acceptance/02-diagrams-and-storage.md`: `## PG-17` (static mode autosave: the behavior server autosave should match) and `## PG-08`.

## Known facts

- (2026-12-12, adviser) Boundaries with other parts: DM-03 (part 4) is the Save button and autosave in the editor UI, with its interval in DM-05's settings; SV-06 is the server side: storing diagrams, the API the editor saves through, revisions or conflict handling, and what happens when two tabs save. Write SV-06 so DM-03 can point to it.
- (2026-12-12, adviser) All features free (AGENTS.md): optional limits are admin instance settings, off by default; a limit never hides a feature. SV-05's limits, if any are named, must default to off; recommend which ones (for example a maximum diagram size or diagrams per user) or none for Phase 1b, and record it.
- (2026-12-12, adviser) Email in Phase 1b: SV-05 names SMTP. Something in Phase 1b must need email for SMTP to be worth criteria now (for example password reset in AC-01, part 4). Decide whether SMTP is Phase 1b (and what sends mail) or moves with invites and notifications to Phase 3; record it and make `03-feature-scope.md` and the inventory agree.
- (2026-12-12, adviser) D6's recommendation: SQLite by default, PostgreSQL optional, both through SQLx (part 2 decided SQLx in D3). If PostgreSQL stays in Phase 1b, both databases need the same migrations and the server's tests run on both in CI (a PostgreSQL service container); if it moves to Phase 3, SV-07 keeps only SQLite and a Later line. Recommended: keep both in Phase 1b, since retrofitting a second database after data exists is harder, and fix `03-feature-scope.md` Phase 3's line.
- (2026-12-12, adviser) SV-08 is decided in detail in `08-releases.md`; SV-09 is required by the AGPL (a network user must be offered the source): the link must point to the exact version's source.

## Code

Files: `docs/plans/acceptance/07-platform.md`, `docs/plans/acceptance/README.md` (status rows for SV-05 to SV-09, counts line), `docs/plans/04-decisions.md` (D6), `docs/plans/03-feature-scope.md` and `docs/plans/02-feature-inventory.md` where a decision here moves something, this plan's README.

1. D6: a decided Status line (2026-12-12) with the reasons, the configuration that picks the database (a URL setting named like part 2's settings), migrations per database (`migrations/sqlite`, `migrations/postgres`, `10-architecture.md`), and how CI covers both.
2. `## SV-05 Instance settings`: who can change them (the instance admin from SV-03), where (`/settings/instance`), that they persist across restarts, the public sign-up toggle (default, and what a visitor sees when it is off), the limits decision, SMTP if it stays (settings, a send-test-mail button, secrets never returned by the API), and that an admin-only API rejects other users (403).
3. `## SV-06 Server storage with autosave`: create, open, save and delete a diagram through the API, stored as the D7 document; the saved document equals what the editor holds (a round trip); a save from an older revision is refused or merged (decide; recommended: refused with a 409 and the editor offers to reload or save a copy) so two tabs never silently overwrite; autosave sends the document on the interval DM-03 sets and on leaving the page, and an autosave failure is shown; a user sees and opens only their own diagrams in Phase 1b (sharing is Phase 2: a Later line); diagrams survive a server restart.
4. `## SV-07 SQLite by default, PostgreSQL optional`: a fresh start creates and migrates a SQLite file in the data folder with no configuration; a PostgreSQL URL setting uses PostgreSQL instead; migrations run at start and are tested on both; the server's API tests run on both in CI; switching databases does not migrate data (say so, or add an export and import path if you decide it).
5. `## SV-08 Update check`, from `08-releases.md`: modes `off` (default, no outgoing request: a test proves no request), `manual`, `daily`; one unauthenticated GitHub Releases request cached 24 hours; channel rules (stable installs see stables, beta installs the newer of beta and stable); what the admin sees (version, date, notes, the upgrade command for Docker or the binary); "Could not check for updates" with no retry loop; only the admin sees it.
6. `## SV-09 Source code link`: the app footer or Help > About links to the source of the running version (the tag for a release, the commit for a development build); in server and static mode; a test checks the link's target.
7. Add the five status rows and update the counts line. Checks: `bun scripts/acceptance.ts`, `bun scripts/roadmap/plan.ts --check`, `bun scripts/ci/no-em-dash.ts`, and the docs job's link check (`scripts/ci/links.ts`; part 2 learned that inline code in a heading changes its anchor).

## Steps

1. `git pull` on `docs/phase-1b-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#650] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When `07-platform.md` has SV-05 to SV-09 with unticked, numbered criteria, D6 has a decided Status line, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs.

- Tick this part in README Status and rewrite README Handoff (criteria added, by ID).
