# Part 8: Budgets and speed (CR-04.9, CR-04.10)

## Goal

The `wasm` block in `performance-budgets.json` (`coreGzipBytes`, `importGzipBytes`, `totalGzipBytes`, gzip level 9, set from CI's measured build plus about 10%, total never above 2,000,000) checked by `scripts/bundle-size.ts` in the `js` job (CR-04.10), and the 1 MiB PostgreSQL import on the WASM core within the `import` budget in Chrome with no main-thread task over 50 ms, named as CR-04.9 by the tests that already measure it. Then the pull request is ready with its description.

## Read first

1. This plan's README (Rules, Decisions D22, D27, D28, Handoff: "For part 8").
2. `scripts/bundle-size.ts` and `scripts/bundle-size.test.ts` (how the JavaScript is measured and tested on fixture builds).
3. `performance-budgets.json` (the `$comment` and the `bundle` block).
4. `apps/web/tests/performance/import-speed.spec.ts`, only the two test titles (`CR-02.2 ...` at about line 248, `PF-03.1 ...` at about line 286).
5. `.github/workflows/ci.yml`, the `js` job's "Bundle size against its budget (PF-03.1)" step.
6. `docs/plans/acceptance/07-platform.md`, CR-04.9 and CR-04.10 (only those two).

## Known facts

1. The modules in the build: `apps/web/build/_app/immutable/assets/core_bg.<hash>.wasm` and `import_bg.<hash>.wasm` (part 7 Handoff). Sizes at part 7 (`c8c8351`): `core.wasm` about 325 KB gzip, `import.wasm` about 673 KB gzip, so the budgets land near 360,000, 750,000 and 1,100,000; take the real numbers from CI (fact 3), not these.
2. D28: keep the parsed import's text reader in `core.wasm`; the budget allows it. The rule is the `bundle` rule: CI's measured size plus about 10%, rounded up to the next 10 kB. `totalGzipBytes` is the budget for both modules together, never above 2,000,000 (a test reads the file and checks it).
3. "Set from the first real build": first push the measuring code with the script printing both sizes (and placeholder budgets that pass, for example the fact 1 numbers), read the `js` job's log for the sizes CI measured, then set the three budgets from them in a second commit. Record both measured sizes and the budgets in Handoff.
4. CR-04.9 is already measured: the two import tests run the 1 MiB PostgreSQL file through the real editor, now on the WASM core (part 7: 715 ms, no task over 50 ms). Name the criterion in both titles, as other tests carry two IDs (`test("TB-02.1 TB-12.1 ...")`): `CR-04.9 CR-02.2 the main thread never blocks ...` and `CR-04.9 PF-03.1 importing a 1 MB SQL file ...`. Do not change what they measure or their budgets.
5. `docs/plans/04-decisions.md` D10 still says "Load WASM with `WebAssembly.instantiateStreaming`"; D22 changed this (the page compiles both modules with `WebAssembly.compileStreaming` and posts the compiled modules to the workers). Reword that bullet to say so; keep its `application/wasm` content type note.
6. No budget other than the new `wasm` block changes (the `bundle` block stays as it is, even though the JavaScript shrank).

## Code

Files: `scripts/bundle-size.ts`, `scripts/bundle-size.test.ts`, `performance-budgets.json`, `apps/web/tests/performance/import-speed.spec.ts` (titles only), `.github/workflows/ci.yml` (the step's name, if it now checks the WASM sizes too), `docs/plans/04-decisions.md` (D10's one bullet), this plan's README.

1. In `bundle-size.ts`, next to `bundleSizes`:

   ```ts
   export type WasmSizes = { coreGzipBytes: number; importGzipBytes: number; totalGzipBytes: number };
   export type WasmBudget = WasmSizes;
   /** The two WebAssembly modules of a static build, gzip level 9: core_bg.*.wasm and import_bg.*.wasm under _app/immutable/assets/. */
   export function wasmSizes(buildFolder: string): WasmSizes; // throws when either module is missing or found twice
   /** One line per budget the sizes exceed; empty within budget. */
   export function wasmProblems(sizes: WasmSizes, budget: WasmBudget): string[];
   ```

   The main block reads `budgets.wasm`, prints `core.wasm: <n> bytes gzip (budget <m>)`, the same for `import.wasm` and the total, and exits 1 when `bundleProblems` or `wasmProblems` finds any. Update the file's top comment.
2. `performance-budgets.json`: a `wasm` block after `bundle`; in `$comment`, replace "WASM sizes (Phase 1b) are added here when they are checked." with what the block measures (CR-04.10, the two files, gzip level 9, the same rule as `bundle`, total never above 2,000,000).
3. Tests in `bundle-size.test.ts`, on fixture builds as the existing ones: `CR-04.10 the WASM sizes are each module's gzip at level 9 and their sum`, `CR-04.10 a build missing a module fails loudly`, `CR-04.10 each WASM budget exceeded is one problem with the measured and budget bytes`, `CR-04.10 performance-budgets.json has the wasm budgets with the total at most 2,000,000`.
4. The two import test titles (fact 4); D10's bullet (fact 5).
5. Mark the pull request ready (`gh pr ready 713`) and replace its description (`gh pr edit 713 --body-file <file in ~/prefetch/dbtablesketch/rust-core-wasm/>`): what the pull request does in a few short paragraphs (the Rust core built as `core.wasm` and `import.wasm`; the app runs it in its worker with the import parser in its own worker, loaded at idle; recovery from a crashed or stuck parse; the TypeScript core kept only for tests; the speed work of D25 to D27 with the numbers; the budgets), then "Test plan" as plain bullets (no checkboxes) naming the CI jobs and the criteria they cover (CR-04.1 to CR-04.12). It names issue #253 as "Part of #253", never "Closes #253". No em-dash characters.

## Steps

1. `git pull` on `feat/rust-core-wasm`; build the modules (`cd apps/web && bun run build:wasm`, README Handoff), then `cd apps/web && bunx --bun vite build --sourcemap hidden` and `bun scripts/bundle-size.ts` to see the local sizes.
2. Follow the Code section 1 to 4; `bun run check`, `bun test scripts/bundle-size.test.ts`, `bun run test`. No Playwright, no Rust changes (if cargo runs, `cargo clean`).
3. Commit (`ci:[#253] ...` for the script and budgets, `test:[#253] ...`, `docs:[#253] ...`) with this README's Status and Handoff, push, read the sizes from the `js` job's log on that commit, set the budgets from them (fact 3), commit and push again, wait for CI on the head commit (30 check runs) and fix what this part broke. PF-01.5, PF-03.1, RL-09.2 and PG-11.2 are known near-flakes: re-run once.
4. Code section 5 once every check on the head commit passes.

## Done when

- When the `js` job checks both modules against the `wasm` budgets set from CI's sizes, the CR-04.10 tests and the renamed CR-04.9 tests pass in CI, every check on the head commit passes, and the pull request is ready with its description.

## Review before ending

- No budget changed but the new `wasm` block; the import tests measure what they did; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (the measured sizes and the budgets, the pull request ready, anything left for the adviser's fold).
