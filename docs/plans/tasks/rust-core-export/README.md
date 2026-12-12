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
- [ ] Part 2 DBML writer, DBML export and clipboard.copy (CR-03.8)
- [ ] Part 3 SQL export (CR-03.7)

## Decisions

- D1 (2026-12-13, adviser): export is one task of three parts: the request, scope and JSON first (the cut is shared with `clipboard.copy`), then DBML with `clipboard.copy` (its `dbml` text is the DBML writer), then SQL. Reason: the TypeScript export is about 1,000 lines; SQL's writer and dialects are a session's work alone.
- D2 (2026-12-13, adviser): every part on Opus. Reason: byte-for-byte output is subtle (number and string formatting, ordering, escaping).
- D3 (2026-12-13, adviser): exporters are not behind a cargo feature. Reason: D11 puts the parsers in `import.wasm`; exporting needs no parser and the editor exports from `core.wasm`.

## Handoff

- Done: part 1. `src/export/` in `dbtablesketch-core` (always built, no cargo feature): `trait Exporter: Sync { fn format(&self) -> &'static str; fn write(&self, input: &ExportInput<'_>) -> Result<ExportOutput, CoreFailure>; }`, `ExportInput<'input> { document: &Diagram, options: &Map<String, Value> }`, `ExportOutput { filename, mime, text }`, `EXPORTERS: &[&dyn Exporter] = &[&JsonExporter]` (parts 2 and 3 add `DbmlExporter` last and `SqlExporter` first, the TypeScript order sql, json, dbml), `exporter_for`, `scoped_document(document, scope: Option<&Value>) -> Result<Cow<Diagram>, CoreFailure>`, `export_file_name(diagram_name, extension)`, `EXPORT_REQUESTS` chained after import in `core.rs`; `export_formats()` in `capabilities.rs` (`export:<format>` last, as TypeScript). `build_clipboard(document: &Diagram, ids: &[Value], request_type: &str) -> Result<ClipboardPayload, CoreFailure>` in `clipboard.rs` (lists as JSON values in document order, layout maps as `BTreeMap`; a caller whose `ids` is not a list passes `&[]` to get `<request> needs at least one id`; `ClipboardPayload` has no `dialect`, so part 2's `clipboard.copy` adds `format`, `format_version` and `dialect` around it). `file_format::{diagram_file_name, FILE_EXTENSION, FILE_MIME_TYPE}` in `file_format/file_name.rs` (JavaScript whitespace, 120 code points). 12 unit tests in `src/export/tests.rs`, 3 in `file_name.rs`.
- Fixture format: `packages/core-protocol/fixtures/export/<case>.json` per valid file format fixture (`blog`, `empty`, `every-field`), a list of `{ format, scope, options, filename, mime, text }` (`options` added to the plan's format: the protocol's `export` payload needs it, and SQL's dialect goes there). The requests live in `exportRequestsByCase` in `apps/web/src/lib/core/ts-core/export/export-fixtures.test.ts` (`WRITE_EXPORT_FIXTURES=1` writes); `crates/dbtablesketch-core/tests/export_fixtures.rs` sends every entry through `open` and `export` and compares; `check_exports(&["json"])` under `// AC: CR-03.8`, so parts 2 and 3 call it with `"dbml"` and `"sql"`. 5 JSON entries (3 whole, 2 scoped) match byte for byte. The folder is in `.prettierignore` (Prettier reflows the generated arrays), like `sql-import/`.
- Fact 7: order does not matter for JSON export: both file writers sort map keys, and the scoped exports match. For part 2's `clipboard.copy` `json` text: TypeScript writes `JSON.stringify` of the cut, so object keys follow the document's in-memory order and layout maps the document's order, not sorted; the Rust `BTreeMap`s sort them. If a check compares the text rather than the parsed JSON, part 2 must keep insertion order there.
- Conformance: "export of some tables leaves out relationships ..." passes natively; `passing-checks.txt` has 108 checks (was 107).
- Left: parts 2 and 3.
- Decisions: D1 to D3.
- Files: `crates/dbtablesketch-core/src/{clipboard.rs, core.rs, lib.rs, export/, file_format/, protocol/capabilities.rs}`, `crates/dbtablesketch-core/tests/export_fixtures.rs`, `crates/dbtablesketch-core-harness/passing-checks.txt`, `packages/core-protocol/fixtures/export/`, `apps/web/src/lib/core/ts-core/export/export-fixtures.test.ts`, `.prettierignore`.
- Pull request: #686 (draft).
- Open questions: none.
