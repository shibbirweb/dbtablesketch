# dbml-parser Our lossless DBML parser in the core (#291, #293)

The parser code mode, DBML import (IM-09) and `#dbml=` links (PG-04.2) will read through: a lexer and a lossless tree, a typed view of it, the mapping to the model, and errors in plain words, all in the Rust core. It covers the criteria a Rust test proves: CM-03.1 to CM-03.4, CM-05.1 to CM-05.3 and the core half of CM-05.6 in `docs/plans/acceptance/04-code-mode.md`. Not in this plan: any request, worker or screen (`dbml.edit`, the editor, the import dialog), the canvas-to-text edits (CM-04), `dbml_text` and the `dbmlSync` budget.

Nothing in the app calls the parser yet, so the linker leaves it out of `core.wasm` and no user sees a change. The design is the spike's: `docs/plans/archive/dbml-rs-spike/findings.md`, The parser's shape.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue dbml-parser part N from docs/plans/tasks/dbml-parser/README.md.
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
| Worktree | `worktrees/dbml-parser` | 2026-12-23 |
| Branch | `feat/dbml-parser` from `origin/develop` at `35b75b79`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#291] summary` | 2026-12-23 |
| Pull request | #880 (draft; part 7 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #291 (CM-03), #293 (CM-05); part sub-issues #874 to #879 and #886 under #291 (label `part`) | 2026-12-23 |
| Criteria | CM-03.1 to CM-03.4, CM-05.1 to CM-05.3, part of CM-05.6 (tests name them; the adviser ticks them at the fold) | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/dbml-parser`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, SE-10.1, PG-11.2, an apt 403 while installing Playwright. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it. A failure on every run of this branch is this branch's, never a flake: fix it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/markdown-for-ai` (`export/`, both cores). Stay out of `export/` but for the DBML entries of its shared fixtures. The laptop has 8 GB of memory: run one `cargo` command at a time, and tests of the `dbml` module first (`cargo test -p dbtablesketch-core dbml`), the whole crate once before the commit.
- New code goes in `crates/dbtablesketch-core/src/dbml/`, small modules, pure logic, no I/O. Unsafe code is forbidden in the workspace, and the parser never panics on any input: no indexing or `unwrap` that a text could reach.
- The Rust core only: the TypeScript core gets no parser (it is the tests' reference and CR-04.12 keeps it out of the app).
- The tree's text equals the source for every input, valid or not. Every part keeps that test green.
- Rust tests carry `// AC: <id>` directly above the test function, not inside its body (`scripts/acceptance.ts` reads it only there).
- Rust changed: `cargo fmt`, `cargo clippy --all-targets`, `cargo test`, then `cargo clean` as a command of its own; and `bun run check` when a TypeScript or Markdown file changed. Never run Playwright.
- Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/dbml-parser/`. Never name other diagram products; `dbml-rs` and `@dbml/core` are named only as sources of behavior and test cases.

## Shared result files

None: the output is the code, its fixtures (`crates/dbtablesketch-core/src/dbml/fixtures/`) and tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-lexer-and-tokens.md` | opus | #874 | The lexer, the tree type and the spike's fixtures, every byte kept (CM-03.1's token half) |
| 2 | `part-02-grammar-and-recovery.md` | opus | #875 | The grammar for every Phase 2 construct, trivia on nodes, recovery at block boundaries (CM-03.1, CM-05.2) |
| 3 | `part-03-tables-to-the-model.md` | opus | #876 | Typed tree and mapping of tables, columns, types, defaults, indexes, checks and enums (CM-03.2, first half) |
| 4 | `part-04-links-and-the-rest-to-the-model.md` | opus | #877 | Mapping of relationships, groups, notes, records and the project (CM-03.2) |
| 5 | `part-05-errors-in-plain-words.md` | opus | #878 | Errors and notices with ranges, only for what the model cannot hold (CM-05.1, CM-05.3, CM-05.6's core half) |
| 6 | `part-06-writer-both-ways.md` | opus | #879 | The writer in both cores writes all the model holds, and text and model come back the same (CM-03.3) |
| 7 | `part-07-ids-speed-and-ready.md` | opus | #886 | Ids and canvas-only details kept on a re-parse, the time for 2,000 tables, the pull request ready (CM-03.4) |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 The lexer and the tree's tokens
- [x] Part 2 The grammar with recovery
- [x] Part 3 Tables to the model
- [x] Part 4 Links and the rest to the model
- [x] Part 5 Errors in plain words
- [x] Part 6 The writer, and text and model both ways
- [x] Part 7 Ids, speed and the pull request

## Decisions

- D1 (2026-12-23, adviser): this task runs beside `sqlite-dialect`. Reason: the owner allowed several worktrees (2026-12-23); the parser is new files in one folder, needs no design preview screen, and code mode, DBML import and DBML links wait for it.
- D2 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/dbml-parser`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D3 (2026-12-23, adviser): the pull request holds only the parser and its tests, no request or capability. Reason: the screens wait for the owner's look at the design preview, and an unused parser costs users nothing.
- D4 (2026-12-23, adviser): `logos` 0.16.2 and `rowan` 0.17.0, both pinned exactly and listed in `scripts/ci/exact-crate-pins.ts`. Reason: an upgrade can change what a text reads as, as with `sqlparser`.
- D5 (2026-12-23, adviser): all six parts on Opus. Reason: recovery, trivia and byte-exact text are subtle.
- D6 (2026-12-23, part 1): a backslash escapes inside a backtick expression too, as part 1's Code section says, although `@dbml/core` reads those raw and ends at the first backtick. Reason: our writer writes a backtick in a default as `` \` ``, and `every-branch-schema.dbml` holds one. The cost: an expression that ends in a backslash right before its closing backtick is read as unclosed.
- D7 (2026-12-23, part 1): the "names in other scripts" case is our own `fixtures/names-in-other-scripts.dbml`, not `@dbml/core`'s `unicode_identifiers.in.dbml`. Reason: that file is made of article text whose license its repository does not say, and it is no DBML a grammar could read.
- D8 (2026-12-23, adviser): a comment belongs to the node below it only when no blank line stands between them. Reason: deleting a table on the canvas takes its comments along (CM-04.2), and a section title or a license above a blank line is about more than the next block.
- D9 (2026-12-23, adviser): the parser records what is wrong as kinds with ranges; part 5 turns them into sentences. Reason: the words need the model too (a missing table), and one place for all of them keeps them alike.
- D10 (2026-12-23, adviser): a line that looks like a block's header ends an open body. Reason: without it a missing `}` swallows every block after it, and the diagram would lose their tables.
- D11 (2026-12-23, part 2): a list item on a new line counts as a setting only when a `:`, `,` or `]` follows its words. Reason: after `id int [pk,` the next column would otherwise be read as a setting and lost.
- D12 (2026-12-23, part 2): a block without its `{` still reads the lines after its header, unless they start another block. Reason: one missing brace would otherwise cost the whole table and give a second problem.
- D13 (2026-12-23, part 2): a front matter counts only with its closing `---`, and a lone quote in it is no problem. Reason: its text is free (`title: Bob's shop`), and an open one would swallow the text.
- D14 (2026-12-23, adviser): the indentation of a `'''` text is taken off before its escapes are read, and a blank first or last line with it. Reason: a note reads as its author meant it, as in `@dbml/core`, and our writer can still keep a leading space or a last line end by writing it as an escape (part 6).
- D15 (2026-12-23, adviser): `public` is the diagram's own schema in every dialect. Reason: it is DBML's default schema, so `public.users` and `users` are one table there.
- D16 (2026-12-23, adviser): an index of one column with `pk` or `unique` stays an index and sets no flag on the column. Reason: text and diagram stay the same thing said the same way, so an edit on the canvas changes the line it belongs to; the core already reads both as the key.
- D17 (2026-12-23, adviser): relationships written on columns come before those of `Ref` blocks in the document. Reason: one fixed order whatever the text looks like, and our writer writes them all as `Ref` lines in that order.
- D18 (2026-12-23, adviser): a link written twice is made once, also when the second is written from the other side. Reason: two lines on top of each other help nobody, and the SQL importer does the same.
- D19 (2026-12-23, adviser): a table named in two groups is in the first. Reason: the model holds one group per table; part 5 says so in a notice.
- D20 (2026-12-23, adviser, the owner may change): a sticky note's DBML color is not used; the note is yellow. Reason: our notes have 8 named colors that follow the theme, and a hex color is none of them; the text keeps it.
- D21 (2026-12-23, part 4): two links are the same when they link the same pairs of columns, whatever their operator and the order of the pairs. Reason: `a.x > b.y` and `a.x - b.y` lie on top of each other just as two equal ones do; `(x, y) > (x, y)` and `(y, x) > (y, x)` are one foreign key.
- D22 (2026-12-23, part 4): a value of a record reads as a column's default does, and one that cannot be read (a color, a number too large, a string without its end) is null. Reason: one reading of values for both; part 5 can report it.
- D23 (2026-12-23, adviser): while a text has a syntax problem, "no table" and "no column" are held back. Reason: one missing quote would otherwise bring an error at every relationship to that table, and the real one would be lost among them.
- D24 (2026-12-23, adviser): a setting nobody knows is an error without a value (`shiny`) and a notice with one (`owner: 'data-team'`). Reason: the second is DBML's custom property, which is Phase 5.
- D25 (2026-12-23, adviser): what the diagram silently changes (a table in a second group, a link written twice, a sticky note's color, another dialect) is a notice. Reason: the text is valid, so it is no error, but the person should know why the diagram shows something else.
- D26 (2026-12-23, adviser): a default that is a bare word is an error, though the model could hold it as text. Reason: DBML does not allow it, and whether `now` means a text or SQL is a guess.
- D27 (2026-12-23, part 5): after a `[` or a comma, a line that holds only `pk`, `primary key`, `null`, `not null`, `unique` or `increment` is a setting, also when the list never closes. Reason: `[` with `pk` on the next line gave two problems for one mistake, and no column's line looks so. Beside D11, which stays for every other line.
- D28 (2026-12-23, part 5): `[desc]` or `[asc]` after an index without parentheses is an error that shows the form with them. Reason: the order would be lost without a word.
- D29 (2026-12-23, part 5): a suggestion needs exactly one name that is the same in another case or one edit away, at most 500 names to look at and 100 characters. Reason: two candidates are a guess, and the search may not take the square of the text.
- D30 (2026-12-23, adviser): part 6 is split, ids and speed are part 7. Reason: the writer changes in two cores with a seeded test of its escapes, which fills a session.
- D31 (2026-12-23, adviser): a named check of a column is written in the table's `Checks` block. Reason: DBML's column setting has no name, and losing the constraint's name is worse than moving it; SQL means the same.
- D32 (2026-12-23, adviser): a re-parse takes what DBML cannot say from the object it matches. Reason: typing one letter in the code may not turn every sticky note yellow.
- D33 (2026-12-23, part 6): in a `'''` text each quote that another quote or the end follows is escaped, so `'''` is written `\'\''` and no longer `\'''`. Reason: `''''` and a text that ends in a quote closed the string too early.
- D34 (2026-12-23, part 6): only an odd number of backslashes before a backtick or the end of an expression gets a space. Reason: an even number escapes nothing, so the SQL can stay as it is.
- D35 (2026-12-23, part 6): the diagram's own enum is written `public.state` as the type of a column when the table's schema has an enum of that name too. Reason: a bare name means the one of the table's schema, and `public` is the diagram's own (D15).
- D36 (2026-12-23, part 7): a schema that no table or enum was in stays through a re-parse, one that lost its last leaves, and what was in a schema named `public` stays in it. Reason: the text never had the first, and cannot tell `public` from the diagram's own (D15); typing a letter may not remove either.
- D37 (2026-12-23, part 7): a sticky note without a name gets the writer's name for good once it stands at another place. Reason: without it, two such notes would swap their ids at every parse.
- D38 (2026-12-23, part 7): the typed view, the mapping and the errors read the tree through `NodeView`, which borrows it, not through `rowan`'s nodes. Reason: those take an allocation for every step, which was most of the time.
- D39 (2026-12-23, part 7): `dbml/mod.rs` exports the reader's functions, so no dead code allowance is left. Reason: the speed example has to call them, and what is exported is not dead code.
- D40 (2026-12-23, adviser): a table or enum whose schema changes in its place keeps its id: when the lists differ in exactly one place, the object there is the old one, whether its name, its schema or both changed. Reason: a person who adds a schema in the code expects the table to stay where it is.

## Handoff

- Done: part 7, the last. `keep_known_objects` (`dbml/matching/`) gives a schema read from a text the ids the diagram had, and what DBML cannot say (D32, D36, D37). `matching_tests.rs` proves CM-03.4, also on 500 unchanged and 1,000 changed random schemas. Pull request #880 is ready.
- Left: nothing in this plan. The adviser ticks CM-03.1 to CM-03.4 and CM-05.1 to CM-05.3; CM-05.6 and CM-03.8 have only their core half.
- The chain for the task that adds `dbml.edit`: `parse`, `map_to_schema`, `diagnose`, then `keep_known_objects(mapped.schema, &previous, &mut new_id)`, all from `dbtablesketch_core::dbml`.
- **Size: the reader does not fit `core.wasm`'s budget.** With a temporary export of the whole chain it was 432,512 bytes gzip, without it 336,642: 95,870 more, and the budget is 360,000. `dbml.edit` needs a higher budget or a module of its own.
- Speed, 2,000 tables and 1.44 MB, `cargo run --release -p dbtablesketch-core --example dbml_speed`:
  - Median of 20 runs: tree 28 ms, mapping 37 ms, diagnostics 12 ms, matching 19 ms, all 101 ms. That is over the 60 ms of the part file, on a laptop in Low Power Mode with other work running (load 8). The parser's code, which this part left alone, took 1.65 times as long for each byte as in the first run of the day, so about 60 ms on a quiet laptop is an estimate, not a measurement.
  - Before this part's changes all of it took 237 ms for a 1.80 MB text, the mapping 161 ms of that, on the faster laptop.
  - In WebAssembly, in Bun on the same slow laptop: 243 ms median, 322 ms the first time, before the last small savings. CM-03.6 allows 300 ms from the request to the answer, so measure in CI early. What is left is mostly allocations: ids, names and `rowan`'s tree.
- For `dbml.edit`:
  - A block that a mistake hides for a moment is gone from the mapped schema, so its id is lost if that schema becomes the next `previous`. Keep the last schema of a text without syntax problems as `previous`.
  - A one to one or many to many relationship written from its other side keeps its id with its ends swapped, so the sides of a line shaped by hand (`RelationshipRoute`) have to swap too.
  - `previous` may hold what no text can: a reference to a missing column or enum, an empty alias, a second relationship on the same columns (D18). The first re-parse drops it.
- About the reader:
  - `header-forms.dbml` is the one valid fixture with an error: its group names a table `note` that the text does not have. The test names it.
  - Dropped or guessed without a word: a bare word in a record's row is read as a text (only a default's is an error, D26); the first part of a name of three parts; a schema in front of the name of a `Ref`, group, sticky note or project; the name of a `Ref` block whose first line is left out; values of records in a table without columns; a type's argument that is too large a number, which stays text.
  - `from` and `to` of a diagnostic count a `\r\n` as two units, as the text has it. An editor that keeps line ends as one unit has to convert them (CM-05.4). `Diagnostic` has a severity that `DbmlDiagnostic` in the protocol does not (D3).
  - An `unsigned` column of a PostgreSQL diagram (only a hand-made file has one) reads back as a type named `bigint unsigned`, since the writer has no dialect.
- For the edits of CM-04.2: a node on its own lines ends before the line end, and before the `\r` (with the spaces in front of it) of a Windows one. Its indentation stands before it, in the parent. They need `rowan`'s own nodes (`ParsedText::tree`), since a `NodeView` knows no parent.
- Test helpers: `DBML_ROUND_TRIPS=25000 cargo test -p dbtablesketch-core --lib round_trip_tests::random` searches longer; `WRITE_DBML_DOCUMENTS=1 cargo test -p dbtablesketch-core dbml::mapping_tests` writes the fixtures' documents; `WRITE_DBML_TEXT=1 bunx --bun vitest run src/lib/core/ts-core/dbml` in `apps/web` writes `every-branch-schema.dbml`.
- Decisions: D1 to D40 (D36 to D39 are part 7's, D40 the adviser's answer).
- Files: `crates/dbtablesketch-core/src/dbml/` (`matching/`, `matching_tests.rs`, `syntax_tree.rs`, `syntax_view.rs`, `mapping/`, `diagnostics/`), `crates/dbtablesketch-core/examples/dbml_speed.rs`.
- Open questions: none.
