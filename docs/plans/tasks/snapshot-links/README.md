# snapshot-links Snapshot links (#120)

Someone without an account shares a frozen copy of a diagram: in static mode the link holds the whole diagram, on a server's playground the server keeps the copy. It covers PG-05 and PG-07 in `docs/plans/acceptance/02-diagrams-and-storage.md`, decided in D22 of `docs/plans/04-decisions.md`, and finishes PG-01.5, PG-02.3 and SH-01.9, which waited for it.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue snapshot-links part N from docs/plans/tasks/snapshot-links/README.md.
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
| Worktree | `worktrees/snapshot-links` | 2026-12-25 |
| Branch | `feat/snapshot-links` from `origin/develop` at `cce34b0f`; each part pulls it first | 2026-12-25 |
| Commits | `<type>:[#120] summary` | 2026-12-25 |
| Pull request | #1035 (draft; part 4 marks it ready) | 2026-12-25 |
| CI | every part | 2026-12-25 |
| Issues | #120 (PG-07), with #118 (PG-05); part sub-issues #1031 to #1034 (label `part`) | 2026-12-25 |
| Criteria | PG-05.1 to PG-05.4, PG-07.1 to PG-07.6, and what is left of PG-01.5, PG-02.3 and SH-01.9; code mode's CM-11.2 (code mode is merged, #1005) (tests name them; the adviser ticks them at the fold) | 2026-12-25 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/snapshot-links`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#120] merge develop into feat/snapshot-links"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/snapshot-links/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Another session may work beside this one: `git log origin/develop..` of its branch says which files it changes; change those only where a part needs it.
- A snapshot never changes and tells nothing about who made it: no name, no address of the client, in no answer and no log line. A wrong, malformed and unknown id answer alike; an expired one says so (PG-05.3).
- A link that holds a diagram never sends it anywhere: the hash is read in the browser and taken off the address.
- Every Rust server test runs on SQLite and PostgreSQL (`databaseTestFiles` in `scripts/ci/server-tests-on-both-databases.ts`), with a clock the test moves.
- The design preview gets each screen as the real app does, from shared components. New screens load when first shown; write the sizes in Handoff after every part.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-snapshots-on-the-server.md` | opus | #1031 | Storing, reading and expiring a snapshot (PG-05, PG-07.3 and PG-07.4 on the server, PG-01.5, PG-02.3) |
| 2 | `part-02-the-link-that-holds-a-diagram.md` | opus | #1032 | `#snapshot=` in static mode (PG-07.1, PG-07.2, SH-01.9) |
| 3 | `part-03-snapshots-of-the-playground.md` | opus | #1033 | Create snapshot link on `/draw` and the page that shows one (PG-07.3, PG-07.5, PG-07.6, PG-05.3, PG-02.3) |
| 4 | `part-04-the-whole.md` | opus | #1034 | Code mode's DBML link, one test from end to end, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-25.
- [x] Part 1 Snapshots on the server (2026-12-25)
- [x] Part 2 The link that holds a diagram (2026-12-25)
- [ ] Part 3 Snapshots of the playground
- [ ] Part 4 The whole

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/snapshot-links`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): new screens go into the design preview and the app in one task, without waiting for a look (owner, 2026-12-24; the owner may change what they look like). Reason: the owner's answer.
- D3 (2026-12-25, adviser): the snapshot's page is the shared view's with another source and Open a copy (PG-07.5). Reason: SH-01.5 asks for the same view, and one page is tested once.
- D4 (2026-12-25, part 1): while `snapshot_expiry` is on, the documents of all expired snapshots are deleted when somebody makes a new snapshot or opens an expired one; there is no task on a timer. Reason: storage only grows when snapshots are made, so the ones nobody opens go in time.
- D5 (2026-12-25, part 1): an expired snapshot keeps its row (id and dates) and loses its document, so it answers 410 for good, also after the setting is turned off. Reason: PG-05.3 needs an expired id told apart from an unknown one.
- D6 (2026-12-25, part 1): a closed playground makes no snapshots but still opens the ones made before. Reason: PG-01.5 names only `POST /api/snapshots`, and a link already sent should not break.
- D7 (2026-12-25, part 1): only a snapshot that is made counts for the 30 an hour; refused bodies do not. Reason: PG-07.3 counts snapshots.
- D8 (2026-12-25, part 1): `GET /api/snapshots/{snapshot_id}` answers `{ created_at, document }`, the document as it was sent but for a byte order mark and white space around it, as the shared view's answer does. Reason: D3, one page reads both.
- D9 (2026-12-25, adviser, from the review of part 1): behind a trusted proxy the client address is the last `X-Forwarded-For` address, an IPv6 address counts by its first 64 bits and an IPv4-mapped one as its IPv4 address (SV-04.12 reworded). Reason: the first address is the visitor's own claim, and one person has a whole /64.
- D10 (2026-12-25, part 2): a snapshot link that was cut or changed so it cannot be read says "This link could not be opened. Part of it may be missing: copy the whole link and try again.", in place of the core's message about its JSON. `deflate-raw` has no checksum, so a change that still gives a valid diagram is not noticed. Reason: the person sees no text to look a line up in.
- D11 (2026-12-25, part 2): a link unpacks to at most 10 MB, the import limit; the 64000 characters stay (Safari stops at about 80,000, Firefox shows addresses up to 65,536). Reason: a short link can hold gigabytes.
- D12 (2026-12-25, part 2): the too large dialog's button is Save as, which opens that dialog as it always opens: Download is offered only where the browser cannot write files (D8 of the saving plan), and This device writes the same file elsewhere. Reason: PG-11.1 decides the places.

## Handoff

- Done: parts 1 and 2. Part 2: Share in the static build's top bar (and the design preview's) opens Snapshot link with the link and Copy, or Save as when the diagram is too large; opening `#snapshot=` gives a new diagram, not saved yet, with an id of its own. In a commit of its own (`a83aaf89`): the client address behind a proxy (D9).
- Checked locally: all app unit tests (2901), types, lint, format, the sizes; for D9 clippy and the sign-in limit, snapshot, log and settings tests on SQLite. The end-to-end tests are written and have never run: CI is their first run (`snapshot-link.spec.ts`, `sharing-static-build.spec.ts`).
- CI on part 2's commit (`d2cfc048`): four end-to-end tests failed, all in what the tests expected, and part 3 fixed them first in a commit of its own: the preview without `?show=sharing` has Share now; axe ran while the pointer was on Copy, whose hovered color is lighter; and the link of 1000 tables does not fit once it holds the code's text (700 do).
- Checked by the adviser on 2026-12-25: part 1 is reviewed; part 2 with the fix of the client address is reviewed while part 3 runs, and what is found comes to its session.
- Part 3 is being written: Create snapshot link on `/draw`, `/snapshot/<snapshot id>`, `snapshot_expiry` on the settings page and their tests.
- Left: the end of part 3, and part 4.
- For part 3: `snapshot-share.svelte` is the button and `snapshot-dialog.svelte` the dialog; they take `readDocument` and `saveToFile`. `loadSnapshotShare` and `loadSnapshotDialog` (`load-share-controls.ts`) are `undefined` in the server build, so `/draw` has no Share yet. The dialog makes its link when it opens; `/draw` needs a button that asks for one first. Opening `#snapshot=` is in the server build already, with the table cap (PG-02.3, a unit test; Playwright on the server build is left).
- For part 3, from part 1: the requests, the order of refusals and their codes are in `docs/plans/09-core-interface.md`, Snapshot links on a server. The refusals to put in words: `playground_closed` (403), `too_many_snapshots` (429, `Retry-After`), `diagram_too_large` (413), `invalid_document`, `format_too_new` and `table_cap` (422); on opening, `snapshot_expired` (410) and `not_found` (404). `InstanceSettingsClient` does not read `snapshot_expiry` yet; two settings specs already expect it in the server's answer. The CHANGELOG has a line for the link that holds a diagram, none yet for the server's.
- The preview's link holds its diagram without the code's own text (`previewDocument` has none); the real editor's holds `dbml_text`.
- Decisions: D1 to D12.
- Files: `apps/web/src/lib/features/diagram-links/` (`snapshot-link.ts`, `longest-link.ts`, `open-diagram-link.ts`, `diagram-link.ts`), `features/sharing/` (`snapshot-share.svelte`, `snapshot-dialog.svelte`, `share-button-look.ts`, `share-link.ts`, `load-share-controls.ts`), `diagram-editor.svelte`, `preview-editor.svelte`, `app-prefetch.ts`, `i18n/share-messages.ts`, `tests/e2e/snapshot-link-pages.ts`.
- Open questions: none.
- Sizes (local build): first load 165,352 of 190,000 bytes, code editor 136,112 of 150,000, total 775,727 of 780,000: part 3 will probably need the total raised.
