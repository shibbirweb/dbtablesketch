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
- [ ] Part 3 SQL export (CR-03.7)

## Decisions

- D1 (2026-12-13, adviser): export is one task of three parts: the request, scope and JSON first (the cut is shared with `clipboard.copy`), then DBML with `clipboard.copy` (its `dbml` text is the DBML writer), then SQL. Reason: the TypeScript export is about 1,000 lines; SQL's writer and dialects are a session's work alone.
- D2 (2026-12-13, adviser): every part on Opus. Reason: byte-for-byte output is subtle (number and string formatting, ordering, escaping).
- D3 (2026-12-13, adviser): exporters are not behind a cargo feature. Reason: D11 puts the parsers in `import.wasm`; exporting needs no parser and the editor exports from `core.wasm`.
- D4 (2026-12-13, part 2): `clipboard.copy`'s `json` text is compact JSON with JavaScript number text and the TypeScript field order inside each object (typed structs serialized in schema order), while the layout maps are sorted by id (`BTreeMap`) where TypeScript keeps the document's order. Reason: no criterion asks for `clipboard.copy` bytes and the checks parse the text; on `blog` and `every-field` (both tables, and the Sales group with a note) the text still matched the TypeScript core byte for byte, since their layout maps are already in id order.

## Handoff

- Done: parts 1 and 2. Part 2 added `src/dbml/` in `dbtablesketch-core` (always built): `pub fn write_dbml(schema: &SchemaSection) -> String`, `pub fn dbml_name(name: &str) -> String`, `pub fn dbml_string(text: &str) -> String` (DBML import and code mode can use the last two); `rendering::format_column_type(column_type, enum_names: &HashMap<&str, &str>)` holds `format_type`'s body (`RenderContext::format_type` calls it; render output unchanged); `file_format::{javascript_number_text, write_compact_json}` (`String(number)` and `JSON.stringify`); `export::DbmlExporter` (`dbml`, `<name>.dbml`, `text/plain`), `EXPORTERS = [JsonExporter, DbmlExporter]` (part 3 puts `SqlExporter` first); `src/tools/` with `TOOL_REQUESTS` (`clipboard.copy`, chained after `EXPORT_REQUESTS` in `core.rs`, as TypeScript's `toolRequests` follow `exportRequests`); `ClipboardSchema::into_schema_section()` (moved from `export_scope.rs`, which now calls it) and `clipboard_json_text(dialect, schema, layout)` in `clipboard.rs` (D4).
- Tests: 4 writer tests in `src/dbml/tests.rs`, one of them `every-branch-schema.json` against `every-branch-schema.dbml` (the TypeScript `writeDbml` text of the same schema: quoted names and types, every default kind, exponent numbers, multi-line strings, index and relationship options, unknown column ids, a relationship to a missing table, an empty group, notes without names); 4 `clipboard.copy` tests in `src/tools/tests.rs`; `dbml_export_gives_the_typescript_bytes_on_every_shared_case` under `// AC: CR-03.8` in `tests/export_fixtures.rs`.
- Fixtures: `exportRequestsByCase` has 6 `dbml` entries (`blog` all and posts alone, `empty` all, `every-field` all, the Sales group, tags with the loose note); all 11 entries match byte for byte. Part 3 adds `sql` entries with `options: { dialect }` (MySQL and PostgreSQL) and calls `check_exports(&["sql"])`; CR-03.7 also wants the import fixtures' diagrams, which are not file format fixtures, so `core_with_case` needs a second source (or `import.apply` first).
- Conformance: the 4 clipboard checks (`clipboard.copy ...`, both `objects.paste ...` copies, `import.apply with override ...`) pass natively; `passing-checks.txt` has 112 checks (was 108). Still skipped (4 of 116): the 2 remaining export checks (part 3) and the 2 that need `catalog.get` and `layout.auto`.
- Left: part 3.
- Decisions: D1 to D4.
- Files: `crates/dbtablesketch-core/src/{dbml/, tools/, clipboard.rs, core.rs, lib.rs, export/{mod.rs, dbml_exporter.rs, export_scope.rs, tests.rs}, file_format/{mod.rs, write.rs}, rendering/{mod.rs, render_context.rs}}`, `crates/dbtablesketch-core/tests/export_fixtures.rs`, `crates/dbtablesketch-core-harness/passing-checks.txt`, `packages/core-protocol/fixtures/export/`, `apps/web/src/lib/core/ts-core/export/export-fixtures.test.ts`.
- Commits: `762688f` (the crate code), then the `test:` commit with the DBML export fixtures.
- Pull request: #686 (draft).
- Open questions: none.
