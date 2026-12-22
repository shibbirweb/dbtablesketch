# dbml-parser Our lossless DBML parser in the core (#291, #293)

The parser code mode, DBML import (IM-09) and `#dbml=` links (PG-04.2) will read through: a lexer and a lossless tree, a typed view of it, the mapping to the model, and errors in plain words, all in the Rust core. It covers the criteria a Rust test proves: CM-03.1 to CM-03.4, CM-05.1 to CM-05.3 and the core half of CM-05.6 in `docs/plans/acceptance/04-code-mode.md`. Not in this plan: any request, worker or screen (`dbml.edit`, the editor, the import dialog), the canvas-to-text edits (CM-04), `dbml_text` and the `dbmlSync` budget.

Nothing in the app calls the parser yet, so the linker leaves it out of `core.wasm` and no user sees a change. The design is the spike's: `docs/plans/archive/dbml-rs-spike/findings.md`, The parser's shape.

The work is six parts. Run each one in its own new session so the context stays small.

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
| Pull request | #880 (draft; part 6 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #291 (CM-03), #293 (CM-05); part sub-issues #874 to #879 under #291 (label `part`) | 2026-12-23 |
| Criteria | CM-03.1 to CM-03.4, CM-05.1 to CM-05.3, part of CM-05.6 (tests name them; the adviser ticks them at the fold) | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/dbml-parser`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, SE-10.1, PG-11.2, an apt 403 while installing Playwright. When `rust (macos-latest)` was cancelled and no runner took it, `passed` fails until #873's fix is on `develop`: that is not this branch's, so leave it and say so. A failure on every run of this branch is this branch's, never a flake: fix it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/sqlite-dialect` (the SQL dialects, both cores). Stay out of `type_catalog/`, `dialect_conversion/`, `import/sql/`, `export/sql/` and their TypeScript twins. The laptop has 8 GB of memory: run one `cargo` command at a time, and tests of the `dbml` module first (`cargo test -p dbtablesketch-core dbml`), the whole crate once before the commit.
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
| 6 | `part-06-writer-ids-and-speed.md` | opus | #879 | The writer writes all the model holds, text and model round trip, ids kept on a re-parse, the time for 2,000 tables, the pull request ready (CM-03.3, CM-03.4) |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 The lexer and the tree's tokens
- [ ] Part 2 The grammar with recovery
- [ ] Part 3 Tables to the model
- [ ] Part 4 Links and the rest to the model
- [ ] Part 5 Errors in plain words
- [ ] Part 6 The writer, ids and speed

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

## Handoff

- Done: part 1. `lex(source) -> Vec<Token>` in `dbml/lexer.rs`, `SyntaxKind` with its patterns and `from_raw` in `syntax_kind.rs`, `DbmlLanguage`, the `SyntaxNode`, `SyntaxToken` and `SyntaxElement` aliases and the flat `tree_of_tokens` in `syntax_tree.rs`. CM-03.1's test reads 68 texts (55 of the spike's, 11 of `@dbml/core`'s, one of ours, `every-branch-schema.dbml`) and every prefix of each, in about 3 s in a debug build. `logos` and `rowan` are pinned. No unsafe-code feature was needed.
- Left: parts 2 to 6. The adviser writes each later Code section just before its part starts.
- For part 2:
  - `tree_of_tokens` is what the grammar replaces; `syntax_tests.rs` calls it in the CM-03.1 test and in `random_bytes_never_panic`, so point both at the new parse function. `fixture_texts()` there lists the fixtures, and the count of 68 changes with each file added.
  - New node kinds go after `Root` in `SyntaxKind` and in `ALL_KINDS`; the kinds test names the last one. `mod.rs` allows dead code on the three modules: remove that once the grammar uses them.
  - A `Newline` is one `\n`; the `\r` before it is `Whitespace`, and it is left out of a line comment and of an `Unterminated` line. A backslash at a line's end continues a one-line string, as in `@dbml/core`.
  - `Unterminated` covers unclosed block comments too. An unclosed `` ` ``, `'''` or `/*` takes the rest of the text, so recovery cannot go past it.
  - `1.5a` is `Number` then `Identifier`, and `1.2.3` is `Number`, `Dot`, `Number`: the grammar has to look for a space between tokens to refuse them. `?<>?`, `->` and `<-` are single signs in a row too. `;`, `*`, `/`, `=`, `!`, `%`, `&`, `|` and `$` are `Unknown`.
  - `@dbml/core` also reads a front matter block (`---` lines at the very start of the text); no criterion asks for it, and here it lexes as `Minus` tokens.
- Decisions: D1 to D10 (D8 to D10 are for part 2).
- Files: `crates/dbtablesketch-core/src/dbml/` (`lexer.rs`, `syntax_kind.rs`, `syntax_tree.rs`, `syntax_tests.rs`, `fixtures/`), `Cargo.toml`, `Cargo.lock`, `scripts/ci/exact-crate-pins.ts` and its test, `.gitattributes` (the fixtures keep their line ends).
- Open questions: none.
