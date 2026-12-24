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
- [ ] Part 2 From text to diagram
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

## Handoff

- Done: part 1. Format version 7 with `dbml_text` (string or null, between `layout` and `meta`) in both cores: `Diagram.dbml_text: Option<String>` (`model/diagram.rs`), the steps `from_6_to_7.rs` and `from-6-to-7.ts`, the JSON schema, the generated `Diagram.ts`, `06-data-model.md` and the CHANGELOG. The text comes back byte for byte through open, edits, undo, redo, `document.replace`, serialize, Make a copy and the server; `new` gives null.
- Tests: two shared conformance checks named CM-03.7 (`document-checks.ts`, `diff-checks.ts`, listed in `passing-checks.txt`), the format tests in both languages, the copy, the compare document and `a_code_mode_text_is_stored_and_returned_byte_for_byte` (server). `packages/file-format/fixtures/valid/dbml-text.dbts.json` holds a text that reads to its own schema (the blog), with comments, tabs, CRLF, LF and emoji: use it for the open check. `blogDbmlText` in `conformance/documents.ts` does not read to the blog's schema (it has one table and no `email`), so the CM-03.7 check in `document-checks.ts` needs a matching text once `open` compares the two.
- Files: `file_format/` in both cores, `packages/file-format/`, `packages/core-protocol/` (conformance, fixtures), `make-diagram-copy.ts`, `diagram-document.ts`. Every fixture at 6 is now 7, `upgrade/blog-version-6.dbts.json` is new, and the `newer/` ones are version 8.
- Checked by the adviser on 2026-12-24: every check on `17db464a` (part 1) passed.
- Left: parts 2 to 10.
- For part 2: nothing reads or changes the text yet. An edit leaves it as it was, so it can be behind the schema until parts 2 to 4 are in; adding objects into a saved diagram (`copyIntoDiagram`) leaves the target's text behind too. The server stores the document's bytes as sent.
- Decisions: D1 to D8.
- Sizes (gzip): `core.wasm` 377,204 of 400,000 (without #994), `dbml.wasm` 175,650 of 177,955: only about 2,300 bytes are left for part 2. The JavaScript sizes are checked by CI.
- Setup: a new worktree needs `bunx --bun svelte-kit sync` in `apps/web`, and `bun run build:wasm` there with `WASM_BINDGEN` set to the binary under `~/prefetch/dbtablesketch/wasm-bindgen/`; without them the web tests time out.
- Open questions: none.
