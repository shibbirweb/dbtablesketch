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
| CI | every part | 2026-12-24 |
| Issues | #291 (CM-03), with #289, #290 and #292 to #300 (CM-01, CM-02, CM-04 to CM-12); part sub-issues #995 to #1004 (label `part`) | 2026-12-24 |
| Criteria | the open ones of CM-01 to CM-12; CM-03.1 to CM-03.4 and CM-05.1 to CM-05.3 are ticked (tests name them; the adviser ticks them at the fold) | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/code-mode`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#291] merge develop into feat/code-mode"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/code-mode/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Until checks and schemas (#994) is merged another session changes `features/inspector/`, `features/tables-panel/`, `canvas-ui/table-card/` and `canvas-ui/image-export/`: leave those files alone in parts 1 to 5.
- The schema in the core is the only source of truth. The text is a view of it that is kept as the person wrote it; no path may change the schema from the text except `dbml.edit`, an import and an open.
- `core.wasm` does not get the parser (D11 of `docs/plans/04-decisions.md`): it stays in `dbml.wasm`, fetched when a text is first needed. The TypeScript core runs only in tests: it answers what the shared conformance checks need and no more.
- Text positions in the protocol are UTF-16 code units, as CodeMirror counts them; the parser counts bytes. One place converts, with a test that has emoji and letters outside ASCII before the change.
- The design preview gets each screen as the real editor does, from shared components, and behavior tests run the same steps on both pages. In Canvas view nothing on either page looks different from today but the enabled switch.
- Sizes on `develop` (gzip): `core.wasm` about 383,700 of 400,000 once #994 is in, `dbml.wasm` budget 177,955, first load 208,142 of 210,000, all JavaScript 578,017 of 580,000 (#994 raises it to 590,000). Write them in Handoff after every part.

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
- [ ] Part 4 Edits of everything else
- [ ] Part 5 Format and import
- [ ] Part 6 The code editor
- [ ] Part 7 Both ways on screen
- [ ] Part 8 Help while writing
- [ ] Part 9 Format, files and links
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

## Handoff

- Done: part 3. A change on the canvas is answered as before, then its edits of the kept text come as `dbml.edits`, each in the undo step it belongs to; the contract is in `docs/plans/09-core-interface.md`, Code mode.
- Files: the edits are in `crates/dbtablesketch-core/src/dbml/edits/`. `mod.rs` (`follow_schema`: edits, reads again, then objects written anew, then the whole text; `differing_ids`), `names.rs` and `references.rs` (every place that names a table, column or enum), `tables.rs` (`arrange_lines`: order, new and deleted lines), `columns.rs` (`SettingEdits`), `table_parts.rs` (notes, indexes, checks), `records.rs`, `other_objects.rs` (relationships, enums, groups, notes, places of new blocks), `text_changes.rs` (lines, lists, indentation, line ends). `write_dbml.rs` writes single lines through `DbmlWriter`.
  The sync is in `code_mode/text_sync.rs` (the queue `PendingText`, `prepare_text_for_change`, `document_changed`, `take_in_edits`). A reading request with `writing` asks for edits; the TypeScript side passes it on unchanged. `HistoryEntry.texts` holds the text's side of every undo step; `code_change` took the place of `code_step`.
- Tests: `dbml/edits/tests.rs` (one per command with four spaces, tabs and Windows line ends, and random commands on every fixture, the shop and random schemas with no object written anew), `code_mode/tests.rs` (undo, redo, typing meanwhile, changes before the first `dbml.get`, a reader that is replaced or fails, 60 random rows), and one through the real workers in `code-mode-worker.test.ts`.
- Checked by the adviser on 2026-12-24: every check on `17db464a` (part 1), `88c93b32` (part 2) and `8318697a` (part 3) passed; the budgets of D13 and D23 are accepted.
- Left: parts 4 to 10. CM-04.1, CM-04.3 and CM-04.4 have tests for tables, columns and indexes only; part 4 completes them.
- For part 4:
  - Already edited in place: renames everywhere, deleted relationships in all three forms, group members, a group's name, color and note, a sticky note's name and content, checks, records that lose a column. New objects of every kind are placed as CM-04.3 says.
  - Still written anew as a whole object, without counting as a fallback: a changed relationship (its own `Ref` line is replaced, a `ref` setting moves to a new `Ref`), an enum whose values or note changed, records with other values. These lose comments inside the object.
  - Not there: the `Project` block's name and note; `dbml.edits` for a diagram without a kept text (its text is only written again at the next `dbml.get`); whether the code is on the screen; bringing the text up to date before a save. Until then a save can hold a text that is behind when it comes before the edits, and the next open writes it again with its comments lost.
  - A deleted first line of a `Ref name { }` block with several lines gives its name to the next line; the text is then read again and that relationship is written anew.
  - A text opened with a mistake does not follow a change on the canvas, which CM-04.7 disables; once the mistake is mended, the text wins.
- For part 6 and 7: send `dbml.edit` with a `text_revision` one higher for each edit sent; an edit that changes nothing leaves the revision, so do not send one. `dbml.edits` raises it too, so an edit sent before that event was seen fails with `conflict` and has to be moved behind it and sent again. `dirty` follows a comment at once; `changed` comes only when the diagram changed.
- Decisions: D1 to D23.
- Sizes (gzip): `core.wasm` 431,129 of 450,000 (418,138 before; the queue and the changes as JSON), `dbml.wasm` 363,058 of 381,300 (281,709 before), `core.wasm` and `import.wasm` together 1,186,982 of 1,290,000, all four about 1,794,000 of 2,000,000. JSON types read or written in both the core crate and the wasm crate are compiled twice: keep it in the core (`CodeReader::read_json`).
- Speed, 2,000 tables and 1.44 MB. An edit of the code: 148 ms at most on CI (part 2), budget 250. A change on the canvas until its text follows: about 180 ms natively on the laptop, 140 of them reading the text before and after (`cargo run --release -p dbtablesketch-core --example dbml_speed`); the canvas has its answer before.
- Setup: a new worktree needs `bunx --bun svelte-kit sync` in `apps/web`, and `bun run build:wasm` there with `WASM_BINDGEN` set to the binary under `~/prefetch/dbtablesketch/wasm-bindgen/`; without them the web tests time out.
- Open questions: none.
