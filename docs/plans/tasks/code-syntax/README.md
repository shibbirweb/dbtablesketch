# code-syntax Relationships in the column, the syntax on top and the editor's side (#1064)

The owner asked for three things in Code mode (2026-12-25): a comment at the top that shows the syntax, a choice in Diagram settings of where relationships are written, and a preference for the editor's side in Split. It covers CM-13, CM-14, CM-01.5 and CM-01.6 in `docs/plans/acceptance/04-code-mode.md`.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue code-syntax part N from docs/plans/tasks/code-syntax/README.md.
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
| Worktree | `worktrees/code-syntax` | 2026-12-25 |
| Branch | `feat/code-syntax` from `origin/develop` at `821081be`; each part pulls it first | 2026-12-25 |
| Commits | `<type>:[#1064] summary` | 2026-12-25 |
| Pull request | #1070 (draft; part 4 marks it ready) | 2026-12-25 |
| CI | every part | 2026-12-25 |
| Issues | #1064 (CM-13), with #1065 (CM-14) and CM-01 (#289); part sub-issues #1066 to #1069 (label `part`) | 2026-12-25 |
| Criteria | CM-13.1 to CM-13.5, CM-14.1 to CM-14.4, CM-01.5, CM-01.6 (tests name them; the adviser ticks them at the fold) | 2026-12-25 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/code-syntax`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1064] merge develop into feat/code-syntax"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/code-syntax/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- `core.wasm` and `dbml.wasm` are near their budgets: reuse the edits that are there before writing new ones, and put the sizes in Handoff.
- Both pages (the design preview and the app) get the setting and the comment from shared components; behavior tests run the same steps on both.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-setting-in-the-core.md` | opus | #1066 | The setting in the file format, and the writer and the edits that follow it (CM-13.2, CM-13.3, CM-13.5) |
| 2 | `part-02-the-comment-and-the-change.md` | opus | #1067 | The comment on top, and applying the other choice (CM-13.4, CM-14 in the core) |
| 3 | `part-03-the-side-of-the-editor.md` | opus | #1068 | Code left or right in Split, by a preference (CM-01.5, CM-01.6) |
| 4 | `part-04-on-both-pages.md` | opus | #1069 | The setting in the dialog, tests on both pages, the pull request ready (CM-13.1, CM-13.4, CM-14.1) |

## Status

- [x] Plan drafted 2026-12-25.
- [x] Part 1 The setting in the core (2026-12-25; CI on its commit still open)
- [ ] Part 2 The comment and the change
- [ ] Part 3 The side of the editor
- [ ] Part 4 On both pages

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/code-syntax`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): the default is `separate`, as today. Reason: no diagram's code changes by an update.
- D3 (2026-12-25, adviser): a relationship a column's `ref` cannot say in full stays a `Ref`. Reason: a setting must never lose an action, a name or a color.
- D4 (2026-12-25, adviser): the comment is part of the shown text only while the diagram was never edited in code. Reason: the person's own text is theirs.
- D5 (2026-12-25, part 1): copied DBML (the plain text of the clipboard) follows the setting too. Reason: it is the writer's text (CM-13.2).
- D6 (2026-12-25, part 1): with Separate, a relationship in a column that is moved to another column on the canvas becomes a `Ref`, as before. Reason: its setting cannot stay on the old column, and a place that is written new follows the setting.

## Handoff

- Done: part 1. `settings.code_relationships` (`separate`, `in_column`) is format version 8, in Rust and TypeScript, with upgrade steps, fixtures and generated types. `write_dbml_as(schema, code_relationships)` writes the whole text; `write_dbml(schema)` is the same with Separate. Local checks pass: every core, server, harness and wasm test, the web and package unit tests, `bun run check`.
- CI: the commit part 1 started from (`f3161d01`) had no failed check, but its e2e jobs were still running. CI on part 1's own commit is open: part 2 reads it first. The e2e specs were changed for version 8 and were not run locally.
- Checked by the adviser on Part 1 checked by the adviser: Status, Handoff and the whole core diff read; nothing to correct (2026-12-25).
- Left: parts 2 to 4.
- For part 2:
  - `fits_in_column(relationship)` in `write_dbml.rs` is the one rule for what a column can say. `DbmlWriter::write_in_columns(relationships)` tells the writer which ones stand in columns; `ref_settings` and `is_in_column` read that.
  - In the edits, `MovedRelationships.to_write` has the new and the moved relationships; `from_blocks` has those that were in a `Ref` and stay in one. Applying the other choice has to put relationships in `to_write` whose place is still good, take their old place out, and leave `from_blocks` out for them.
  - The reader gets the setting in `CodeWriting.code_relationships`, read from the diagram when the reading starts.
  - Not done, on purpose: a `settings.update` that changes the setting does not touch the text yet. `change_since_known` sees no change in it, so the writer's text of a diagram never edited in code (`written_text`) stays in the old form until the next change of the schema.
- Sizes, gzip, of the budget: `core.wasm` 448,186 of 450,000 bytes (1,814 left, so part 2 has to reuse code or raise it), `dbml.wasm` 393,407 of 406,600, `export.wasm` 244,443 of 250,360.
- Decisions: D1 to D6.
- Files: `crates/dbtablesketch-core/src/dbml/write_dbml.rs`, `dbml/edits/` (new tests in `relationship_place_tests.rs`), `code_mode/`, `file_format/upgrade_steps/from_7_to_8.rs`, `packages/file-format/`.
- Open questions: none.
