# code-mode Code mode (#291)

People write the schema as DBML in a code editor beside the canvas, and both follow each other: typing changes the diagram after a short pause, and a change on the canvas changes only its lines of the text, with every comment kept. It covers CM-01 to CM-12 in `docs/plans/acceptance/04-code-mode.md`, designed in `docs/plans/05-code-mode.md`.

The DBML parser, the mapping, the errors, the kept ids and the writer exist (`crates/dbtablesketch-core/src/dbml/`, plan in `docs/plans/archive/dbml-parser/`). This task connects them to the open document, turns canvas changes into text edits and builds the screens.

The work is ten parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue code-mode part N from docs/plans/tasks/code-mode/README.md.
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
| Worktree | `worktrees/code-mode` | 2026-12-24 |
| Branch | `feat/code-mode` from `origin/develop` at `5b0392bb`; each part pulls it first | 2026-12-24 |
| Commits | `<type>:[#291] summary` | 2026-12-24 |
| Pull request | #1005 (draft; part 10 marks it ready) | 2026-12-24 |
| CI | every part; its results are read by the next part (D53) | 2026-12-25 |
| Issues | #291 (CM-03), with #289, #290 and #292 to #300 (CM-01, CM-02, CM-04 to CM-12); part sub-issues #995 to #1004 (label `part`) | 2026-12-24 |
| Criteria | the open ones of CM-01 to CM-12; CM-03.1 to CM-03.4 and CM-05.1 to CM-05.3 are ticked (tests name them; the adviser ticks them at the fold) | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/code-mode`, push only to it, after every commit. Never merge into another branch, never rewrite history. Do not wait for CI at the end of a part: the next part begins with the check runs of the last commit and fixes what failed (D53). Read the commit's own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#291] merge develop into feat/code-mode"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/code-mode/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Until checks and schemas (#994) is merged another session changes `features/inspector/`, `features/tables-panel/`, `canvas-ui/table-card/` and `canvas-ui/image-export/`: leave those files alone in parts 1 to 5.
- The schema in the core is the only source of truth. The text is a view of it that is kept as the person wrote it; no path may change the schema from the text except `dbml.edit`, an import and an open.
- `core.wasm` does not get the parser (D11 of `docs/plans/04-decisions.md`): it stays in `dbml.wasm`, fetched when a text is first needed. The TypeScript core runs only in tests: it answers what the shared conformance checks need and no more.
- Text positions in the protocol are UTF-16 code units, as CodeMirror counts them; the parser counts bytes. One place converts, with a test that has emoji and letters outside ASCII before the change.
- The design preview gets each screen as the real editor does, from shared components, and behavior tests run the same steps on both pages. In Canvas view nothing on either page looks different from today but the enabled switch.
- Sizes on `develop` (gzip): `core.wasm` about 383,700 of 400,000 once #994 is in, `dbml.wasm` budget 177,955, first load 208,142 of 210,000, all JavaScript 578,017 of 580,000 (#994 raises it to 590,000). Write them in Handoff after every part.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-text-in-the-file.md` | opus | #995 | File format version 7 with `dbml_text`, in both cores (CM-03.7, the file's side) |
| 2 | `part-02-from-text-to-diagram.md` | opus | #996 | `dbml.get`, `dbml.edit` and the errors as events, in a worker (CM-03.5, CM-03.6 and CM-03.8, the core's side; CM-03.7) |
| 3 | `part-03-edits-of-tables-and-columns.md` | opus | #997 | Canvas changes of tables, columns and indexes as minimal text edits (CM-04.1 to CM-04.4, first half) |
| 4 | `part-04-edits-of-everything-else.md` | opus | #998 | Relationships, enums, groups, notes, schemas, undo and imports as text edits (CM-04.1 to CM-04.4) |
| 5 | `part-05-format-and-import.md` | opus | #999 | Format document, and imports into the text (CM-08.1, CM-09.1, CM-09.2, CM-10.3) |
| 6 | `part-06-the-code-editor.md` | opus | #1000 | CodeMirror with a DBML grammar as a chunk of its own, and the three views on both pages (CM-01, CM-02, CM-06.1, CM-06.3) |
| 7 | `part-07-both-ways-on-screen.md` | opus | #1001 | Typing changes the canvas and the canvas changes the text, with errors shown (CM-03.5, CM-04.5 to CM-04.7, CM-05.4 to CM-05.6) |
| 8 | `part-08-help-while-writing.md` | opus | #1002 | Autocomplete, keys and jumping between code and canvas (CM-06.2, CM-06.4, CM-07) |
| 9 | `part-09-format-files-and-links.md` | opus | #1003 | The Format button, imports in Split, the `.dbml` file and the DBML link (CM-08.2, CM-09.3, CM-10, CM-11) |
| 10 | `part-10-lines-and-the-whole.md` | opus | #1004 | Relationship names and ends from the text, and the pull request ready (CM-12) |

## Status

- [x] Plan drafted 2026-12-24.
- [x] Part 1 The text in the file (2026-12-24)
- [x] Part 2 From text to diagram (2026-12-24)
- [x] Part 3 Edits of tables and columns (2026-12-24)
- [x] Part 4 Edits of everything else (2026-12-24)
- [x] Part 5 Format and import (2026-12-24)
- [x] Part 6 The code editor (2026-12-24)
- [x] Part 7 Both ways on screen (2026-12-25; CI on its last commits still open, see Handoff)
- [x] Part 8 Help while writing (2026-12-25; CI on its commits still open, see Handoff)
- [x] Part 9 Format, files and links (2026-12-25; CI on its commits still open, see Handoff)
- [ ] Part 10 Lines and the whole

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/code-mode`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): the parser runs in `dbml.wasm` beside the core, and the text's edits are found by comparing the schema the text reads to with the document's schema, matched by id, not by handling each operation. Reason: one path then covers every command, undo, redo, import, paste and restoring a version, and a new operation needs nothing for code mode.
- D3 (2026-12-24, adviser): the text is brought up to date when somebody can see or keep it: at once while Code or Split shows, else before the document is written or read by another view. Reason: a diagram never opened in code pays nothing, and `dbml_text` stays null for it.
- D4 (2026-12-24, adviser): when `dbml.wasm` cannot load (offline, first use) a diagram with a kept text still opens, edits and saves; its text is brought up to date at the next chance, and it is never dropped for this. Reason: a person's comments may not be lost to a missing network.
- D5 (2026-12-24, adviser): new screens go into the design preview and the app in one task, without waiting for a look (owner, 2026-12-24; the owner may change what they look like). Reason: the owner's answer.
- D6 (2026-12-24, adviser): ten parts, core first. Reason: the screens need a sync that already keeps every byte.
- D7 (2026-12-24, part 1): a JSON export of a part of the diagram (`{ ids }`) and the document compare mode draws have `dbml_text: null`; a JSON export of the whole diagram is the file itself and keeps it. Reason: the text describes the whole diagram, so on a part it would read to another schema and be written again with a warning.
- D8 (2026-12-24, part 1): Make a copy puts the text into the copy's saved bytes (`giveDocumentDbmlText`), since pasting brings objects only; no operation sets `dbml_text`. Reason: only `dbml.edit`, an import and an open may tie the text to the schema.
- D9 (2026-12-24, part 2): the reader of `dbml.wasm` runs in the import worker and keeps only its last reading; the core keeps the text and the schema. The schema goes along only when the reader does not have it, and the reader answers with the objects that changed. Reason: measured on 2,000 tables, the schema is 9.3 MB as compact JSON and adds about 70 ms to an edit; a replaced worker then loses nothing.
- D10 (2026-12-24, part 2): the kept text is compared with the diagram at the first `dbml.get` after an open, not during the open. Reason: opening stays immediate and works without a network, and a diagram never seen as code fetches no `dbml.wasm`. A text with errors is left as it is, since it may be one that is being written.
- D11 (2026-12-24, part 2): an edit changes the kept text at once and is one revision of the document; what it changes in the diagram is a second one, with the undo step. Reason: whatever stops the reading, the text is there and is saved.
- D12 (2026-12-24, part 2): edits that wait while a reading runs are read together and are one undo step. Reason: one reading runs at a time, and the newest text is the one that counts.
- D13 (2026-12-24, part 2): `coreGzipBytes` 450,000, `totalGzipBytes` 1,290,000 and `dbmlGzipBytes` 295,610, by their rules (size plus 10% rounded up to 10 kB; size plus 5%). Reason: code mode needs it (owner, 2026-12-24), after `core.wasm` was made 12,000 bytes smaller than its first build.
- D14 (2026-12-24, part 2): `dbml.wasm` is built with `opt-level` 2, not for size, and the `missing_reference` rule finds tables by id. Reason: an edit took 510 ms on CI; reading was 141 ms on the laptop and is 62, and that one rule was 60% of the 70 ms every change of a 2,000 table diagram took. Level 3 is larger and no faster.
- D15 (2026-12-24, part 2): `issues` of an edit of the code, and of its undo and redo, comes after the answer and before the next request; the reader frees the last text's memory after its answer. Reason: with D14 alone the slowest edit took 299 ms on CI, too near the limit, and finding the issues was three quarters of the core's share.
- D16 (2026-12-24, part 2): the `dbmlSync` budget is 250 ms. Reason: the slowest edit on CI took 148 ms; times the spread of the runners (1,225 / 967) plus 10%, rounded up to the next 50, as the DBML import's budget was set.
- D17 (2026-12-24, part 3): the edits are made for the last text that was read, which says what the diagram had before the change, and what was typed since is moved behind them. Where both change one place, what was typed stays and is then read as an edit of the diagram. Reason: neither side is lost (CM-04.6), and a text with a mistake in it can still follow.
- D18 (2026-12-24, part 3): after a session's first `dbml.get` the kept text follows every change at once. Changes made before it wait with the schema they started from, kept once. Reason: the core cannot tell yet whether the code is on the screen; part 4 adds that and the save (D3).
- D19 (2026-12-24, part 3): a setting on a line of its own takes the comment on that line along. Reason: it is the comment of what goes, as with a column (CM-04.2).
- D20 (2026-12-24, part 3): a table's key columns count as not null when a text is compared with its diagram. Reason: the core allows a key that may be null and no text says it, so such a kept text was written again at every open.
- D21 (2026-12-24, part 3): when the diagram has what no text can say (two tables with one name), the smallest edits stay, with the mistake shown, and the text is not written again whole. Reason: that would lose every comment and mend nothing.
- D22 (2026-12-24, part 3): the reader keeps no syntax tree. Reason: it would save about 70 of the 180 ms a change takes on 2,000 tables, which nobody waits for, and would hold a tree of the whole text in memory all the time.
- D23 (2026-12-24, part 3): `dbmlGzipBytes` 381,300, its size plus 5% (owner, 2026-12-24). Reason: `dbml.wasm` now has the edits, the writer and the reading of changes. It was made 15,000 bytes smaller first, by reading its JSON in the core crate alone; less inlining saved 22,000 more but made reading a quarter slower.
- D24 (2026-12-24, part 4): the editor says when it shows the text: `dbml.get` starts it, the new `dbml.close` ends it. Only then the text follows at once and `dbml.edits` are sent. Reason: D3, and what parts 1 to 3 built keeps working as it was.
- D25 (2026-12-24, part 4): `serialize` and `export` of `json` wait until the text says what the diagram has, typed text too, and are then run again from the start. A reader that fails ends the wait at once, one that is silent after 3 s in the core worker; `new`, `open` and `close` end it as well. Reason: a saved text that is behind is written again at the next open, without its comments.
- D26 (2026-12-24, part 4): one reading makes edits of at most ten changes. Reason: each reads the text again, about 180 ms on 2,000 tables, and a reading is stopped after 10 s.
- D27 (2026-12-24, part 4): operations, undo and redo never touch `dbml_text`. A restored version brings its own text as an edit of its undo step; one without a text leaves the kept text, which follows. Reason: the undo of `document.replace` put an old text back that code mode knew nothing of.
- D28 (2026-12-24, part 4): a diagram without a kept text is written again after a change, and `dbml.edits` has the lines that differ, found in `core.wasm`. Reason: it needs no reader, and the text has to be the writer's.
- D29 (2026-12-24, part 4): the editor sends one `dbml.edit` at a time. Reason: one sent on top of an edit that is refused can name the revision the text got from the canvas, and would be made in a text the editor has not seen.
- D30 (2026-12-24, part 4): a sticky note without a name is renamed in the text (`note_2`) when its place changes. Reason: the place is all it is known by.
- D31 (2026-12-24, part 4): the shared conformance check of CM-03.7 moves a table where it changed a comment. Reason: it expected the text to stay behind after a change of the schema, which the TypeScript core still does, since it has no parser.
- D32 (2026-12-24, part 5): `dbml.format` names a revision and answers with changes of white space; the editor makes them and sends them as any edit. Reason: it is then one undo step of the editor (CM-08.2), and a formatting touches neither the text nor the diagram by itself.
- D33 (2026-12-24, part 5): the formatter keeps the lines as they are but for a block's braces, which get lines of their own; a block the app does not read yet keeps the spaces inside its lines and a front matter all of its text. When a line of its own would make a block's header of what was none (`Table a { ref: x }`), it changes nothing. Reason: a formatted text has to read as the same diagram.
- D34 (2026-12-24, part 5): a DBML import carries its text, and `open` or an `import.apply` into a diagram without objects or code keeps it, in the diagram's dialect. Reason: links and the tools pages make a new diagram with `import.apply` (CM-09.2). A text with a mistake stays as it is, as an opened one does.
- D35 (2026-12-24, part 5): an edit inside one table, or of a comment between blocks, is read alone; anything another block could depend on takes the whole text. Reason: it gives the same as a whole reading (a test compares both over random edits), and the reader keeps only the text and where its blocks stand, no tree (D22).
- D36 (2026-12-24, part 5): `dbmlGzipBytes` 406,600, its size plus 5% (owner, 2026-12-24). Reason: `dbml.wasm` has the formatter (about 2,200 bytes) and the reading of one table (about 9,000). Keeping shared functions in one copy did not make it smaller.
- D37 (2026-12-24, part 5): the `dbmlSync` test times the edit of one table against its budget, and reports an edit that takes the whole text beside it. Reason: the first is what typing in a table costs now; the second shows what is left.
- D38 (2026-12-24, adviser): CM-03.6 stays as it is worded, so the reading of the whole text is held to 300 ms, the most it allows, beside the 250 ms of one table. Reason: a criterion is not reworded to fit a test, and the whole reading is what an import, a paste or a renamed table costs.
- D39 (2026-12-24, part 6): `codeEditorGzipBytes` 130,000, its size plus 10% rounded up to 10 kB, and `totalGzipBytes` more by the same 130,000 (owner, 2026-12-24). Reason: CodeMirror with the grammar is 117,404 bytes, in a chunk of its own; the first load did not grow.
- D40 (2026-12-24, part 6): the parser lezer-generator writes from `dbml.grammar` is committed, and a test compares it with the grammar. Reason: neither the build, the type check nor the tests then need a step before them.
- D41 (2026-12-24, part 6): the idle prefetch leaves the code editor out, so its first showing needs the network and says so with Try again. Reason: CM-01.4 wants it loaded only when Code or Split is first chosen.
- D42 (2026-12-24, part 6): the chosen view is remembered also where it cannot show: a phone and presenting show the canvas (`LayoutState.shownView`), and the choice comes back after. Reason: the choice is the person's, the room is not.
- D43 (2026-12-24, part 6): nothing can be typed in the real editor yet, without the words Read only, while the design preview's text can be typed in and changes nothing. Reason: the edits come with part 7, and `develop` gets both at once.
- D44 (2026-12-24, part 6): a version's page has the switch too, starts with the remembered view and remembers nothing. Reason: CM-02.4 names a version preview, and VH-03.2 lets its page write nothing.
- D45 (2026-12-25, part 7): `totalGzipBytes` 760,000 (755,211 measured), the rule of the raises before it. Reason: the sync, the errors and the schema's pause are 13,000 bytes, of which 6,800 in the code editor's chunk, whose budget stays.
- D46 (2026-12-25, part 7): the core session asks the editor for typed text itself: `CoreSession.codeWriter` is sent before an `apply`, an import and a layout, and waited for (3 s at most) before `serialize`, an export, an undo and `whenEditsSettle`; `isDirty` counts it. Reason: every save, draft, copy and way out goes through these, so no caller can forget it.
- D47 (2026-12-25, part 7): a code with errors is followed also while its editor is hidden, until they are gone. Reason: the canvas waits for them (CM-04.7), so somebody has to hear when they are mended.
- D48 (2026-12-25, part 7): while the schema waits, whatever is not a `layout.` operation is refused in `applyEdit`, and commands, menus and fields are disabled; undo, redo and restoring a version go on. Reason: the text follows those, and they can be the way out of a mistake.
- D49 (2026-12-25, part 7): the list under the editor has the notices too, so it shows without errors when there is a notice; the header counts errors alone. Reason: a notice only on hover cannot be reached with the keyboard.
- D50 (2026-12-25, part 7): typed code that goes over the playground's table cap is told and not refused. Reason: refusing would take away what was typed.
- D51 (2026-12-25, part 7): the design preview sends its diagram to a core session of its own as `document.replace`, and takes back only what the code changed. Reason: the preview's own state stays the one its canvas uses. One difference stays: an undo there is a change of the diagram, so it does not bring back the comments of a deleted table, or take back blank lines typed around a new one.
- D52 (2026-12-25, part 7): a test that holds a time is a `*.timing.test.ts`, which Vitest runs after the others and alone. Reason: VH-05.1 failed on a busy runner by the tests beside it; its limit stays.
- D53 (2026-12-25, owner): a part does not wait for CI at its end. It pushes, says in Handoff that CI is open, and ends; the next part begins with those check runs and fixes what failed. Reason: the owner's rule.
- D54 (2026-12-25, part 8): the new request `dbml.locate` gives the block of a table, or what stands at a place. The reader is told a name or tells the names it found, and `core.wasm` turns names into ids. Reason: the reader then needs nothing of the diagram and keeps its last reading; a text with errors can be searched too.
- D55 (2026-12-25, part 8): autocomplete takes the names of tables, columns and enums from the text, by the editor's syntax tree, and only the types from the core's catalog. Reason: a table typed a moment ago, or beside a mistake, is not in the diagram yet. The block around the cursor is found by its braces, since an unfinished line takes the next block along in the tree.
- D56 (2026-12-25, part 8): the list closes once a whole keyword, setting or type is typed, and none opens by itself while a column's name is typed. Reason: Enter then makes a new line. Ctrl+Space opens it anyway.
- D57 (2026-12-25, part 8): `codeEditorGzipBytes` 150,000 (135,981 measured) and `totalGzipBytes` 770,000 (768,681 measured), by the rules before. Reason: `@codemirror/autocomplete` and the jumps (owner, 2026-12-24).
- D58 (2026-12-25, part 8): a cursor that rests 120 ms selects its block, and only in Split; a table is out of view when the middle of its header is. A list click finds the block in Code view too. A `ref` on a column belongs to its table's block. Reason: arrow keys through a text would select every table on the way.
- D59 (2026-12-25, part 9): `export` of `dbml` with the scope `all` gives the kept text, waited for as `serialize` does (D25); a part of the diagram, and a diagram without a kept text, get the writer's. Reason: CM-10.1, with nothing new in the protocol.
- D60 (2026-12-25, part 9): a code with errors, or an empty one, gets no DBML link and the reason is told. Reason: such a link opens nothing (PG-04.5).
- D61 (2026-12-25, part 9): Shift+Alt+F is an event handler of the editor and a command beside it, not a key of CodeMirror's keymap. Reason: CodeMirror leaves Option with a letter to typing on macOS. In another text field the keys type, as they did.
- D62 (2026-12-25, part 9): the writer puts no blank line at the top of a table without columns. Reason: Format took it away, and formatting the writer's output may change nothing (CM-08.1).
- D63 (2026-12-25, part 9): `totalGzipBytes` 780,000 (771,235 measured), by the rule of the raises before it. Reason: Format, Download and the link (owner, 2026-12-24).
- D64 (2026-12-25, part 9): the design preview's Export writes DBML too, by the core that has its code. Reason: CM-10.1 runs the same steps on both pages. Its other formats but JSON still come with the editor.
- D65 (2026-12-25, part 10): the design preview holds many to many relationships, a relationship's name and any line color, and draws them as the real canvas does. Reason: CM-12 runs on both pages, and until now the preview drew no `<>` line, no name and only the 12 colors of the palette. Its sample has none of them, so it looks as before.
- D66 (2026-12-25, part 10): the shortcuts dialog has a section Code editor. Reason: several of its keys do something else on the canvas (Mod+F, Mod+/).

## Handoff

- Part 10 is under way: the tests of CM-12 (`code-mode-relationships.spec.ts`), the long test (`code-mode-whole.spec.ts` on the static build, on a server and on `/draw`), the shortcuts and the CHANGELOG are in; CI on them is open. What follows is part 9's handoff.

- Done: part 9. Format (CM-08.2), Download (CM-10.2) and Copy DBML link (CM-11.1, and CM-11.2 but for snapshot links) are in the code editor's header, Format and the link in the command palette too, on both pages. Export > DBML of the whole diagram is the code as written (CM-10.1). An import in Split needed no change and has its tests (CM-09.3).
- CI is still open on part 9's commits, and its end-to-end tests have not run anywhere yet. Part 10 begins with the check runs of the head commit. Local and passing: every Vitest and script test, `cargo test` of the core and its harness, the conformance suite against the native core, both clippy runs, the type check, lint of the changed files, the build within its budgets.
  - On `8d2ed0c4`, part 8's head, only `e2e (app 2/6)` failed (and `passed`, which sums up); its three tests are the ones below.
  - Look first at: `code-mode-format.spec.ts` and `code-mode-files.spec.ts` (new), the last test of `tests/server/diagram-links.spec.ts` (CM-11.1 and CM-11.3 on the server build), CM-06.4 in `code-mode-keys.spec.ts` and CM-07.1 in `code-mode-jump.spec.ts` (mended).
- Part 9 began with the check runs of `8d2ed0c4` and fixed what part 8 broke: Undo stayed enabled on the real editor after a comment was typed, since what is on its way was not reactive (CM-06.4), and the test of a second click on a table (CM-07.1) expected the cursor's line to leave the page, which CodeMirror always keeps there.
- Files: in `apps/web/src/lib/`, `features/code-mode/code-actions.ts` (`CodeActions`, `createCodeCommands`) and `code-action-buttons.svelte`, `features/diagram-links/dbml-link.ts` (`dbmlLinkOf`), `features/sharing/copy-text.ts` (the same file as on `feat/docs-view`, so the merge is clean). `CodeSync` has `format` and `wholeText`, `CodeSource` `format` and `wholeText`, `CoreSession` `formatCode` and `wholeCode`, `AttachedEditor` `replace`, `PreviewCodeSource` `dbmlFile`. In the core: `export/dbml_exporter.rs`, `export/export_requests.rs`, `dbml/write_dbml.rs`.
- A version's page and a shared diagram have no jumps and none of the new buttons: `CodePane` gets no `jump` and no `actions` there.
- Checked by the adviser on 2026-12-25: every check on the head commits of parts 1 to 6 passed; parts 7 and 8 are reviewed, the red tests of `8d2ed0c4` are fixed in `f1e89083`; part 9 is reviewed while part 10 runs, and what is found comes to its session.
- Left: part 10. The snapshot links' plan adds the snapshot link to the message of CM-11.2 (`CodeActions.copyLink`); until then it offers Save to file alone, so CM-11.2 stays unticked.
- Not covered: a file whose code has a mistake, or is of another schema, and whose code was never shown (D10): its export and its link are the kept text, without a word about the mistake. An undo of an import on the design preview can leave a blank line in the code (D51); the real editor gives the text back byte for byte.
- In end-to-end tests: `recordCodeMessages` keeps the `dbml.*` messages of the page and its core; the canvas region takes no `.focus()`, so click empty canvas to leave the editor; `wholeCode`, `putCursorBehind` and `textAroundCursor` in `code-mode-pages.ts` read the editor's own state, since the page holds only the lines in view.
- Good to know: the generator shares equal repeats between rules, also between ones that skip line ends and ones that do not; `dbml.grammar` says how it is avoided. In an end-to-end test type into the find field with `pressSequentially`: CodeMirror takes its text at a key, not at a `fill`. Never run Prettier from `apps/web`: it then reads no `.prettierignore` and rewrites the glue of the WebAssembly modules, which the build refuses.
- Still true: no operation changes a relationship's optional sides or its ends; the text follows them when a restored version or an undo does. A member that moves to another group, and a relationship that moves to a `Ref` of its own, lose the comment on their old line. When a save had to go on without its text (D25) and the tab closes before the next one, the next open writes the text again with the warning of CM-03.7. A text with records at the top, or with a notice that names a line, is always read whole.
- A diagram opened with a mistake in its code follows the canvas only once the code is shown: nobody reads the text before (D10), so until then the canvas can change what the mended text later says otherwise.
- Decisions: D1 to D64.
- In the code editor Mod+I selects more of the text (CodeMirror), so it opens Import only from outside of it.
- Speed on CI before part 8, 2,000 tables: no task over 50 ms while typing beside the canvas; the slowest edit of one table 64 ms of 250, the slowest that takes the whole text 153 ms of 300.
- Sizes (gzip, on the laptop): the code editor 136,092 of 150,000, all JavaScript 771,235 of 780,000, `core.wasm` 446,771 of 450,000 (nearly full), `dbml.wasm` 390,886 of 406,600, `core.wasm` and `import.wasm` together 1,202,713 of 1,290,000. Measure with nothing else running: the script tests write to the same build folder.
- A conformance check that is new or renamed goes into `crates/dbtablesketch-core-harness/passing-checks.txt` too; only the Ubuntu Rust job reads that list. A timing test that fails beside others belongs in `.config/nextest.toml`.
- Before pushing Rust, run `cargo clippy -p dbtablesketch-core --all-targets --no-default-features --locked -- -D warnings` too: CI builds the core without the parser. The tests in `crates/dbtablesketch-wasm/tests` need the modules in `target/wasm-modules`.
- Setup: a new worktree needs `bunx --bun svelte-kit sync` in `apps/web`, and `bun run build:wasm` there with `WASM_BINDGEN` set to the binary under `~/prefetch/dbtablesketch/wasm-bindgen/`; without them the web tests time out.
- Open questions: none.
