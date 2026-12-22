# markdown-for-ai Markdown for AI in the export dialog (#144)

EX-10: File > Export writes the schema as a Markdown file made to be pasted into an AI assistant, `<diagram>-for-ai.md`, by the core and in the browser. It covers EX-10.1 to EX-10.5 in `docs/plans/acceptance/03-import-export.md`. Not in this plan: copying it (AI-10, Phase 4), instructions for the AI, the PDF.

The dialog and the protocol name the format already (`markdownForAi`, `markdown_ai`), so no screen changes.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue markdown-for-ai part N from docs/plans/tasks/markdown-for-ai/README.md.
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
| Worktree | `worktrees/markdown-for-ai` | 2026-12-23 |
| Branch | `feat/markdown-for-ai` from `origin/develop` at `f9f53804`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#144] summary` | 2026-12-23 |
| Pull request | #882 (draft; part 3 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #144 (EX-10); part sub-issues #883 to #885 (label `part`) | 2026-12-23 |
| Criteria | EX-10.1 to EX-10.5 (tests name them; the adviser ticks them at the fold) | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/markdown-for-ai`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, SE-10.1, PG-11.2, an apt 403 while installing Playwright. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it. A failure on every run of this branch is this branch's, never a flake: fix it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/dbml-parser` (`crates/dbtablesketch-core/src/dbml/`). Stay out of that folder. The laptop has 8 GB of memory: run one `cargo` command at a time, the `export` tests first (`cargo test -p dbtablesketch-core export`), the whole crate once before the commit.
- Both cores change together: the Rust core is what the app runs, the TypeScript core (`apps/web/src/lib/core/ts-core`) is the tests' reference and writes the shared fixtures. Rewrite a fixture only with its `WRITE_..._FIXTURES=1` command.
- Rust tests carry `// AC: <id>` directly above the test function, not inside its body (`scripts/acceptance.ts` reads it only there).
- Never raise a size budget; new text for the editor goes in `i18n/editor-messages.ts`.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/markdown-for-ai/`. Name no AI product in code, docs or tests.

## Shared result files

None: the output is the code, its fixtures and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-online-shop-in-each-dialect.md` | sonnet | #883 | The online shop as a shared diagram in MySQL, MariaDB, PostgreSQL and SQLite, for this format's golden files and those of the exports after it |
| 2 | `part-02-markdown-writer.md` | opus | #884 | The writer in both cores, with golden files (EX-10.1 to EX-10.5 in the core) |
| 3 | `part-03-markdown-in-the-dialog.md` | sonnet | #885 | The format downloads in the editor, tests on the real page, CHANGELOG, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 The online shop in each dialect
- [x] Part 2 The Markdown writer
- [ ] Part 3 Markdown in the dialog

## Decisions

- D1 (2026-12-23, adviser): this task runs beside `dbml-parser`. Reason: the owner allowed several worktrees (2026-12-23); the two share no files.
- D2 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/markdown-for-ai`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D3 (2026-12-23, adviser): parts 1 and 3 on Sonnet, part 2 on Opus. Reason: a fixture and a line in a registry are mechanical; two writers that agree byte for byte are not.
- D4 (2026-12-23, adviser): "each dialect" in EX-10.4 is MySQL, MariaDB, PostgreSQL and SQLite now; SQL Server's golden file comes with SQL Server (DB-15). Reason: it has no type catalog yet, so no online shop.
- D5 (2026-12-23, adviser): types, defaults and SQL stand in code spans, names and comments as escaped text; auto increment is written in the Default column. Reason: `text[]` and `now()` stay readable and are never taken for Markdown, and a counting column has no other default.
- D6 (2026-12-23, part 2): the Key column marks no `FK` for a many to many relationship, a group without a shown table and a note without text are left out, and an enum without values says "(no values)". Reason: SQL export makes no foreign key of a many to many either, and the rest would be empty lines.
- D7 (2026-12-23, part 2): beside the escapes the part lists, `~`, `&` before a reference such as `&amp;`, a `#` at the end of a line, and `=`, `|` and `:` at its start get a backslash; in a cell, SQL with `\|` in it is escaped text, not a code span. Reason: Markdown reads each of them as its own, and a table cannot hold `\|` inside a code span.

## Handoff

- Done: parts 1 and 2. Both cores answer `export` with `markdown_ai`: `apps/web/src/lib/core/ts-core/export/markdown-ai-exporter.ts` and `crates/dbtablesketch-core/src/export/markdown_ai_exporter.rs`, last in both registries, so `hello` lists `export:markdown_ai`. `ExportInput` has `wholeDocument` / `whole_document`.
- Golden files in `packages/core-protocol/fixtures/export/`: `online-shop-<dialect>.json`, `markdown-hard-text.json` (its diagram in `diagrams/`, from `markdown-ai-hard-cases.ts`) and new entries in `blog`, `empty` and `every-field`; the earlier entries are unchanged. 16 Markdown exports, the same bytes in both cores.
- Tests: `markdown-ai.test.ts` (EX-10.1 to EX-10.5, read back with `mdast-util-from-markdown` and its table extension, which the website had already; now dev dependencies of `apps/web`), `tests/export_fixtures.rs` and two unit tests in the Rust writer.
- Speed (after the adviser's check): both writers sort the whole diagram's relationships once and look foreign keys and group members up by id; 2,000 tables with two foreign keys and a group each take 134 ms in a debug build (a test in `src/export/tests.rs`, limit 5 s).
- `core.wasm` is 342,778 of 360,000 bytes gzip (333,878 before), so 17,222 are left for the DBML parser.
- For part 3: `export-formats.ts` still has `isDownloadableInPreview: false` for `markdownForAi`. The file name is made from the diagram's name like every export's: `Shop: every field` gives `Shop- every field-for-ai.md`. No CHANGELOG line yet.
- Left: part 3.
- Decisions: D1 to D7.
- Files: the ones under Done, `docs/plans/09-core-interface.md` (Export details) and this folder.
- Open questions: none.
