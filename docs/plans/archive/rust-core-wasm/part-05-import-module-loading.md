# Part 5: the import worker and loading import.wasm (CR-04.5, CR-04.6)

## Goal

`import.wasm` runs in an import worker of its own (D1), behind the `ImportParserHost` interface part 3 defined. It is not requested before the editor has rendered, is fetched and compiled at low priority once the editor is idle, and under Save-Data (`navigator.connection.saveData`) is fetched only when an import starts (CR-04.5). An import started before it is ready waits for it and succeeds (CR-04.6). Still behind `?core=wasm` (D13); the default app stays on the TypeScript core.

## Read first

1. This plan's README (Rules, Decisions D1 with its final interface, D11 to D15, Handoff: the host interface, "Host for part 5").
2. `apps/web/src/lib/core/import-parser-host.ts` and its test, `wasm-core-worker.ts`, `wasm-core.ts` (how the adapter calls the host and stops a parse), `start-core-worker.ts` (`coreChoiceFrom`, how the WASM worker starts), `worker-transport.ts`.
3. `apps/web/src/lib/app-prefetch.ts` (`prefetchAppCodeWhenIdle`: the app's idle hook after the first page renders) and where `routes/+layout.svelte` calls it.
4. `apps/web/tests/e2e/core-wasm-loading.spec.ts` (part 3's tests: how they open the app with `?core=wasm` and watch the `.wasm` requests).
5. `docs/plans/acceptance/07-platform.md`, CR-04.5 and CR-04.6 (only those two).

## Known facts

1. Today `inWorkerImportParserHost` instantiates `import.wasm` inside the core worker on the first import (part 3). This part replaces it with an import worker (`import-worker.ts`) that holds the `import.wasm` instance and runs `WasmImportParser` one slice per turn, as the in-worker host does, and an `importWorkerParserHost` in the core worker that implements `ImportParserHost` by messages: a parse request with its bytes (transferred), steps back as the host's `ImportParseStep` (JSON text untouched), `stop`. Keep the in-worker host only if a test still needs it; otherwise remove it.
2. Who starts the import worker: the core worker (a worker started from a worker) keeps the import machinery next to the core that uses it; the page knows when the editor is idle. Pick one and record it as a Decision, for example: the core worker starts the import worker and asks it to load the module when the page tells it the editor is idle (a control message outside the protocol envelope, sent by `startCoreWorker`'s caller from `prefetchAppCodeWhenIdle`, or a `CoreClient` method), or the page starts the import worker at idle and hands the core worker a `MessagePort` to it. Whichever: the core worker never blocks on it, and part 6 must be able to terminate and replace the import worker without touching the core worker.
3. CR-04.5's three rules: (a) no request for `import_bg-<hash>.wasm` before the editor has rendered (the app's first page and the editor's canvas); (b) once idle, one fetch at low priority (`fetch(url, { priority: "low" })` where supported) compiled with `WebAssembly.compileStreaming` (or the glue's init on the response) and instantiated, so the first import does not wait; (c) when `navigator.connection?.saveData` is true, no fetch at idle, only when an import starts. `navigator.connection` exists only in Chromium (spike #307), so absent means not Save-Data.
4. CR-04.6: a parse request that arrives before the module is ready waits for the same load (one fetch, never two) and then parses; `progress` and `cancel` still work while it waits (a cancel during the wait stops the parse when the module arrives, with no result delivered).
5. Tests in a new e2e file `apps/web/tests/e2e/core-wasm-import-loading.spec.ts`, each opening its own page with `?core=wasm`: `CR-04.5` no import module request before the editor shows, one request after idle, and its priority low (Chromium's request priority through the page's CDP session `Network.requestWillBeSent` `request.initialPriority`, or record what you could check instead); `CR-04.5` with Save-Data on (an init script that defines `navigator.connection.saveData = true`) no request until an import starts, then one; `CR-04.6` with the module's response held back by `page.route` until after the import starts, the import waits and succeeds (the tables appear). Vitest tests for the host's waiting, one-fetch and cancel-while-waiting rules on fakes. Never run Playwright locally.
6. Part 6 builds recovery on this worker: a trap or stack overflow fails the statement and gets a fresh instance from the kept compiled `WebAssembly.Module`, and a time limit terminates and restarts the import worker. Keep the compiled module where a restarted worker can get it without a new fetch (for example the core worker keeps it and sends it to each new import worker; `WebAssembly.Module` can be posted).

## Code

Files: `apps/web/src/lib/core/import-worker.ts`, `import-parser-host.ts` (the worker host), `wasm-core-worker.ts`, `start-core-worker.ts` and `app-prefetch.ts` if the page drives the idle load, Vitest tests next to them, `apps/web/tests/e2e/core-wasm-import-loading.spec.ts`, `crates/dbtablesketch-wasm/README.md` (how the modules load), this plan's README.

1. The import worker and the host by messages (facts 1, 2, 6).
2. The load rules (facts 3, 4).
3. The tests (fact 5).

## Steps

1. `git pull` on `feat/rust-core-wasm`; `cd apps/web && WASM_BINDGEN=<the CLI> bun run build:wasm` (README Handoff).
2. Follow the Code section; `bun run check`, `bunx --bun vitest run src/lib/core` in `apps/web` (the CR-04.3 and CR-04.4 tests must still pass: imports now go through the import worker), the app's `vite build` (the import worker chunk and the `.wasm` names), then `cargo clean` if cargo ran. No Playwright.
3. Commit (`feat:[#253] ...`, `test:[#253] ...`) with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke. PF-01.5 at 15% (#694) and PF-03.1 in `performance` are known near-flakes on the TypeScript core: re-run once.

## Done when

- When the CR-04.5 and CR-04.6 e2e tests pass in CI, the CR-04.3 and CR-04.4 tests still pass with imports through the import worker, and every check on the head commit passes.

## Review before ending

- The default app still on the TypeScript core and requests no `.wasm`; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (who starts the import worker and how the idle load is triggered, where the compiled module is kept for part 6, what the priority test could check).
