# Part 6: import recovery (CR-04.7, CR-04.8)

## Goal

A statement that crashes `import.wasm` (a stack overflow, a trap) is reported as a failed statement while the rest of the input still imports, the open diagram is unchanged, and the next import works without a reload, on a fresh instance from the kept compiled module (CR-04.7). A parse that stops answering past the import worker's time limit is stopped, reported as failed with a message, and the next import works (CR-04.8). Still behind `?core=wasm` (D13).

## Read first

1. This plan's README (Rules, Decisions D1 with its final interface, D16, D17, Handoff: "For part 6").
2. `apps/web/src/lib/core/import-worker.ts`, `import-module-loading.ts`, `import-parser-host.ts`, `start-core-worker.ts` (`startWasmCoreWorkers`, `serveImportModule`), `wasm-core.ts` (how a `failed` step reaches the core), and their tests.
3. `crates/dbtablesketch-core/src/import/sql/sql_parse.rs` (`SqlParse::advance`, `read_statement`: a statement sqlparser cannot read becomes a warning and a skipped entry, CR-03.6), `crates/dbtablesketch-wasm/src/import_parser.rs`.
4. `docs/plans/archive/wasm-bundle-size/findings.md`, the "Deep nesting" bullet only (part 1 of spike #307: `1 + 1 + ...` dies with `RangeError: Maximum call stack size exceeded` from about 5,000 to 7,000 terms in WebAssembly, 100,000 read natively).
5. `docs/plans/acceptance/07-platform.md`, CR-04.7 and CR-04.8 (only those two).

## Known facts

1. A stack overflow in WebAssembly surfaces in the import worker as a `RangeError` (V8) or a `WebAssembly.RuntimeError` thrown out of `advance()`; a Rust panic with `panic = "abort"` is a `RuntimeError` (`unreachable`). The instance must not be used again after either. The glue's `initSync` runs once per worker (part 5 Handoff), so a fresh instance is simplest as a restarted import worker: the page terminates it, starts a new one, posts the kept `WebAssembly.Module` (`serveImportModule`, no fetch), makes a new channel and sends `{ importWorkerPort }` to the core worker, whose `importWorkerParserHost.connect` replaces the port; parses still listening on the old port must fail or be resumed, never hang (`stepListeners`).
2. "Reported as a failed statement" with the rest imported needs the host to know which statement crashed: for example the parser calls a JavaScript import (`statement_starts(index, line)`) before each statement, or the import worker reads the index from each `working` step plus a per-statement mark, so after a crash the host restarts the parse on the fresh instance with that statement marked to skip (a new optional field in the parse request, for example `failed_statements: [{ index, line }]`), and the parser reports each marked statement the way `read_statement` reports one sqlparser cannot read (a warning "This statement could not be read (it is nested too deeply to read here)" or similar, and a skipped entry with its summary), then reads the rest. Bound the retries (a crash on every statement must end as a failed import, not a loop). Record the shape as a Decision; keep native behavior unchanged (natively the field is absent and the 100,000-term statement reads, as spike #307 measured).
3. A crash outside any statement (dialect detection, statement splitting, the JSON importer) fails the whole import with a message (`internal` or `parse_error`, recorded), the diagram unchanged, and the next import works on a fresh worker.
4. The time limit (CR-04.8): the import worker cannot stop itself inside a long `advance()` call, and the core worker cannot terminate a worker the page started (D16). A watchdog on the page side fits: the import worker reports a step after every slice (about 20 ms), so the page (or whoever owns the import worker) treats no step for longer than the limit while a parse runs as stuck, terminates and restarts the import worker (fact 1) and fails that parse with a message such as "The import took too long and was stopped". Pick the limit (for example 10 seconds without a step, so a long but working 10 MiB import never trips it) and how the page learns a parse is running (for example the import worker also posts its parse start, steps and end to the page on a second port). Record both. A test sets a short limit through a hook that only tests use (for example a global set by an init script), never a URL parameter users could set by accident.
5. Tests: Vitest on fakes for the host's restart, resume with the marked statement, bounded retries and the watchdog; a Rust test that the `failed_statements` field reports and skips exactly those statements; the crate's Bun module test with a real 100,000-term statement in `import.wasm` (Bun is not V8, so check that Bun also overflows; if not, keep the real case for the e2e test); e2e tests in a new file `apps/web/tests/e2e/core-wasm-import-recovery.spec.ts` with `?core=wasm`: `CR-04.7` an SQL file with two tables and one `SELECT 1 + 1 + ... ;` of 100,000 terms between them imports both tables with that statement in the import log as failed, the open diagram's tables untouched, then a second import succeeds with no reload; `CR-04.8` with a short limit set by the test hook, an import is stopped with the message, then the next import (limit back to normal) succeeds.

## Code

Files: `apps/web/src/lib/core/import-worker.ts`, `import-parser-host.ts`, `start-core-worker.ts`, perhaps a new `import-worker-watchdog.ts`, their tests, `crates/dbtablesketch-core/src/import/` (the marked statements, natively unused), `crates/dbtablesketch-wasm/src/import_parser.rs`, `crates/dbtablesketch-wasm/tests/wasm-core.test.ts`, `apps/web/tests/e2e/core-wasm-import-recovery.spec.ts`, this plan's README.

1. Restart on a crash (fact 1) and the failed statement (facts 2, 3).
2. The watchdog (fact 4).
3. The tests (fact 5).

## Steps

1. `git pull` on `feat/rust-core-wasm`; build the modules (README Handoff) after any Rust change.
2. Follow the Code section; `cargo test -p dbtablesketch-core --locked` (with and without `--no-default-features`), the harness's conformance run (116) if Rust changed, `bun test crates/dbtablesketch-wasm/tests/`, `bun run check`, `bunx --bun vitest run src/lib/core` in `apps/web`, then `cargo clean`. No Playwright.
3. Commit (`feat:[#253] ...`, `test:[#253] ...`) with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke. PF-01.5 at 15% (#694) and PF-03.1 in `performance` are known near-flakes on the TypeScript core: re-run once.

## Done when

- When the CR-04.7 and CR-04.8 e2e tests pass in CI, the CR-04.3 to CR-04.6 tests still pass, and every check on the head commit passes.

## Review before ending

- Native import behavior unchanged (`passing-checks.txt` 116, the 13 SQL fixtures unchanged); the default app still on the TypeScript core; `// AC:` markers above `#[test]`; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (the failed statement shape, the restart, the limit and its test hook, what part 7 must carry over when the app switches).
