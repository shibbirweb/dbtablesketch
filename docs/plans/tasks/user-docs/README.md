# user-docs User docs of what works today (#281)

The owner asked on 2026-12-25 for the documentation of what is done so far; this replaces the rule that `docs/wiki/` waits for 1.0.0. Today's pages are from November and wrong in places (`getting-started.md` says that nothing is saved). It covers most of WS-03.4 in `docs/plans/acceptance/08-distribution-website.md`, which is ticked at 1.0.0 only.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue user-docs part N from docs/plans/tasks/user-docs/README.md.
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
| Worktree | `worktrees/user-docs` | 2026-12-25 |
| Branch | `docs/user-docs` from `origin/develop` at `eec94cc6`; each part pulls it first | 2026-12-25 |
| Commits | `<type>:[#281] summary` | 2026-12-25 |
| Pull request | #1048 (draft; part 7 marks it ready) | 2026-12-25 |
| CI | every part | 2026-12-25 |
| Issues | #281 (WS-03); part sub-issues #1041 to #1047 (label `part`) | 2026-12-25 |
| Criteria | WS-03.4, in part (tests name them; the adviser ticks them at the fold) | 2026-12-25 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `docs/user-docs`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#281] merge develop into docs/user-docs"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/user-docs/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Only what works on `develop` today: no planned features and no "planned" or "soon" (owner, 2026-11-30). Not on `develop` yet, so left out: AdonisJS, identity's seed, switching diagrams, relationships written in the column by a setting, teams.
- The app is the source, not the plan: read the texts in `apps/web/src/lib/i18n/`, the ticked criteria (`[x]`) in `docs/plans/acceptance/` and `CHANGELOG.md`, and look into the code when they disagree. A feature only the design preview has is left out.
- Plain English for people who design databases, short sentences, no internal names or criterion IDs. Say where something works when it is not everywhere (this site, a self-hosted server, Chrome and Edge).
- One subject has one page; other pages link to it. Links are relative (`./editor/saving.md`), every page is in its folder's `meta.json`, and a page keeps its address: the app's Help and the landing page link to some.
- Every command, SQL and DBML example was run or read through the real parser once, and Handoff says how.
- Never name other diagram products. The GitHub Pages copy is not mentioned as a way to self-host (owner, 2026-12-12); today's `index.md` still does.
- This work changes `docs/wiki/` and tests of the site only. Something wrong in the app goes into Handoff as a finding, not into the code. No CHANGELOG line but one in the last part.
- Two feature sessions run beside this one on 8 GB: run only the tests of the site and `bun run check`, no Rust build and no site build unless a part needs it.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-start-and-frame.md` | opus | #1041 | Introduction, Getting started and the sidebar |
| 2 | `part-02-the-canvas.md` | opus | #1042 | Canvas, tables, columns, indexes, relationships, selecting, groups and notes |
| 3 | `part-03-saving-and-versions.md` | opus | #1043 | Saving, versions and large diagrams |
| 4 | `part-04-import-and-export.md` | opus | #1044 | Both, for each format |
| 5 | `part-05-code-and-docs.md` | opus | #1045 | The DBML page and the docs view |
| 6 | `part-06-self-hosting.md` | opus | #1046 | Docker, binaries, configuration, accounts and sharing |
| 7 | `part-07-the-whole.md` | opus | #1047 | Reference, one reading of everything, the pull request ready |

## Status

- [x] Plan drafted 2026-12-25.
- [x] Part 1 The start and the frame (2026-12-25; CI on its commit still open when it ended)
- [x] Part 2 Drawing (2026-12-25; CI on its commit still open when it ended)
- [x] Part 3 Saving and versions (2026-12-25; CI on its commit still open when it ended)
- [x] Part 4 Import and export (2026-12-25; CI on its commit still open when it ended)
- [x] Part 5 Code mode and a diagram's docs (2026-12-25; CI on its commit still open when it ended)
- [x] Part 6 Self-hosting (2026-12-25; CI on its commit still open when it ended)
- [ ] Part 7 The whole

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `docs/user-docs`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): screenshots are left out for now. Reason: 07-site.md wants them made by Playwright from the real app, and screens still change.
- D3 (2026-12-25, adviser): feature tasks still leave `docs/wiki/` alone; the docs are brought up to date after a milestone. Reason: one place at a time changes, and the branches do not conflict (the owner may change it).
- D4 (2026-12-25, part 1): the site's unit tests run with `cd website && bun run test`, and `bun test scripts/ci` from the root, in place of the part files' `bun test website scripts/ci`. Reason: the latter also loads the seven Playwright specs in `website/tests/e2e/`, which `bun test` cannot run, so it always fails.
- D5 (2026-12-25, part 1): no docs page links to `/download/`; the text names Self-host on the home page. Reason: WS-07.9 checks that a site built without a release has no such link.
- D6 (2026-12-25, part 2): docs pages link to the app as `https://shibbir.me/dbtablesketch/app/`, not `/app/`. Reason: the CI link check refuses `/app/`, and the full address also works on GitHub.
- D7 (2026-12-25, part 2): the shortcuts page has the app's own list, compared by the test, and a table More shortcuts with the eight the app's list leaves out, which no test compares. Reason: NV-11.1 keeps the app's list as it is.
- D8 (2026-12-25, part 5): `website/lib/source.ts` gives the highlighter a fallback language, one setting outside this plan's "docs and tests only". Reason: it has no DBML and refuses a page with a `dbml` code block, so the site's build would fail; the blocks show in one color. The adviser may ask for a DBML grammar instead.

## Handoff

- Done: part 6. New: `docs/wiki/self-hosting/` with `docker`, `binaries`, `configuration`, `https-and-proxy`, `database`, `backup-and-upgrade` and `accounts-and-settings`, and `docs/wiki/sharing/` with `public-link`, `embeds` and `snapshot-links` (the last one is not in the part's file list; the Known facts ask for it). Both folders are in the root `meta.json`. `index.md`, `getting-started.md`, `docs-view.md`, `links-and-tools.md`, `large-diagrams.md` and `saving.md` link to them.
- `develop` was merged in first, with snapshot links and the last `X-Forwarded-For` address (#1035).
- The test: `website/lib/docs/configuration-page.test.ts` (`WS-03.4`) compares the table under Every setting with every `SettingDefinition` in `config.rs`: the names, and the default where it is a value. With one row taken out it failed. CI's `acceptance` job runs it on every change, also one of Rust only.
- Run by hand with the 0.1.0-beta.1 image and Linux ARM file, one container at a time, all removed after: `docker run` with a setup token, the Compose file, the SQLite backup and restore commands copied from the page, `reset-password` (`--password-stdin`, and an unknown email), a settings file, the checksum (`shasum` on macOS) and `gh attestation verify`. nginx with the page's file and Caddy with the page's lines (plus `tls internal`), each in one container with the server: setup, the `Secure` cookie, a refused other origin, the sign-in limit with a made-up `X-Forwarded-For`, and a body over 1 MB. PostgreSQL 18 with the server in the same container: start, dump, restore, a percent-encoded password.
- Not run: the Compose file with PostgreSQL (two containers; only `docker compose config`), its commands through `docker compose exec`, the upgrade commands, `reset-password` with its two prompts, the Windows commands and `sha256sum`. Read in the code and `i18n/` only: Instance settings, accounts, sharing, embeds and snapshots, since the beta image has no sharing. The site was not built, and the new pages were not compiled apart: CI's website build is the first to do it.
- CI on the starting commit (`b23e771e`): no failure of a test when read, most jobs still open; this push may cancel them. On `d03d3276` only `docker passed` had failed, since its run was cancelled. Nothing had to be fixed.
- Local checks: `cd website && bun run test`, `bun test scripts/ci`, `bun scripts/ci/links.ts`, `bun scripts/ci/no-em-dash.ts` and `bun run check` pass.
- CI: open on part 6's commit. Part 7 reads the check runs first.
- Checked by the adviser on Part 6 checked by the adviser: Status, Handoff and its ten pages read in full (2026-12-25).
- Left: part 7.
- For part 7: when a stable release is out, add the tag `latest` to `docker.md`; when a release has macOS files, change `binaries.md` (it names 0.1.0-beta.1). When an admin can manage accounts or the server sends mail, change `accounts-and-settings.md`.
- Findings of part 6, in the app: (1) the server's PostgreSQL driver is built without TLS (`sqlx` in `Cargo.toml`), so the connection is never encrypted and `sslmode=require` fails; many hosted databases cannot be used. `database.md` says so. (2) `file-transfer.ts` uses `crypto.randomUUID`, which browsers have only on HTTPS and localhost, so handing a file to the editor probably fails on a server opened over plain HTTP by its address (read, not tried). (3) In the image, the host, port and data folder of a settings file have no effect, since the image sets their variables; `configuration.md` says so. (4) `.github/SECURITY.md` still says that there is no release yet.
- For part 7: the reference folder exists; add `file-format` to its `meta.json`. When relationships written in the column by a setting are on `develop`, change Relationships in `dbml.md` ("the app always writes a `Ref` line").
- Keep "sun and moon" on the getting started page: `site.spec.ts` searches the docs for it.
- For part 7: the beta image is older than `develop` (no public links, `/draw`, code mode, docs view, schemas or tools pages). `index.md` says that a server may get a feature only with the next release; check that it still holds.
- Findings of part 4, in the app: (1) a MySQL table with `PARTITION BY`, also in the `/*!50100 ... */` comment a dump writes it in, is skipped as a whole ("This statement could not be read"), so a real dump with partitioned tables loses them; `import.md` says how to get around it. (2) An index's `INCLUDE (...)` columns on PostgreSQL are dropped without a line in the log. (3) Importing DBML with a group name that is taken makes a second group of that name and does not list the clash; a diagram file does.
- Findings of part 3: with autosave, a linked file that changed on disk is left alone without a message; only `unsaved changes` in the top bar shows it until Save asks. A linked diagram opened from the list shows the browser's copy and does not say that the file is newer. Memory and performance warns only while it is shown.
- Earlier findings: `CHANGELOG.md` on `develop` has no 0.1.0-beta.1 section, everything is still under Unreleased, so a reader cannot tell from it what the beta has. The app's list of shortcuts leaves out Ctrl/Cmd+K, F, Ctrl/Cmd+Alt+N, O, I, Shift+S, the comma and F11. The prefix length of an index can be imported and exported but not edited.
- For part 7: when AdonisJS export is on `develop`, add it to `export.md` (a section and a row in Which format to choose). The export dialog lists AdonisJS migrations already and says that it is not available yet. Snapshot links are done.
- Decisions: none new.
- Files: the pages named under Done, their `meta.json` files, `website/lib/docs/configuration-page.test.ts`.
- Open questions: none.

### Every feature in the changelog and its page

Pages in `docs/wiki/`; "new" does not exist yet. Part 7 reads the docs beside this list. Entries that only fix a bug or change the design preview are left out.

| Page | Part | Features |
|---|---|---|
| `editor/canvas.md` | 2 | pan and zoom, zoom menu, Fit to view, minimap, grid lines or dots, snap to grid, fullscreen, column display, Focus mode, Reset all positions, collapse all, comments on the canvas, Present with its drawing tools, command palette, the empty diagram's tips |
| `editor/tables.md` | 2 | add, rename, colors, comment, resize and fit the width, collapse, lock in place, Locate, duplicate, delete, schemas, a table's own checks, search in the Tables list, badge with a table's issues |
| `editor/columns.md` | 2 | types and custom types, keys, nullable, default, auto increment and identity, unsigned, enum and set values, a column's checks, comments and comment fields, Templates, reorder |
| `editor/indexes.md` | 2 | add, type, columns and order, name, prefix length |
| `editor/relationships.md` | 2 | drag, Link to and the suggested link, kind, optional ends, on delete and update, swap, Line color, shaping a line, flow arrow, line labels, line notation, highlight on hover, links listed in the Tables list |
| `editor/selecting-and-editing.md` | 2 | select several, lasso, Arrange, nudge, copy, cut, paste, duplicate, undo and redo |
| `editor/groups-and-notes.md` | 2 | groups with color, rename, move and lock, group folders in the list, sticky notes |
| `editor/databases.md` | 2 | the five databases, choosing one, switching and what changes with it, Diagram settings' default column type and table color |
| `editor/issues.md` | 2 | the Issues tab, its warnings and errors, one-click fixes, SQL Server's refused cascades, schemas a database cannot keep |
| `editor/keyboard-shortcuts.md` | 2 | every shortcut, working with the keyboard alone, screen readers |
| `editor/saving.md` | 3 | the list of diagrams, New diagram, first-visit question, Save, Save as and its three places, linked files, a file changed outside, Autosave, Open, Make a copy, recovery, restart after a crash, two tabs, files from a newer version, reopening the last diagram, name and description, saving on a server (autosave interval, conflicts, size limit) |
| `editor/versions.md` (new) | 3 | Tag a version, History tab, preview, Compare, Restore, delete |
| `editor/large-diagrams.md` (new) | 3 | Optimized view, Memory and performance, working offline |
| `editor/import.md` (new) | 4 | the three steps, SQL of five databases, hosted dumps, DBML, `schema.rb`, `.dbts.json`, GitHub, How to get your schema, name clashes, links to tables already there, the import log, `.sql`, `.dbml` and `schema.rb` files as new diagrams |
| `editor/export.md` (new) | 4 | the scope, SQL with its options, DBML, JSON, Laravel migrations, Laravel Blueprint, Markdown for AI, the data dictionary PDF, WebP, PNG, JPG and SVG |
| `editor/links-and-tools.md` (new) | 4 | `?driver=`, `#ddl=`, `#dbml=`, `#gh=`, `#patch=`, SQL to diagram, DBML to diagram, the SQL formatter |
| `editor/code-mode.md` | 5 | Code and Split, errors, format, download, Copy DBML link |
| `editor/docs-view.md` | 5 | a diagram's docs, search, Copy link to column, Show on canvas, Download PDF |
| `reference/dbml.md` | 5 | what DBML is read and written |
| `self-hosting/docker.md`, `binaries.md` (new) | 6 | the image and its tags, the volume, the health check, the files, checksums and attestations, first-run setup |
| `self-hosting/configuration.md`, `database.md`, `https-and-proxy.md`, `backup-and-upgrade.md` (new) | 6 | every setting, the largest diagram, `DBTABLESKETCH_SOURCE_URL`, SQLite or PostgreSQL, migrations at startup |
| `self-hosting/accounts-and-settings.md` (new) | 6 | sign-in and its limits, Public sign-up, account settings, Sign out everywhere, Delete account, `reset-password`, the playground, its table limit and Save to account, the update check, the dashboard (cards, favorites, sort, New diagram) |
| `sharing/public-link.md`, `embeds.md`, `snapshot-links.md` (new) | 6 | Manage access, Copy link, New link, history on a public diagram, Embed, Copy as Markdown and its image, Snapshot link |
| `reference/file-format.md` (new) | 7 | `.dbts.json`, format versions |
| `getting-started.md` | 1 | themes, Install with AI, the Download page |
| No page | | the landing page, the changelog page, `/llms.txt`, Help > About and the Source code link (mention the last with `DBTABLESKETCH_SOURCE_URL`) |
