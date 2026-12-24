# adonisjs AdonisJS migrations and the approved preview changes (#139)

A diagram is exported as AdonisJS migrations, for version 7 and 6, and they are run on real databases in CI. It covers EX-05 and what is left of EX-11 in `docs/plans/acceptance/03-import-export.md`, and brings the three changes of the design preview the owner approved on 2026-12-24.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue adonisjs part N from docs/plans/tasks/adonisjs/README.md.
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
| Worktree | `worktrees/adonisjs` | 2026-12-25 |
| Branch | `feat/adonisjs` from `origin/develop` at `2d106147`; each part pulls it first | 2026-12-25 |
| Commits | `<type>:[#139] summary` | 2026-12-25 |
| Pull request | #1039 (draft; part 3 marks it ready) | 2026-12-25 |
| CI | every part | 2026-12-25 |
| Issues | #139 (EX-05), with #145 (EX-11); part sub-issues #1036 to #1038 (label `part`) | 2026-12-25 |
| Criteria | EX-05.1 to EX-05.6, EX-11.1, EX-11.3, EX-11.4 (tests name them; the adviser ticks them at the fold) | 2026-12-25 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/adonisjs`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#139] merge develop into feat/adonisjs"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/adonisjs/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Another session may work beside this one: change shared files (`diagram-editor.svelte`, `performance-budgets.json`, `CHANGELOG.md`) in few lines.
- The exporter is one more type in `export.wasm`'s registry, built as Laravel's (`crates/dbtablesketch-core/src/export/laravel/`, plan in `docs/plans/archive/laravel-migrations/`): share what both need instead of copying it, and change no byte of Laravel's golden files.
- What cannot be written is said in a comment in the file, never left out without a word.
- SQL Server runs in CI only, and Microsoft's own driver is never installed (owner, 2026-12-24). Read the license of the driver Knex uses for it before it is added; when it does not fit, SQL Server's run is left out and the reason stands in Handoff.
- Look the framework's facts up in its own documentation and source, name them in Decisions, and mark what stays unverified.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-exporter.md` | opus | #1036 | The zip with a file per table, for both versions (EX-05.1, EX-05.3, EX-05.4, EX-05.6) |
| 2 | `part-02-on-real-databases.md` | opus | #1037 | Both versions run, roll back and import back the same in CI (EX-05.5) |
| 3 | `part-03-in-the-app-and-the-preview.md` | opus | #1038 | The export dialog's list and versions, and the preview's three changes (EX-05.2, EX-11) |

## Status

- [x] Plan drafted 2026-12-25.
- [ ] Part 1 The exporter
- [ ] Part 2 On real databases
- [ ] Part 3 In the app and the preview

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/adonisjs`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): AdonisJS 7 (the default) and 6 (owner, 2026-12-24), in place of the preview's 5 and 4.
- D3 (2026-12-25, adviser): the design preview's three approved changes are made here: the undo messages stand above the canvas controls, a new MySQL id column is `int unsigned`, and the AdonisJS versions (owner, 2026-12-24). Reason: they were approved together and no other task owns them.

## Handoff

- Done: nothing yet; the plan is written.
- Left: parts 1 to 3.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D3.
- Files: none yet.
- Open questions: none.
