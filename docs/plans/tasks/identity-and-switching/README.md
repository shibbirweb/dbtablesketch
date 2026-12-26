# identity-and-switching Identity columns and switching diagrams (#37)

A wider margin for typing in large code (#1079), then two small features that finish the canvas editor's Phase 2: SQL Server's identity columns with their seed and increment, and going from one diagram to another without the list between. It covers CO-07 and NV-08 in `docs/plans/acceptance/01-canvas-editor.md`.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue identity-and-switching part N from docs/plans/tasks/identity-and-switching/README.md.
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
| Worktree | `worktrees/identity-and-switching` | 2026-12-26 |
| Branch | `feat/identity-and-switching` from `origin/develop` at `5ea8d632`; each part pulls it first | 2026-12-26 |
| Commits | `<type>:[#37] summary` | 2026-12-26 |
| Pull request | #1086 (draft; part 4 marks it ready) | 2026-12-26 |
| CI | every part | 2026-12-26 |
| Issues | #37 (CO-07), with #101 (NV-08, whose issue still has the name of its Later line) and #1079; part sub-issues #1082 to #1085 (label `part`) | 2026-12-26 |
| Criteria | CO-07.1 to CO-07.6, NV-08.1 to NV-08.4, and CM-03.6 kept (tests name them; the adviser ticks them at the fold) | 2026-12-26 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/identity-and-switching`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#37] merge develop into feat/identity-and-switching"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/identity-and-switching/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- `core.wasm` has about 1,900 bytes left of 452,000: write each module's size in Handoff when Rust changed.
- Both cores give the same answers: a rule or an operation changes in Rust and in TypeScript with the shared fixtures.
- The design preview gets each control as the real editor does, from shared components, and behavior tests run the same steps on both pages. Diagrams of other dialects look as before.
- Code mode is on `develop`: a change of an identity column has to reach the DBML text as its other settings do, and what DBML cannot say is kept by id (D32 of `docs/plans/archive/dbml-parser/README.md`).
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-typing-margin.md` | opus | #1082 | CM-03.6 passes well below its limit (#1079) |
| 2 | `part-02-identity-in-the-core.md` | opus | #1083 | The rules, import, export and a change of dialect (CO-07.4 to CO-07.6) |
| 3 | `part-03-identity-on-both-pages.md` | opus | #1084 | The Identity control, its fields and the badge (CO-07.1 to CO-07.3) |
| 4 | `part-04-switching-diagrams.md` | opus | #1085 | File > Switch diagram and the palette's Diagrams, and the pull request ready (NV-08) |

## Status

- [x] Plan drafted 2026-12-26.
- [x] Part 1 A margin for typing in large code
- [ ] Part 2 Identity in the core
- [ ] Part 3 Identity on both pages
- [ ] Part 4 Switching diagrams

## Decisions

- D1 (2026-12-26, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/identity-and-switching`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-26, adviser): new controls go into the design preview and the app in one task, without waiting for a look (owner, 2026-12-24; the owner may change what they look like). Reason: the owner's answer.
- D3 (2026-12-26, part 1): a recovery draft of 1 MB or more is stored by a worker whose script is inside the app's own (so it starts offline too); smaller ones, a hidden page and a browser that cannot start the worker store it on the page as before. Reason: the copy into IndexedDB was the long task, and small drafts cost nothing a person feels.

## Handoff

- Done: part 1.
- Checked by the adviser on 2026-12-26: checked from the diff and the logs of all three `performance` attempts on `60b67978` (longest tasks 36.7, 28.6 and 35.9 ms); every check there passed.
- Left: parts 2 to 4.
- For part 2: first read the check runs of the head commit, which were still open when part 1 ended. It only took the measuring out of `60b67978`; there every check but `acceptance`, still running, had passed.
- Part 1: the guess in its Known facts was wrong. The message of 35 to 38 ms was not `viewport.set` (reading it, `replace` and building the elements take 16 to 33 ms together) but the answer to `serialize`: the page then stored the recovery draft in IndexedDB. Traces and CPU profiles of CI's `performance` job named the causes, and each got a fix:
  1. The draft: `storage/draft-worker.ts`, `draft-worker-client.ts` and `draft-worker-messages.ts` (D3). Reading and removing a draft wait for the worker's write.
  2. Taking the old drawing away shared a task with the Tables list's scroll: it begins a frame later, with the lines in quarters.
  3. A drawing step shared a task with the frame's styling and painting: it has its own now (`afterFrame`), timed by the frame clock, with at most 24 tables, so the browser's largest cleaning up (25 ms) fits beside it.
  4. The Tables list redrew itself inside the frame that measured its rows: above 100 rows it does so in a task of its own, and rows at a far place come four a frame, not eight.
- Longest task, three attempts of `performance` in a row on the commit before the measuring came out, each on its first try, three pages of two rounds each: 36.7, 28.6 and 35.9 ms (19 to 29 ms in the other rounds). Before: 35 to 42 ms on most pages, 54.7 ms on one. Drawing after a far jump takes 1.4 s (1.5 to 1.7 s before). What is left is the page's handling of `changed` (27 to 37 ms).
- PF-01 and CV-16 passed in all three attempts; pans of 2,000 tables at 15% dropped 1 to 7% of the frames (9 to 14% in the first run of this part).
- `canvas-plain-lines.spec.ts` read its two counts at different moments; it reads both at once now.
- No Rust changed, no limit was raised and no try was added.
- Decisions: D1 to D3.
- Files: in `apps/web/src/lib/`, `storage/` (the three above, `recovery-drafts.ts`), `features/canvas/` (`canvas-view.svelte`, `drawing-steps.ts`), `features/tables-panel/tables-panel.svelte`, `state/after-frame.ts`; `docs/plans/11-ui-architecture.md`, `CHANGELOG.md`.
- Open questions: none.
