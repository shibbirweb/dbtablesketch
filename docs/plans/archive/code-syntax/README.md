# code-syntax Relationships in the column, the syntax on top and the editor's side (#1064)

The owner asked for three things in Code mode (2026-12-25): a comment at the top that shows the syntax, a choice in Diagram settings of where relationships are written, and a preference for the editor's side in Split. It covers CM-13, CM-14, CM-01.5 and CM-01.6 in `docs/plans/acceptance/04-code-mode.md`.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue code-syntax part N from docs/plans/archive/code-syntax/README.md.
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
- [x] Part 3 The side of the editor (2026-12-25; CI on its commit still open)
- [x] Part 4 On both pages (2026-12-25; #1070 is marked ready once every check on its commit has passed)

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
- D12 (2026-12-25, part 3): a view preference is written together with the others as they are stored at that moment, not as this tab read them. Reason: a tab opened earlier would put back the side another tab changed.
- D13 (2026-12-25, part 3): on the right the divider is the first thing in the editor's region, not the last. Reason: it is at the editor's left edge, and Tab goes from left to right (CM-01.6).
- D14 (2026-12-25, part 4): the preview's undo of its newest change is the undo of its core. Reason: sent as a new change, it gave the relationships back in another order, and CM-13.4 wants every line as it was.
- D15 (2026-12-25, part 4): lines with only a `//` comment that stand below each other fold at the first one, anywhere in the code. Reason: CM-14.3 calls the syntax ordinary code, so any comment folds as it does.
- D16 (2026-12-25, adviser): once the user docs (#1048) are on `develop`, part 4 merges them in and updates `reference/file-format.md`, `reference/dbml.md`, `editor/code-mode.md` and `editor/databases.md` in `docs/wiki/`. Reason: they describe what works, and the file format page's test reads the current version.
- D17 (2026-12-25, part 4): `totalGzipBytes` of the bundle goes from 820,000 to 830,000. Reason: CI measured 820,029 bytes with the choice in Diagram settings and the folding of comments, 29 over, and `develop` was that close already; both are a few hundred bytes from parts that are there.

## Handoff

- Done: part 4. Diagram settings has "Relationships in code" (Separate, In the column) with an example each, the hint and, while the code has errors, CM-04.7's message with the choice disabled. The dialog is shared: `codeRelationships` in `DiagramSettingsValues`, the words in `editor-messages.ts`. The preview keeps the setting in its own settings and sends it with its document (`preview-code-document.ts`, `preview-code-source.ts`). A run of `//` lines folds (`dbml-language.ts`).
- Tests: CM-13.1, CM-13.4, CM-14.1 and CM-14.3 in `apps/web/tests/e2e/code-mode-syntax.spec.ts` on both pages, with a save and a reload in the real editor; the code they use is in `relationship-places.ts`, which `preview-code-source.test.ts` reads too. The Diagram settings steps, on a server too, know the new field. The web unit tests, the format, the linter and the types pass locally; the e2e tests were not run locally.
- CI: the run of `868c2a85` passed but for two that the merge of `develop` (`d3fe99f3`) and this commit mend: DC-01.6 by #1072, and TH-04.4 for the code editor, eight axe runs that a slow runner did not finish in 30 seconds and that have 120 now. The checks of the merge are open.
- User docs (D16): `docs/wiki/` has version 8 of the file format, both places of a relationship, the syntax on top and the side of the editor. `user-docs-dbml-examples.test.ts` puts its examples in the place of the comment.
- Left: nothing in the plan. While #1070 is a draft, its checks are still open or one failed; the adviser merges once it is ready.
- Open questions: none that block. Kept from part 2 for the adviser: code opened from a file with errors and never shown in the editor has not been read, so the choice is not refused there; the setting changes and the text stays as it is.
- Sizes, gzip, of the budget, with AdonisJS merged in: `core.wasm` 449,987 of 452,000 bytes, `import.wasm` 756,314 of 820,000, `dbml.wasm` 399,537 of 406,600, `export.wasm` 256,945 of 269,700, all JavaScript 821,151 of 830,000. No budget rose for the merge.
- Decisions: D1 to D17.
- Files: part 4 `apps/web/src/lib/features/canvas-ui/diagram-settings*`, `features/diagrams/diagram-settings*`, `features/design-preview/` (`diagram-settings-dialog.svelte`, `preview-code-document.ts`, `preview-code-source.ts`), `features/code-mode/dbml-language.ts`, `i18n/editor-messages.ts`.
