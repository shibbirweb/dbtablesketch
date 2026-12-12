# rust-core-export The Rust core exports SQL, JSON and DBML and copies to the clipboard (#252, CR-03)

The fifth CR-03 task (#252, the Rust core crate). After the model (#663), editing (#670), viewing (#675) and import (#681) tasks, 107 of the conformance suite's 116 checks pass natively. This task adds the `export` request with its scope and the exporter registry, JSON export, the DBML writer with DBML export, `clipboard.copy`, and SQL export for MySQL and PostgreSQL. It covers CR-03.7 (SQL export byte for byte as the TypeScript core, on every file format fixture and on the import fixtures' diagrams) and CR-03.8 (JSON and DBML export byte for byte) in `docs/plans/acceptance/07-platform.md`, and 7 of the 9 checks still skipped (export 3, clipboard 4); the other 2 wait for the catalog and `layout.auto`.

The TypeScript core is the reference: `apps/web/src/lib/core/ts-core/export/`, `dbml/write-dbml.ts`, `clipboard.ts` (`buildClipboard`), `requests/export-requests.ts` and `clipboard.copy` in `requests/tool-requests.ts`, and `packages/file-format/src/file-name.ts` (`diagramFileName`).

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue rust-core-export part N from docs/plans/tasks/rust-core-export/README.md.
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
| Worktree | `worktrees/rust-core-export` (the only feature worktree) | 2026-12-13 |
| Branch | `feat/rust-core-export` from `origin/develop` at `893a783`; each part pulls it first | 2026-12-13 |
| Commits | `<type>:[#252] summary` (`feat:` for crate code, `test:` for tests and fixtures, `ci:` for the workflow, `docs:` for the plan) | 2026-12-13 |
| Pull request | #686 (draft; part 3 marks it ready) | 2026-12-13 |
| CI | every part | 2026-12-13 |
| Issues | #252 (CR-03, the feature); part sub-issues #683 to #685 (label `part`) | 2026-12-13 |
| Criteria | CR-03.7, CR-03.8 in `docs/plans/acceptance/07-platform.md` (tests name them; the adviser ticks them at the fold) | 2026-12-13 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/rust-core-export`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 29 runs) before writing that CI is green; PF-01.5, PF-03.1, RL-09.2 and PG-11.2 are known near-flakes, re-run them once (`gh run rerun <run> --failed`).
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- `dbtablesketch-core` stays pure (CR-03.11 is checked in CI). Exporters are always built (no cargo feature: `core.wasm` exports; only import sits behind the `import` feature). Exporters and SQL dialects are registries (one type per format or dialect), as in the TypeScript core, never a growing `match`.
- The TypeScript core is the reference: the same codes, messages, file names, media types and bytes. Never change the TypeScript core.
- `crates/dbtablesketch-core-harness/passing-checks.txt` only grows.
- Byte-for-byte checks use shared fixtures in `packages/core-protocol/fixtures/` that both cores' tests read (the pattern of `fixtures/search/` and `fixtures/sql-import/`: a Vitest file writes and checks the expected files from the TypeScript core, a Rust test in `crates/dbtablesketch-core/tests/` compares). Fix differences in the Rust code, never in a fixture.
- Rust tests name their criterion with `// AC: <ID>` on the line above `#[test]` (never inside the function body: `scripts/acceptance.ts` reads the next `fn` line).
- Rust: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked` locally, build the harness with the `conformance` profile and run its Bun test (its README says how), then `cargo clean` after the last cargo command. Never run Playwright locally. No CHANGELOG line: nothing a user sees changes yet.
- Never read a file through a path with a glob or `..` outside the worktree. Never add a deliberately bad dependency to a real `Cargo.toml`.
- Human-readable names, no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/rust-core-export/`.

## Shared result files

- `crates/dbtablesketch-core-harness/passing-checks.txt`: grows part by part.
- `packages/core-protocol/fixtures/export/`: the expected exports, added part by part.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-export-request-and-json.md` | opus | #683 | `build_clipboard` (the cut copying and export share), the `export` request with its scope, the exporter registry, `diagram_file_name` and JSON export; the export fixtures folder with JSON |
| 2 | `part-02-dbml-and-clipboard-copy.md` | opus | #684 | The DBML writer, DBML export and `clipboard.copy`; DBML in the export fixtures (CR-03.8) |
| 3 | `part-03-sql-export.md` | opus | #685 | SQL export with the MySQL and PostgreSQL dialects; SQL in the export fixtures on every file format fixture and the import fixtures' diagrams (CR-03.7); the pull request ready |

## Status

- [x] Plan drafted 2026-12-13.
- [x] Part 1 Export request, scope and JSON export (2026-12-13)
- [x] Part 2 DBML writer, DBML export and clipboard.copy (CR-03.8) (2026-12-13)
- [x] Part 3 SQL export (CR-03.7) (2026-12-13)

## Decisions

- D1 (2026-12-13, adviser): export is one task of three parts: the request, scope and JSON first (the cut is shared with `clipboard.copy`), then DBML with `clipboard.copy` (its `dbml` text is the DBML writer), then SQL. Reason: the TypeScript export is about 1,000 lines; SQL's writer and dialects are a session's work alone.
- D2 (2026-12-13, adviser): every part on Opus. Reason: byte-for-byte output is subtle (number and string formatting, ordering, escaping).
- D3 (2026-12-13, adviser): exporters are not behind a cargo feature. Reason: D11 puts the parsers in `import.wasm`; exporting needs no parser and the editor exports from `core.wasm`.
- D4 (2026-12-13, part 2): `clipboard.copy`'s `json` text is compact JSON with JavaScript number text and the TypeScript field order inside each object (typed structs serialized in schema order), while the layout maps are sorted by id (`BTreeMap`) where TypeScript keeps the document's order. Reason: no criterion asks for `clipboard.copy` bytes and the checks parse the text; on `blog` and `every-field` (both tables, and the Sales group with a note) the text still matched the TypeScript core byte for byte, since their layout maps are already in id order.
- D5 (2026-12-13, part 3): the import fixtures' diagrams are export cases in a subfolder, `packages/core-protocol/fixtures/export/sql-import/<fixture>.json` (named as in `fixtures/sql-import/`), each with two SQL entries: the default options and every option on (`wrap_in_transaction` only for PostgreSQL). Reason: the top-level `<case>.json` files pair with a file format fixture by name, and the SQL fixture paths come from `sql-statements/statement-lines.json` in both tests, so nothing maps names back to paths.
- D6 (2026-12-13, part 3): `tests/export_fixtures.rs` fills random bytes from a seeded xorshift instead of a fixed 7. Reason: opening SQL pastes the import with fresh ids, and a constant random source gave every object the same id, so relationships and keys pointed at the wrong columns; SQL export reads no id, so any distinct ids give the TypeScript bytes.

## Handoff

- Done: parts 1 to 3; the plan is done. Part 3 added `src/export/sql/` in `dbtablesketch-core` (always built): the `SqlDialect` trait and `SqlColumnContext` (`sql_dialect.rs`), `MySqlDialect` (mysql, mariadb) and `PostgreSqlDialect` (postgresql) in `SQL_DIALECTS`, `write_sql(document, dialect, SqlWriteOptions)` (`write_sql.rs`, `SqlWriter` ported method by method) and `SqlExporter` (`sql`, `<name>.sql`, `application/sql`; the option, dialect and transaction errors of `sql-exporter.ts`), first in `EXPORTERS` (sql, json, dbml, the TypeScript order, so `hello` lists `export:sql` first); `index_names::shortened_name` (FNV-1a over UTF-16 code units, IX-05.1).
- Criteria the tests name: CR-03.7 (`tests/export_fixtures.rs`: `sql_export_gives_the_typescript_bytes_on_every_file_format_fixture`, 9 entries, and `sql_export_gives_the_typescript_bytes_on_every_import_fixture_diagram`, 26 entries, `import` feature; `src/export/sql/tests.rs`: two MySQL tests against TypeScript output captured with Bun: records as `INSERT`, drops, a shortened long index name, index methods, prefix lengths and comments, NUL and Ctrl-Z, defaults with and without parentheses, comments off) and CR-03.8 (parts 1 and 2). IX-05.1 is also named by two `shortened_name` unit tests. Unit tests cover every SQL exporter error.
- Fixtures: `exportRequestsByCase` has 9 `sql` entries (blog: all, every option, posts alone; empty: all, every option but the transaction; every-field: all, every option, comments off, the Sales group); `export/sql-import/` holds one file per SQL import fixture (D5). All entries match byte for byte in both cores. SQL export has no `dialect` option: it writes the diagram's own dialect.
- Conformance: the 2 export checks (`export json writes ...; sql writes DDL ...` and `a read-only diagram parses imports but refuses import.apply ...`) pass natively; `passing-checks.txt` has 114 checks (107 before this task). Still skipped (2 of 116): the check that needs `catalog.get` and the one that needs `layout.auto`, which wait for those requests in the Rust core.
- Left: nothing in this plan; the adviser checks, merges, ticks CR-03.7 and CR-03.8 and folds.
- Decisions: D1 to D6.
- Files: `crates/dbtablesketch-core/src/{export/{sql/, mod.rs, tests.rs}, index_names.rs}`, `crates/dbtablesketch-core/tests/export_fixtures.rs`, `crates/dbtablesketch-core-harness/passing-checks.txt`, `packages/core-protocol/fixtures/export/` (SQL entries, `sql-import/`, README), `apps/web/src/lib/core/ts-core/export/export-fixtures.test.ts`.
- Commits: `1d67ca3` (the crate code), then the `test:` commit with the SQL export fixtures.
- Pull request: #686 (ready once CI on the head commit passes).
- Open questions: none.
