# checks-and-schemas Checks and schemas (#234)

Two things the diagram file holds and nobody can edit yet: CHECK constraints, on a column and on a table, and the schemas tables live in on PostgreSQL and SQL Server. It covers CO-20 and DB-09 in `docs/plans/acceptance/01-canvas-editor.md`.

Import, storage and export know both already; this task adds the rules, the editing and the display.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue checks-and-schemas part N from docs/plans/tasks/checks-and-schemas/README.md.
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
| Worktree | `worktrees/checks-and-schemas` | 2026-12-24 |
| Branch | `feat/checks-and-schemas` from `origin/develop` at `885474c0`; each part pulls it first | 2026-12-24 |
| Commits | `<type>:[#234] summary` | 2026-12-24 |
| Pull request | #994 (draft; part 4 marks it ready) | 2026-12-24 |
| CI | every part | 2026-12-24 |
| Issues | #234 (CO-20), with #235 (DB-09); part sub-issues #990 to #993 (label `part`) | 2026-12-24 |
| Criteria | CO-20.1 to CO-20.7, DB-09.1 to DB-09.7 (tests name them; the adviser ticks them at the fold) | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/checks-and-schemas`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#234] merge develop into feat/checks-and-schemas"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/checks-and-schemas/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Another session works on the playground (`routes/draw/`, `features/diagrams/`, `features/dashboard/`, the server's crate): change none of its files; in `diagram-editor.svelte` change only what a part needs.
- Both canvases show the same: the design preview gets each screen first, from the components in `canvas-ui/`, `tables-panel/` and `inspector/` which the real editor renders too, and behavior tests run the same steps on both pages. The preview's existing looks do not change where a table has no check and is in the default schema.
- Both cores give the same answers: a rule or an operation changes in Rust and in TypeScript with the shared fixtures.
- Sizes now (gzip): `core.wasm` about 372,500 of 400,000, `export.wasm` 243,701 of 250,360, first load 206,793 of 210,000, all JavaScript about 571,500 of 580,000. Write them in Handoff after every part.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-checks-in-the-core.md` | opus | #990 | Renames, deletes, the two rules, import, export and the databases' own answer (CO-20.4 to CO-20.7) |
| 2 | `part-02-checks-on-both-pages.md` | opus | #991 | The Check field, the Checks section and the badge, on the design preview and the editor (CO-20.1 to CO-20.3) |
| 3 | `part-03-schemas-in-the-core.md` | opus | #992 | Names in several schemas through import, export, rules and a dialect change (DB-09.4 to DB-09.7) |
| 4 | `part-04-schemas-on-both-pages.md` | opus | #993 | The Schema field and the prefix on the design preview and the editor; CHANGELOG and the pull request ready (DB-09.1 to DB-09.3) |

## Status

- [x] Plan drafted 2026-12-24.
- [x] Part 1 Checks in the core (2026-12-24)
- [ ] Part 2 Checks on both pages
- [ ] Part 3 Schemas in the core
- [ ] Part 4 Schemas on both pages

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/checks-and-schemas`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): new screens go into the design preview and the app in one task, without waiting for a look (owner, 2026-12-24; the owner may change what they look like). Reason: the owner's answer.
- D3 (2026-12-24, adviser): the canvas shows a check badge only on columns that have one and a schema prefix only outside the default schema, so diagrams without them look as before, pixel for pixel. Reason: the design preview is the reference.
- D4 (2026-12-24, part 1): a check's expression is never empty: `check.add`, `check.update` and an import refuse or leave out `""`, and CO-20.7's `empty_check` lists one of blanks. Reason: the file format asks for at least one character, so a diagram saved with an empty check did not open again; allowing it needs a new format version, and version 7 is code mode's.
- D5 (2026-12-24, part 1): a rename changes nothing while another column has the old name too, since the name then still means that one. Reason: a rename to a taken name and back would otherwise rewrite the other column's checks.
- D6 (2026-12-24, adviser): `check_unknown_column` lists a column's own check too, with the column among its objects; part 2 does it. Reason: a database refuses such a table either way, so the answer to part 1's open question is yes.

## Handoff

- Done: part 1, CO-20.4 to CO-20.7 in both cores. All 62 check runs passed on `d94ca892`; each `sql` job refused the six broken rows.
  - `operations/check_expressions.rs` and `check-expressions.ts` read a check's names in each dialect; `column.update` with a new name writes it in the checks of the table and its columns, in one undo step.
  - Rules `empty_check` and `duplicate_check_name` (errors) and `check_unknown_column` (a warning, table checks only). Object ids: the table, the column when the check is on one, then the check.
  - `fixtures/check-constraints/`: rename and unknown name cases, a script with its checks and exported SQL for each dialect, and rows each check refuses, which the `sql` job runs. Import and export needed no change but D4.
- Sizes in CI on `d94ca892` (gzip): `core.wasm` 383,587 of 400,000 (the reader, its word lists and the rules, about 11,000 more), `export.wasm` 243,759 of 250,360, first load 208,138 of 210,000, all JavaScript 575,959 of 580,000. Part 2's screens have under 2,000 bytes of first load, so load them later or make room.
- Checked by the adviser on 2026-12-24: every check on `730f2525` (part 1) passed. `develop` is merged in after it: the app's end-to-end tests run in six jobs.
- Left: parts 2 to 4.
- For part 2: the Check field must not send `""` (`invalid_op`): leaving it empty removes a draft or keeps the old text. MariaDB takes no name on a column's check, so the export writes a named one as the table's, and importing that gives a table check.
- Decisions: D1 to D5.
- Files: the two readers above, `mysql_reserved_words.rs` and `mysql-reserved-words.ts` (new lists), `validation/`, `fixtures/check-constraints/`, `fixtures/issues/checks.*`.
- Open questions: none (D6 answers part 1's).
