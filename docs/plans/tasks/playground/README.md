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
- [ ] Part 2 The playground's pages
- [ ] Part 3 The full editor without an account
- [ ] Part 4 Save to account
- [ ] Part 5 The table cap

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/playground`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): the server build serves the playground from the same app, with routes of its own under `/draw`; no second build is embedded. Reason: a second copy would nearly double the image, and the editor already works on browser storage.
- D3 (2026-12-24, adviser, the owner may change what they look like): Save to account and the link on `/login` go into the design preview and the app in one task. Reason: the owner's answer of 2026-12-24.

## Handoff

- Done: part 1. `DiagramPlace` (`apps/web/src/lib/storage/diagram-place.ts`, `createDiagramPlace(kind)`) says who keeps the diagrams and gives the addresses of the list, the editor and a version's page. `provideDiagramPlace` and `useDiagramPlace` are in `storage-context.ts`; `routes/+layout.svelte` provides it beside the storage. Nothing changes for users. Unit tests, lint and types pass locally; CI is read after the push.
- Checked by the adviser on 2026-12-24: every check on `9ffda9c5` (part 1) passed. The server build's 3,896 bytes more are accepted: it has no budget, and only a server's visitors load it. `develop` is merged in after part 1, with SQL Server on a server (#982).
- Left: parts 2 to 5.
- For part 2:
  - `/draw` needs a layout that provides the browser's storage (`createBrowserAppStorage()`) and a place with `kind: "browser"` and the `/draw` addresses. `createDiagramPlace` knows only the main pages, `/` and `/d/<id>`: give it the `/draw` ones there. Everything below follows, the editor, its dialogs, the cards and the version page included.
  - The list is `features/diagrams/browser-diagram-list.svelte`, the server's page `features/dashboard/dashboard-start-page.svelte`. Both fill `features/diagrams/start-page-frame.svelte` and follow the address through `start-page-arrival.svelte.ts` (hash links, `?driver=`, `?new`, reopening the last diagram). The arrival must be created with the page's component, or it misses the navigation that opened it; so the dashboard is loaded in `routes/+page.ts`, not with `{#await}`.
  - `last-diagram.ts` keeps one last diagram for the whole browser: `/draw` and `/` share it on a server.
  - `app-prefetch.ts` loads only the server's versions in the server build; `/draw` also needs the browser's.
  - The bundler removes an `import()` only when the build's constant is written in the same file (`__APP_MODE__ === "server" ? ...`, as in `load-dashboard-start-page.ts`), not through `isServerMode`.
- `isServerMode` is left only where the build itself is meant:
  - `app-info.ts`: its definition.
  - `app-prefetch.ts`: which version storage's code this build loads ahead.
  - `server-only-page.ts`: pages only a server has.
  - `about-dialog.svelte`, `source-link.svelte.ts` (and its test's mock), `tools-page-frame.svelte`, `start-page-frame.svelte`: the running server's source link (SV-09).
  - `routes/+layout.svelte`: which storage and place the app starts with, and asking the server for its source link.
  - `routes/+page.svelte`: which start page the build has at `/`.
  - `diagram-editor.svelte`: once, before `instanceof ServerStorage`, so that the static build drops it; the check itself is on the storage.
- Moved to the place: `diagram-editor.svelte` (saving, autosave, first visit, versions, dialogs, messages, addresses), `version-page.svelte`, `app-text-to-diagram.svelte`, the cards, the top bar, `editor-state-page.svelte`, `file-transfer.ts`, `open-file-command.ts` and the preview's addresses. `createDiagramCommands` and `createEditorCommands` take `isOnServer` where they took `isServerMode`; `editor-commands.test.ts` passes the new name, its only change.
- Sizes (gzip, before and after): static first load 208,142 and 206,793; static total 576,003 and 571,537, since the static build no longer carries the dashboard's and the launchpad's markup. The server build, which CI has no budget for: first load as the script counts it 214,673 and 205,733, without the dashboard's own chunk (about 11,000 and the frame's 4,200), which now loads one step later; total 583,112 and 587,008, 3,896 more, from the split into chunks. That is over the part's 1,000 bytes for the server build only; part 2 uses the browser list there.
- Decisions: D1 to D3.
- Files: the new ones above, `start-short-session.ts` and `start-page-address.ts` in `features/diagrams/`, `diagram-place.test.ts`.
- Open questions: none.
