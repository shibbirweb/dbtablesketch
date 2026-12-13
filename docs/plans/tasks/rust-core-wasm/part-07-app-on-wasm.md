# Part 7: the app on the WASM core (CR-04.11, CR-04.12)

## Goal

The app runs the Rust core from WebAssembly by default, for every request the UI uses, with the TypeScript core out of the app build (checked in CI) and kept only in tests as the reference (CR-04.12). Offline starts keep working on the WASM core (PG-10.2, D12). The memory panel's core memory shows the linear memory of both modules from `stats` (CR-04.11). Every e2e, parity and performance test passes on the WASM core. A CHANGELOG line says what users get.

## Read first

1. This plan's README (Rules, Decisions D2, D11 to D21, Handoff: "For part 7").
2. `apps/web/src/lib/core/`: `start-core-worker.ts` (`coreChoiceFrom`, `startWasmCoreWorkers`), `core-worker.ts`, `wasm-core-worker.ts`, `core-worker-script.ts` (the kept Blob URL script, PG-10.2), `import-module-loading.ts`, `import-worker-restarts.ts`, `index.ts`.
3. `apps/web/src/lib/app-prefetch.ts`, `apps/web/src/lib/state/memory-monitor.svelte.ts` and its test (how core memory is read and shown).
4. `crates/dbtablesketch-core/src/session/requests.rs` (`stats`, `wasm_memory_bytes: 0`), `crates/dbtablesketch-wasm/src/lib.rs` (`memoryBytes`).
5. `apps/web/tests/e2e/offline-after-load.spec.ts`, `offline-same-origin.spec.ts`, `offline-pages.ts` (what the offline tests do), `apps/web/tests/e2e/core-wasm-pages.ts`.
6. `scripts/ci/changes.ts` (`canvasPatterns`), `scripts/bundle-size.ts`, `.github/workflows/ci.yml` (`js`, `performance`).
7. `docs/plans/acceptance/07-platform.md`, CR-04.11, CR-04.12 and PG-10.2 (only those).

## Known facts

1. The switch (D13) goes away from the app: the WASM core is the app's only core. `core-worker.ts`, `createTypescriptCore` and `ts-core/` stay for tests only (CR-02.1, CR-05.2, CR-04.4, the TypeScript core's own unit tests), never imported from app code. Tests that start the app's worker through `startCoreWorker` now get the WASM core; tests that need the TypeScript core in a worker start `core-worker.ts` themselves, as `core-worker.test.ts` does. Remove `?core=wasm` handling and adjust part 3's tests that check the default app loads no WebAssembly.
2. CR-04.12's CI check: a script (for example `scripts/ci/typescript-core-not-in-build.ts`, run in the `js` job after its app build) that proves no module under `apps/web/src/lib/core/ts-core/` is in the default build's JavaScript. Minified output has no paths, so read the module list from the build: hidden source maps' `sources` (the performance build already emits them, D3 of canvas-speed-margin), or a Vite plugin that writes the bundled module ids. Test the script on a fixture build that does contain one (it must fail), named `CR-04.12 ...`, in `scripts/`.
3. Offline (D12): a `blob:` worker cannot resolve the `.wasm` URLs. The page already keeps `import.wasm` compiled (D16) and posts the `WebAssembly.Module`; do the same for `core.wasm` (the page compiles it with `compileStreaming` once, posts it to the core worker, which instantiates it with the glue's `initSync`), so neither worker fetches `.wasm` itself and both can start from kept Blob URL scripts (`core-worker-script.ts` keeps the WASM core worker's and the import worker's scripts). Check CR-04.2's wording still holds ("load ... with `WebAssembly.instantiateStreaming`"); if the page compiles with `compileStreaming` and the workers instantiate the posted module, reword CR-04.2 to match what the app does (a criterion change made in the same pull request, unticked until its test passes again) and record it. The offline e2e tests (PG-10.1, PG-10.2) must pass on the WASM core.
4. CR-04.11: `stats` answers `wasm_memory_bytes: 0` because the pure core cannot read its memory. Fill it where memory is known: the WASM adapter (or the wasm crate's `handleMessage` for `stats`) adds `core.wasm`'s linear memory (`memoryBytes`) and the import worker's last reported memory (the import worker can report its instance's `memory.buffer.byteLength` with its steps or on request), so the memory panel shows both. A test opens a 500-table diagram and sees the number grow (an e2e test in its own file, or a Vitest test on the worker with a generated diagram), named `CR-04.11 ...`.
5. Speed: the `performance` job now measures the WASM core (canvas pans, auto layout PF-03.1, the 1 MiB import PF-03.1). Add the crates and the WASM files to `changes.ts`'s `canvasPatterns` so crate changes run it. Part 8 owns CR-04.9 and the size budgets; but this part's head commit must pass every check. If the import speed misses because of the WASM path (bytes enter `core.wasm` as a JSON list of byte values, part 1 Handoff; the parsed import crosses as JSON text), fix the plain cause here (for example pass the bytes into the core as bytes) or stop and report with numbers. The known TypeScript core near-flakes (PF-01.5 at 15%, #694) still apply: re-run once.
6. The bundle size budget (`performance-budgets.json` `bundle`, PF-03.1) is JavaScript only; removing the TypeScript core shrinks the worker chunk, adding the glue grows it a little. Do not change budgets here (part 8 adds the `wasm` block).
7. CHANGELOG under `## [Unreleased]`: one line for users, for example "The editor now runs its diagram engine as WebAssembly, the same Rust code as the server, so opening, editing and importing large diagrams is faster and uses less memory." Only what is true and measured; say less if the numbers do not show it.

## Code

Files: `apps/web/src/lib/core/` (`start-core-worker.ts`, `wasm-core-worker.ts`, `import-worker.ts`, `core-worker-script.ts`, `import-module-loading.ts` or a new `core-module-loading.ts`, `wasm-core.ts`, `index.ts`), `apps/web/src/lib/app-prefetch.ts`, `apps/web/src/lib/state/memory-monitor.svelte.ts` if needed, `crates/dbtablesketch-wasm/src/lib.rs` if `stats` is filled there, the tests that change with the default, `apps/web/tests/e2e/` (part 3's default-app test, the CR-04.11 test), `scripts/ci/typescript-core-not-in-build.ts` and its test, `scripts/ci/changes.ts`, `.github/workflows/ci.yml`, `docs/plans/acceptance/07-platform.md` only for fact 3's rewording, `CHANGELOG.md`, `crates/dbtablesketch-wasm/README.md`, this plan's README.

1. The app on the WASM core (fact 1) with offline starts (fact 3).
2. `stats` memory (fact 4).
3. The CR-04.12 check (fact 2) and `changes.ts` (fact 5).
4. The CHANGELOG line (fact 7).

## Steps

1. `git pull` on `feat/rust-core-wasm`; build the modules (README Handoff).
2. Follow the Code section; `bun run check`, `bun run test` (scripts), `bunx --bun vitest run` in `apps/web`, the app's `vite build` and the CR-04.12 script on it, Rust checks if Rust changed, then `cargo clean`. No Playwright.
3. Commit (`feat:[#253] ...`, `ci:[#253] ...`, `test:[#253] ...`) with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke: the whole e2e and parity suite now runs on the WASM core, so a difference from the TypeScript core shows here; fix it in the core or the adapter (the TypeScript core is the reference, CR-03).

## Done when

- When the default app build runs the WASM core with no TypeScript core in its JavaScript (the CR-04.12 check passes in CI), the CR-04.11 test passes, the offline tests pass on the WASM core, and every check on the head commit passes.

## Review before ending

- No app code imports `ts-core/`; the preview and canvas unchanged (parity shards green); no budget changed; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (how offline starts load the modules, how `stats` gets the memory, the CR-04.12 check, the performance job's numbers on the WASM core for part 8, any criterion reworded).
