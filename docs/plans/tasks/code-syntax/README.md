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
- [x] Part 1 The setting in the core (2026-12-25)
- [x] Part 2 The comment and the change (2026-12-25; CI on its commit still open)
- [ ] Part 3 The side of the editor
- [ ] Part 4 On both pages

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/code-syntax`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): the default is `separate`, as today. Reason: no diagram's code changes by an update.
- D3 (2026-12-25, adviser): a relationship a column's `ref` cannot say in full stays a `Ref`. Reason: a setting must never lose an action, a name or a color.
- D4 (2026-12-25, adviser): the comment is part of the shown text only while the diagram was never edited in code. Reason: the person's own text is theirs.
- D5 (2026-12-25, part 1): copied DBML (the plain text of the clipboard) follows the setting too. Reason: it is the writer's text (CM-13.2).
- D6 (2026-12-25, part 1): with Separate, a relationship in a column that is moved to another column on the canvas becomes a `Ref`, as before. Reason: its setting cannot stay on the old column, and a place that is written new follows the setting.
- D7 (2026-12-25, part 2): applying the other choice leaves a relationship where it is when a comment stands beside it that would go with it: above, behind or inside its `Ref` line, or beside its `ref` setting in a list over several lines. A comment behind a column's `]` is the column's, so its `ref` moves. A `Ref` block of which every line could move stays whole when the block has a comment of its own. Reason: a person's text is worth more than the setting.
- D8 (2026-12-25, part 2): a relationship that the text says twice stays in both places. Reason: only the first is on the diagram, and taking one out would drop a line the person wrote.
- D9 (2026-12-25, part 2): `coreGzipBytes` goes from 450,000 to 452,000. Reason: the core is 449,962 bytes with the comment and the choice, 38 bytes under the old budget.
- D10 (2026-12-25, part 2): with errors in the code the whole `apply` that changes `code_relationships` is refused, not only that field. Reason: Apply is one undo step, and leaving a setting out in silence would look applied. One with the same value passes, so the dialog can send all its settings while the choice is disabled.
- D11 (2026-12-25, part 2): DBML imported into an empty diagram while the editor shows the comment takes its place, and undo gives the comment back as the kept text. Reason: undo gives back what stood there.

## Handoff

- Done: part 2. The shown code of a diagram never edited in code starts with the syntax comment (29 lines, `SYNTAX_COMMENT` in `crates/dbtablesketch-core/src/code_mode/syntax_comment.rs`, the one place of its text). A change of `code_relationships` moves the relationships of the kept text as edits of its own undo step, both ways; undo and redo give the text back byte for byte.
- Tests: CM-13.4 in `code_mode/relationship_choice_tests.rs` and `dbml/edits/relationship_place_tests.rs` (every DBML fixture there and back), CM-14.2 to CM-14.4 in `code_mode/syntax_comment_tests.rs`. Local checks pass: the core, server, harness and wasm tests, the module tests, the web unit tests, clippy and `bun run check`. `sql_format::tests::the_time_grows_with_the_text_and_not_with_its_square` measures time and failed in two of the full runs on the busy laptop; alone it passes, and nothing here touches it.
- CI: part 1's commits had no failed check when part 2 ended, but seven e2e jobs of `1f9e34c6` were still running and part 2's push may cancel them. CI on part 2's own commit is open: part 3 reads it first. Three e2e files were changed for the comment and not run locally (`code-mode-editor.spec.ts`, `code-mode-files.spec.ts`, `code-mode-whole-steps.ts`); the others were read and should pass as they are.
- Checked by the adviser on Part 2 checked by the adviser: Status, Handoff, decisions D7 to D11 and the comment read (2026-12-25).
- Left: parts 3 and 4.
- For part 4:
  - The refusal is `invalid_op` with "Fix the errors in the code to change where relationships are written."; the dialog should disable the choice with CM-04.7's message before it comes to that.
  - The comment cannot be folded yet: the editor folds only blocks in braces (`foldNodeProp` in `apps/web/src/lib/features/code-mode/dbml-language.ts`). CM-14.3 says it can be folded, so part 4 adds folding for a run of `//` lines. Then `code-mode-editor.spec.ts` (CM-06.3, "a block folds from the gutter") must fold the enum and not the first line that folds.
  - The changelog has the comment; the line for the setting comes with the dialog.
  - Code that was opened from a file with errors and never shown in the editor has not been read, so the choice is not refused there; the setting changes and the text stays as it is.
- Sizes, gzip, of the budget: `core.wasm` 449,962 of 452,000 bytes, `dbml.wasm` 399,537 of 406,600, `export.wasm` 244,433 of 250,360.
- Decisions: D1 to D11.
- Files: `crates/dbtablesketch-core/src/code_mode/` (`syntax_comment.rs`, `text_sync.rs`, `code_requests.rs`, `code_reader.rs`, `code_session.rs`), `dbml/edits/` (`mod.rs`, `relationships.rs`, `text_changes.rs`), `editing/apply.rs`, `docs/plans/09-core-interface.md`, `performance-budgets.json`.
- Open questions: none.
