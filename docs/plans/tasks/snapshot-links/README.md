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
- [ ] Part 1 Snapshots on the server
- [ ] Part 2 The link that holds a diagram
- [ ] Part 3 Snapshots of the playground
- [ ] Part 4 The whole

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/snapshot-links`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): new screens go into the design preview and the app in one task, without waiting for a look (owner, 2026-12-24; the owner may change what they look like). Reason: the owner's answer.
- D3 (2026-12-25, adviser): the snapshot's page is the shared view's with another source and Open a copy (PG-07.5). Reason: SH-01.5 asks for the same view, and one page is tested once.

## Handoff

- Done: nothing yet; the plan is written.
- Left: parts 1 to 4.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D3.
- Files: none yet.
- Open questions: none.
