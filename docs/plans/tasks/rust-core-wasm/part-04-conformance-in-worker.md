# Part 4: conformance in a Web Worker and equal results (CR-04.3, CR-04.4)

## Goal

The conformance suite passes against the WASM core in a real Web Worker in CI with no check skipped (CR-04.3), and checks run against both the TypeScript and the WASM core give equal results on `every-field.dbts.json` and `blog.dbts.json`: open then `serialize` equal as JSON values, `search` results equal, PostgreSQL export equal byte for byte (CR-04.4). This is the gate before the app switches to the WASM core in part 7 (D2).

## Read first

1. This plan's README (Rules, Decisions D1, D11 to D14, Handoff: the adapter, the host, the switch, "For part 4").
2. `apps/web/src/lib/core/core-worker.test.ts` (the TypeScript core's CR-02.1 and CR-05.2 runs in a Web Worker: the pattern to copy), `wasm-core-worker.ts`, `wasm-core.ts`, `start-core-worker.ts`, `worker-transport.ts`.
3. `packages/core-protocol/conformance/harness.ts` (`runConformance`, capabilities and skips) and `conformance/index.ts`.
4. `crates/dbtablesketch-core-harness/tests/native-rust-core.test.ts` and `passing-checks.txt` (the native run, 116 checks).
5. `packages/file-format/fixtures/valid/every-field.dbts.json` and `blog.dbts.json` (only to know they exist), and the `acceptance` and `js` jobs in `.github/workflows/ci.yml` (which run the Vitest suites, and which already download the `wasm-modules` artifact).
6. `docs/plans/acceptance/07-platform.md`, CR-04.3 and CR-04.4 (only those two).

## Known facts

1. The app's Vitest suites run on Bun (`bunx --bun vitest run`), where `new Worker(new URL("./core-worker.ts", import.meta.url), { type: "module" })` is a real Web Worker; the TypeScript core's CR-02.1 and CR-05.2 tests run the whole conformance suite that way, one worker per check. The WASM test does the same with `wasm-core-worker.ts`. Part 3 ran the adapter on the real modules in Bun, so the glue's `instantiateStreaming` (or its fallback) works there; if a file URL fetch does not, load the bytes and pass them to the glue's init, and record it.
2. CR-04.3 asks for every check passed with none skipped: the WASM core must report the same capabilities as the native core (all of them, `import:` formats included, part 2) and pass all 116 checks, including the import checks through the in-worker import host (part 3) and the cancel check that measures time. A check that fails only on WASM is a bug to fix in the adapter, the host or the crate, not a skip.
3. CR-04.4's checks belong in `packages/core-protocol` (spike #307's recommendation: "Part 2's checks as conformance tests in `packages/core-protocol`, run against the TypeScript and the WASM core") or in the app's core tests; they need both cores: the TypeScript core in process (`createTypescriptCore` through `inProcessTransport`) or in its worker, and the WASM core in its worker. Compare: `open` then `serialize` as parsed JSON values, ignoring nothing but what both cores set from the clock (check whether `meta` times differ; compare the rest exactly), `search` results for a few queries (table name, column `table.column`, a type), and `export` of PostgreSQL SQL byte for byte.
4. The modules must exist where these Vitest tests run: the `js` job already downloads `wasm-modules` (part 3), the `acceptance` job does not (part 3 Handoff), and that already fails CI on the branch head 162b16c: `acceptance`'s script tests build the app (the design preview flag and bundle size tests) and stop at "`wasm-modules/core/core.js` is missing" (run 49079900658; part 3's own run skipped `acceptance` after `performance` failed). Give `acceptance` `needs: wasm` and the same download step before its script tests and its Vitest loop, first, as its own commit, so the CR-04.3 and CR-04.4 tests run and report there; locally `bun run build:wasm` in `apps/web` first.
5. Tests name their criteria in their titles: `CR-04.3 the WASM core passes every conformance check in a Web Worker and skips none`, `CR-04.4 ...` per comparison. The native harness and `passing-checks.txt` stay as they are.
6. Each check starts its own worker, and the WASM worker compiles `core.wasm` each time; if that makes the suite slow (over about a minute), compile once in the test and hand the compiled `WebAssembly.Module` to each worker, or keep per-check workers and raise the test's timeout; record the time.

## Code

Files: `apps/web/src/lib/core/wasm-core-worker.test.ts` (CR-04.3), the CR-04.4 test file (for example `apps/web/src/lib/core/core-equal-results.test.ts`, or in `packages/core-protocol`), fixes in `wasm-core.ts`, `import-parser-host.ts` or the crate if a check fails, `.github/workflows/ci.yml` (`acceptance` gets the modules), `scripts/ci/workflow-gates.test.ts` if it pins the `acceptance` job's needs, this plan's README.

1. The CR-04.3 test (fact 1, 2, 6).
2. The CR-04.4 tests (fact 3).
3. The `acceptance` job wiring (fact 4).
4. Fix what fails, smallest change first; a core behavior difference between TypeScript and Rust goes into a Decision with the reference (the TypeScript core wins, as in CR-03).

## Steps

1. `git pull` on `feat/rust-core-wasm`.
2. `cd apps/web && WASM_BINDGEN=<the CLI> bun run build:wasm` (Handoff of part 3), then follow the Code section; `bun run check`, `bunx --bun vitest run src/lib/core` in `apps/web`, `bun test crates/dbtablesketch-wasm/tests/`, Rust checks only if Rust changed, then `cargo clean`.
3. Commit (`test:[#253] ...`, `fix:[#253] ...`, `ci:[#253] ...`) with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke. PF-01.5 at 15% (#694) and PF-03.1 in `performance` are known near-flakes on the TypeScript core: re-run once.

## Done when

- When the CR-04.3 test runs all checks against the WASM core in a Web Worker with none skipped and none failed, the CR-04.4 tests pass on both fixtures, both run in CI's `acceptance` job, and every check on the head commit passes.

## Review before ending

- No conformance check changed to make the WASM core pass; `passing-checks.txt` untouched; the default app still on the TypeScript core; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (the suite's time, any core difference found and fixed, how the tests get the modules).
