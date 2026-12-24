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
- [ ] Part 3 Edits of tables and columns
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

## Handoff

- Done: part 2. `dbml.get` and `dbml.edit` answer through `crates/dbtablesketch-core/src/code_mode/`, in process natively and through `dbml.wasm` in the app; the contract is in `docs/plans/09-core-interface.md`, Code mode. Events: `dbml.diagnostics` (with `severity`), `dbml.edits` (undo and redo) and `dbml.rewritten`.
- Files: `code_session.rs` (what was read, the edits since the last step, moving a step's text through undo and redo), `code_requests.rs` (the requests, taking in a reading, the undo step), `text_edit.rs` (edits in bytes; the one place that converts to and from UTF-16, `from_changes` and `to_changes`; `then` merges two edits, `after` moves one behind another), `schema_change.rs` and `document_change.rs` (a change that turns around), `new_object_places.rs`, `code_reader.rs` (in `dbml.wasm` only). In the app: `readCode` in `import-module-host.ts`, `startCodeReading` in `wasm-core.ts`.
- Tests: `code_mode/tests.rs` runs each rule in process and through JSON as the app does, and 150 random rows of edits with undo and redo; `code-mode-worker.test.ts` uses the real modules; `dbml-sync-speed.spec.ts` with `large-dbml.ts` measures CM-03.6. The part of CM-03.6 about main-thread tasks while typing needs the editor (part 6 or 7).
- Checked by the adviser on 2026-12-24: every check on `17db464a` (part 1) and on `88c93b32` (part 2) passed; the budgets of D13 are accepted.
- Left: parts 3 to 10.
- For part 3:
  - A change of the schema outside the text sets `CodeSession::is_behind` (`document_changed`, called by `commit_change`) when a text is kept, and `dbml.edit` then fails with `conflict`. The sync replaces that: change the lines, call `text_changed`, send `dbml.edits`, clear `is_behind`. A change of notes is found by comparing the notes, since their operations do not mark the schema as changed.
  - The same happens when an undo cannot move its text because something was typed in the same place (a comment inside a table the undo removes). The sync has to bring that text in line too.
  - A canvas change's edits belong in its `HistoryEntry`, as `code_step` has them for an edit of the code; `TextStep` needs no change for that, but undo and redo of an entry with operations do not look at `code_step`.
  - Until then a kept text that is behind when the diagram is saved is written again at the next `dbml.get`, with its comments lost. No screen reaches this yet.
  - The reader holds the schema the text reads to, but no syntax tree between readings.
- For part 6 and 7: send `dbml.edit` with a `text_revision` one higher for each edit sent; an edit that changes nothing leaves the revision, so do not send one. `dbml.edits` comes with a `text_revision` too. `dirty` follows a comment at once; `changed` comes only when the diagram changed.
- Decisions: D1 to D16.
- Sizes (gzip, with #994): `core.wasm` 418,138 of 450,000 (part 2 is about 31,000 of it), `dbml.wasm` 281,709 of 295,610 (175,650 before; 55,000 is code mode, most of it reading the schema's JSON, and 51,000 the build for speed), `core.wasm` and `import.wasm` together 1,174,043 of 1,290,000.
- Speed, 2,000 tables and 1.44 MB. On the laptop an edit takes about 65 ms (reading 58, taking it in 5; the issues come 26 ms later). On CI, the slowest of eight edits: 536 ms and once 1,108 at first, 299 ms (median 253) with D14; 148 ms (median 131) with D15, of a budget of 250. The first text took 519 ms. All 62 checks passed on `a6276740`; the commit after it changes only this budget and this file.
- Setup: a new worktree needs `bunx --bun svelte-kit sync` in `apps/web`, and `bun run build:wasm` there with `WASM_BINDGEN` set to the binary under `~/prefetch/dbtablesketch/wasm-bindgen/`; without them the web tests time out.
- Open questions: none.
