# playground The playground on a server (#114)

Anyone who can reach a server can draw at `/draw` without an account: the static build's diagram list and editor, on this browser's storage, with Save to account when they want to keep a diagram on the server. It covers PG-01, PG-02, PG-03, PG-06 and what PG-04.4 left open, in `docs/plans/acceptance/02-diagrams-and-storage.md`. Snapshot links (PG-05, PG-07) are a task of their own.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue playground part N from docs/plans/tasks/playground/README.md.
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
| Worktree | `worktrees/playground` | 2026-12-24 |
| Branch | `feat/playground` from `origin/develop` at `69cec9a1`; each part pulls it first | 2026-12-24 |
| Commits | `<type>:[#114] summary` | 2026-12-24 |
| Pull request | #988 (draft; part 5 marks it ready) | 2026-12-24 |
| CI | every part | 2026-12-24 |
| Issues | #114 (PG-01), with #115 (PG-02), #116 (PG-03), #119 (PG-06) and #117 (PG-04.4); part sub-issues #983 to #987 (label `part`) | 2026-12-24 |
| Criteria | PG-01.1 to PG-01.5, PG-02.1 to PG-02.4, PG-03.1 to PG-03.4, PG-04.4, PG-06 (tests name them; the adviser ticks them at the fold; what they say of snapshots waits for PG-07) | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/playground`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#114] merge develop into feat/playground"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session may work in another worktree. The laptop has 8 GB of memory: one `cargo` command at a time.
- A playground diagram never reaches the server unless its person saves it to an account: no request holds it, and no log line.
- The static build and the signed-in server pages behave as before in every part.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff: first load 210,000 (208,140 used), all JavaScript 580,000 (about 576,000 used). Speed budgets stay.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/playground/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-where-a-diagram-lives.md` | opus | #983 | The app asks where the open diagram is kept, not which build it is; nothing changes for users |
| 2 | `part-02-draw-on-the-server.md` | opus | #984 | `/draw` and `/draw/d/<id>` on the server build, `GET /api/playground`, the `playground_open` setting and the link on `/login` (PG-01.1, PG-01.4, PG-01.5 but for snapshots) |
| 3 | `part-03-the-full-editor.md` | opus | #985 | The static build's steps and saving on `/draw`, links and tools pages signed out (PG-01.2, PG-01.3, PG-04.4, PG-06) |
| 4 | `part-04-save-to-account.md` | opus | #986 | A playground diagram moves into an account, also through signing in or up (PG-03.1 to PG-03.4) |
| 5 | `part-05-the-table-cap.md` | opus | #987 | `playground_table_cap`, kept by every way to add tables; CHANGELOG and the pull request ready (PG-02.1, PG-02.2, PG-02.4, PG-02.3 but for snapshots) |

## Status

- [x] Plan drafted 2026-12-24.
- [x] Part 1 Where a diagram lives (2026-12-24)
- [x] Part 2 The playground's pages (2026-12-24)
- [x] Part 3 The full editor without an account (2026-12-24)
- [x] Part 4 Save to account (2026-12-24)
- [x] Part 5 The table cap (2026-12-24)

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/playground`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): the server build serves the playground from the same app, with routes of its own under `/draw`; no second build is embedded. Reason: a second copy would nearly double the image, and the editor already works on browser storage.
- D3 (2026-12-24, adviser, the owner may change what they look like): Save to account and the link on `/login` go into the design preview and the app in one task. Reason: the owner's answer of 2026-12-24.
- D4 (2026-12-24, part 2): a playground page may also ask `GET /api/instance/public`, which PG-01.4 does not name. Reason: every page of a server shows the running server's source link (SV-09.3), and the request says nothing of a diagram. The adviser adds it to PG-01.4's list at the fold.
- D5 (2026-12-24, part 2): the playground has an IndexedDB database of its own, `dbtablesketch-playground`. Reason: the server build already keeps the drafts and file links of the server's diagrams in `dbtablesketch`, by diagram id; a second database separates all of them at once, versions too.
- D6 (2026-12-24, adviser): `?move=1` moves a diagram only when Save to account was pressed for it in the same tab (a mark in `sessionStorage`, removed once used); without the mark the editor just opens. Reason: the address can come from someone else's link, and moving takes the diagram out of the browser.
- D7 (2026-12-24, part 4, the owner may change it): tagged versions cannot be moved with their dates, so Save to account says before the move that they stay, and the copy last saved in the browser stays with them; its draft and file link go. Reason: the plan's known fact, and no version is lost.
- D8 (2026-12-24, part 5): the cap counts what a change adds. Restoring a tagged version adds nothing for it, as a diagram kept before there was a cap still opens; a linked file's newer version opens too. An import with Override counts only the tables that replace none. Reason: PG-02.3's rule for what this browser keeps already.
- D9 (2026-12-24, part 5): the server's answer about the cap is waited for at most 3 seconds, and without one nothing is capped. Reason: the diagrams are the browser's own, so drawing goes on when the server does not answer.

## Handoff

- Done: parts 1 to 5. An admin caps the tables of a playground diagram. All 62 check runs passed on `484d969f` (part 5); the commit after it ticks the part, refuses a cap typed with hundreds of digits (it was sent as no cap) and tidies a comment. The pull request is marked ready once that commit's checks have passed.
- Left: nothing in this plan. PG-01.5 and PG-02.3 still lack `POST /api/snapshots`, and PG-02.3 a snapshot copy (PG-07).
- The setting (part 5): `playground_table_cap` in `features/instance/settings.rs`, a registry entry, so no migration; `GET /api/playground` answers it as `table_cap`.
- The check (part 5): `apps/web/src/lib/state/table-cap.ts`. `CoreSession.tableCap` is null everywhere but in the playground, and `apply` and `applyImport` ask it before they send a change that adds tables; `requireTableCap` checks a diagram just made in a short session (a link's changes, an SQL file). A new operation that adds tables goes into `countAddedTables`.
- Where the cap comes from (part 5): `DiagramPlace.readTableCap`, which only `createPlaygroundPlace` has. The editor gives its session a cap with Save to account; `shortSessionStarter(place)` gives one to the sessions that make diagrams (list, links, tools, Make a copy), without the button; `openFileInEditor` checks a `.dbts.json` file.
- The message (part 5): `commands/table-cap-message.ts` for a change and an import; the Import dialog closes when it is refused, since nothing outside an open dialog can be clicked.
- Checked by the adviser on 2026-12-24: every check on `9ffda9c5` (part 1), `0185ec4d` (part 2), `9a36f9ba` (part 3) and `5cbb7f44` (part 4) passed.
- Sizes (gzip) after part 5: static first load 208,142 of 210,000 and all JavaScript 578,017 of 580,000. No budget was raised.
- Flaky on `484d969f`: RL-01.3 (`tables-link-suggestion.spec.ts`, app shard 6/6) passed on its second try; shards 1/6 and 4/6 had none this time.
- Local only: `editor-export-source.test.ts` (EX-03.4, SQL Server) fails here with this worktree's older WASM build; `bun run build:wasm` in `apps/web` renews it.
- For the fold: D4 adds `GET /api/instance/public` to PG-01.4's list.
- Decisions: D1 to D9.
- Files: the ones above, `features/settings/table-cap-field.svelte`, `routes/settings/instance/+page.svelte`, `tests/server/playground-table-cap.spec.ts`, `tests/server/playground-pages.ts`, `crates/dbtablesketch-server/tests/playground.rs`, `CHANGELOG.md`.
- Open questions: none.
