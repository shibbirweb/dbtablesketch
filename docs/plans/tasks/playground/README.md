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
- [ ] Part 4 Save to account
- [ ] Part 5 The table cap

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/playground`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): the server build serves the playground from the same app, with routes of its own under `/draw`; no second build is embedded. Reason: a second copy would nearly double the image, and the editor already works on browser storage.
- D3 (2026-12-24, adviser, the owner may change what they look like): Save to account and the link on `/login` go into the design preview and the app in one task. Reason: the owner's answer of 2026-12-24.
- D4 (2026-12-24, part 2): a playground page may also ask `GET /api/instance/public`, which PG-01.4 does not name. Reason: every page of a server shows the running server's source link (SV-09.3), and the request says nothing of a diagram. The adviser adds it to PG-01.4's list at the fold.
- D5 (2026-12-24, part 2): the playground has an IndexedDB database of its own, `dbtablesketch-playground`. Reason: the server build already keeps the drafts and file links of the server's diagrams in `dbtablesketch`, by diagram id; a second database separates all of them at once, versions too.
- D6 (2026-12-24, adviser): `?move=1` moves a diagram only when Save to account was pressed for it in the same tab (a mark in `sessionStorage`, removed once used); without the mark the editor just opens. Reason: the address can come from someone else's link, and moving takes the diagram out of the browser.

## Handoff

- Done: parts 1 to 3. On `/draw` the editor passes the static build's steps, links and tools pages open there signed out, and imports work without an account. The changed folders' unit tests and `bun run check` pass locally; no Rust changed. CI on part 3's first commit `c8277191`: every check passed but `server e2e` and `e2e (app 1/6)` (four tests this part added: one found a link's text in a referrer, fixed in `/login`; the others were mistakes in the tests). CI on the fix is read after the push.
- Checked by the adviser on 2026-12-24: every check on `9ffda9c5` (part 1), `0185ec4d` (part 2) and `9a36f9ba` (part 3) passed.
- Left: parts 4 and 5. PG-01.5 still lacks `POST /api/snapshots` (PG-07).
- The server (part 2): `playground_open` in `features/instance/settings.rs`; `features/playground/` answers `GET /api/playground` with `open` and `table_cap`, `null` until part 5; `page_redirect` in `routes.rs` opens `/draw` while the setting is on; closed, it leads to `/login?next=` signed out and to `/` signed in. Tests: `tests/playground.rs`; a new Rust test file also goes in `databaseTestFiles` in `scripts/ci/server-tests-on-both-databases.ts`.
- The app (part 2): `routes/draw/+layout.svelte` provides `createBrowserAppStorage(playgroundDatabaseName)` and `createPlaygroundPlace()`; `/d` and `/draw/d` share `diagram-editor-page.svelte` and `diagram-version-page.svelte`; `/login` asks `PlaygroundClient`.
- Links (part 3): the server still redirects `/` to `/login?next=`, and the browser keeps the hash. `/login` then sends a signed-out visitor with a hash for the start page to `/draw` with the query and the hash, while the playground is open (`playgroundPageForLink` in `lib/server-api/page-after-sign-in.ts`).
- After signing in with a `next` at or below `/draw`, `/login` asks the playground's state again and opens the start page when it is closed; before this, the app's router opened a closed playground. It navigates inside the app: a full page load reported the link's text in the referrer. Part 4's `next=/draw/d/<id>?move=1` takes this way on `/login`; `/sign-up` still ignores `next` and always opens `/`.
- Tools (part 3): `features/tools/tool-visitor.ts` tells `signed_in`, `playground` or `needs_sign_in`. In the playground, Create diagram saves as the static build does (Preferences decide the place), and the way back from `/tools` leads to `/draw`.
- Tests (part 3): `tests/e2e/browser-diagrams.ts` names the two places (`staticBuildDiagrams`, `playgroundDiagrams`), which the helpers in `browser-storage.ts`, `diagram-files.ts` and `saving-editor-pages.ts` take, the static build's when not given; `version-pages.ts` and `diagram-settings-steps.ts` still know the static build only. The shared steps are in `tests/e2e/full-editor-steps.ts`, run by `browser-diagrams-full-editor.spec.ts` and `tests/server/playground-full-editor.spec.ts`. `tests/server/playground-pages.ts` has `setPlaygroundOpen` and the check of what a page asks the server.
- For part 4: `createBrowserAppStorage(playgroundDatabaseName)` reads the playground from any page. For part 5: `PlaygroundStatus` holds only `isOpen`; no `/draw` page asks for it yet.
- The design preview has no sign-in or settings page, so D3's link on `/login` is in the app only, in the look of the link to sign-up.
- Sizes (gzip) after part 2: static first load 207,300 of 210,000 and all JavaScript 573,262 of 580,000. No budget was raised in part 3.
- Decisions: D1 to D5.
- Files: the ones above, `routes/login/+page.svelte`, `routes/tools/+page.svelte`, `features/tools/app-text-to-diagram.svelte`, `tests/server/diagram-links.spec.ts`, `tests/server/tools-text-to-diagram.spec.ts`, `CHANGELOG.md`.
- Open questions: none.
