# Part 3: the worker loads the WASM core (CR-04.2)

## Goal

The app's core worker can run the Rust core from `core.wasm` instead of the TypeScript core, behind a switch the tests use: both modules load by relative URL (`new URL(..., import.meta.url)`) with `WebAssembly.instantiateStreaming`, from content-hashed file names, under the static build's base path (CR-04.2). Imports work through a host that runs `import.wasm` (in the core worker for now; part 5 moves it to its own import worker). The app's default stays the TypeScript core (D2).

## Read first

1. This plan's README (Rules, Decisions D1 with its final interface, D5 to D10, Handoff: entry points, bytes shape, part 2's note on keeping each request's buffer).
2. `apps/web/src/lib/core/`: `core-worker.ts`, `start-core-worker.ts`, `core-worker-script.ts`, `worker-transport.ts`, `transferables.ts`, `core-client.ts`, `index.ts`, and `ts-core/index.ts` (`createTypescriptCore`, the `CoreHandler` shape it returns).
3. `crates/dbtablesketch-wasm/README.md`, `src/lib.rs`, `src/bytes.rs`, `src/import_parser.rs`, `tests/wasm-core.test.ts` (the JavaScript side of every entry point, already exercised in Bun), `scripts/build-wasm.ts`.
4. `apps/web/vite.config.ts` (`PUBLIC_BASE_PATH`, `paths`), `apps/web/playwright.config.ts` (`basePath = "/dbtablesketch/app"`, the `webServer` build), `.github/workflows/ci.yml` (the `rust`, `js`, `e2e` and `performance` jobs: where the app is built), `.github/workflows/website.yml` (the "website build" job builds the app too), `scripts/ci/changes.ts`.
5. `docs/plans/acceptance/07-platform.md`, CR-04.2 and CR-04.3 (only those two).

## Known facts

1. The worker today runs a `CoreHandler` (`(message, send) => void`) from `createTypescriptCore`. A `createWasmCore` with the same shape keeps `core-worker.ts` a one-line choice: it turns each request's `ArrayBuffer`s into `{ "$bytes": <index> }` plus the concatenated bytes and lengths (D6, part 1's bytes shape), calls `handleMessage`, posts the messages back with their buffers restored (transferred), and while `hasPendingWork()` is true calls `runPendingWork()` in turns that yield to the event loop (for example a `MessageChannel` or `setTimeout(0)` loop), so a `cancel` arriving mid-job reaches the core between slices, as the native harness does.
2. Imports (D1 final interface): after each `handleMessage` the adapter reads `takeImportParseRequests()`, gives each request and its own copy of the request's buffer to an import host, and feeds the host's steps back with `deliverImportProgress`, `deliverImportResult` or `deliverImportFailure`, then runs pending work. Define the host as a small interface (for example `ImportParserHost.parse(parseRequest, bytes, onStep)` with a way to stop a parse) so part 5 can swap in the import worker. In this part the host instantiates `import.wasm` in the core worker and advances `WasmImportParser` one slice per event loop turn. A `cancelled` answer for a job stops its parse.
3. Loading (CR-04.2): each module is fetched by `new URL("<file>", import.meta.url)` and compiled with `WebAssembly.instantiateStreaming` (falling back to `instantiate` on an array buffer only when the server sends the wrong MIME type, if you keep a fallback at all; GitHub Pages sends `application/wasm`, spike #307). Vite emits a `new URL(..., import.meta.url)` asset with a content hash in its name and rewrites the URL relative to the worker's chunk, so it loads under `/dbtablesketch/app/` with no base path in the code. Use the `wasm-bindgen --target web` glue's init function with the URL (or with the response) rather than writing a loader by hand, if it gives the same; check the glue does not hard-code a path.
4. Where the modules come from: `scripts/build-wasm.ts --out <folder>` writes the glue and `.wasm` files. The app must import them from inside its source tree (for example `apps/web/src/lib/core/wasm-modules/`, git-ignored), so every place that builds the app needs them first: locally a `bun run build:wasm` script (and the README), in CI the jobs that build the app (`js` for the bundle size, `e2e`, `performance`, and `website build`). Building Rust in each of those is slow; build the modules once and pass them on (an artifact from the `rust` job, or a small job of its own that the app jobs need), with the cargo cache. If you add a job, say so in Handoff (the adviser runs `sync-required-checks.ts`). `changes.ts` must route crate changes to the jobs that now depend on the modules.
5. Once the app imports the glue, nobody can build or type-check the app without building Rust first, unless the WASM path is loaded only behind the switch with a dynamic import and its types come from a committed declaration file. Choose one: (a) the modules are always built before the app (CI and a local script; `bun run check` needs the generated `.d.ts`), or (b) a dynamic import behind the switch with committed type declarations, so the default build does not need them until part 7. Record the choice as a Decision; (a) is simpler if CI already passes the modules to every app build.
6. The switch: a build-time or URL setting the tests use (for example `PUBLIC_CORE=wasm` at build time, or a query parameter read once at worker start); the default stays the TypeScript core. Name it plainly and document it in the crate README.
7. CR-04.2's test: an e2e test in its own file (`apps/web/tests/e2e/core-wasm-loading.spec.ts`) on the app built under `/dbtablesketch/app` with the switch on, which checks that both `.wasm` files are requested by content-hashed names under the base path with `application/wasm`, that `core.wasm` answers (the editor opens a sample diagram), and that an import through the import host works. Title `CR-04.2 ...`. Every test opens its own page. Never run Playwright locally; CI runs it.
8. The worker script is kept as a Blob URL for offline (PG-10.2, `core-worker-script.ts`): a Blob URL worker resolves `import.meta.url` to the blob, so relative `.wasm` URLs break there. The WASM path must resolve module URLs against the app's real origin and base (for example pass the URLs in from the page, or resolve them at build time to absolute paths under the base) and the offline cache must also keep the `.wasm` files once part 7 makes them the default. In this part make the switch path correct under the kept Blob URL too, or record that the switch disables the kept script until part 7 and why.

## Code

Files: `apps/web/src/lib/core/wasm-core.ts` (the adapter), `apps/web/src/lib/core/import-parser-host.ts` (the interface and the in-worker host), `core-worker.ts`, perhaps `start-core-worker.ts` and `core-worker-script.ts`, Vitest tests next to them (the bytes conversion and the job loop with a fake `WasmCore`), `apps/web/tests/e2e/core-wasm-loading.spec.ts`, `apps/web/package.json` (`build:wasm`), `.gitignore`, `.github/workflows/ci.yml` and `website.yml` (fact 4), `scripts/ci/changes.ts`, `crates/dbtablesketch-wasm/README.md`, this plan's README.

1. The adapter (fact 1) and the import host (fact 2), with Vitest tests on a fake module.
2. Loading and the switch (facts 3, 5, 6, 8).
3. The build wiring (fact 4).
4. The CR-04.2 e2e test (fact 7).

## Steps

1. `git pull` on `feat/rust-core-wasm`.
2. Follow the Code section. Locally: `bun scripts/build-wasm.ts --out <the app folder>`, `bun run check`, `bunx --bun vitest run src/lib/core` in `apps/web`, `bun test crates/dbtablesketch-wasm/tests/`, the app's `vite build` with the switch on and off (check the hashed `.wasm` names in `build/`), then `cargo clean`. No Playwright.
3. Commit (`feat:[#253] ...`, `ci:[#253] ...`, `test:[#253] ...`) with this README's Status and Handoff, push, wait for CI on the head commit (29 check runs, or more if a job was added) and fix what this part broke.

## Done when

- When the CR-04.2 e2e test passes in CI on the build under `/dbtablesketch/app` with the switch on, the app with the switch off is unchanged (every other e2e and parity test passes), and every check on the head commit passes.

## Review before ending

- The default app still runs the TypeScript core; `dbtablesketch-core` unchanged unless a bug needed it; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (the switch, where the modules are built and how CI passes them, the fact 5 and fact 8 choices, the host interface for part 5).
