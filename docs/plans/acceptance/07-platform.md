# Acceptance: Platform (CR, PF, TH, SV, TP)

Plan: [02-feature-inventory.md](../02-feature-inventory.md) section 30,
core: [09-core-interface.md](../09-core-interface.md), data:
[06-data-model.md](../06-data-model.md), UI:
[11-ui-architecture.md](../11-ui-architecture.md), decisions D11 and D12 in
[04-decisions.md](../04-decisions.md). Rules: [README.md](README.md).

## CR-01 Core protocol package

Phase 0.

- [x] CR-01.1 `packages/core-protocol` exports types for the envelope, every request, response, operation and event in `09-core-interface.md`. (#319)
- [x] CR-01.2 A conformance harness drives a core only through messages and passes against a stub core that answers `hello`. (#319)

## CR-02 Temporary TypeScript core

Phase 1.

- [x] CR-02.1 The TypeScript core runs in a Web Worker and implements every request the Phase 1 UI uses: session, `apply` with every Phase 1 operation, undo and redo, viewport and index, search, import, export, validation, clipboard.
- [x] CR-02.2 The main thread never blocks for more than 50 ms while the core imports a 1 MB SQL file.
- [x] CR-02.3 The UI never reads or changes the document directly (a lint rule forbids importing the core's internals outside `lib/core`).
- [x] CR-02.4 When the worker crashes, the app restarts it, restores the diagram from the recovery draft and tells the user the work is restored and the undo history was lost.

## CR-03 Rust core crate

Phase 1b. Plan: [09-core-interface.md](../09-core-interface.md), crates in [10-architecture.md](../10-architecture.md#folder-structure), decisions D3 and D4 in [04-decisions.md](../04-decisions.md). The TypeScript core (CR-02) is the reference the Rust core must equal.

- [ ] CR-03.1 `dbtablesketch-core` reads every fixture in `packages/file-format/fixtures/valid/` and writes it back equal to the fixture as a JSON value.
- [ ] CR-03.2 Its upgrade steps open every fixture in `packages/file-format/fixtures/upgrade/` (version 0 onward) to the same document as the TypeScript core's upgrade (CR-06.2), and the fixtures in `packages/file-format/fixtures/newer/` are reported as read-only (CR-06.3).
- [ ] CR-03.3 The conformance suite (CR-05) passes against the native Rust core, driven only through messages by a test harness in CI, with no check skipped: every Phase 1 operation, its undo and redo give the same document as the TypeScript core.
- [ ] CR-03.4 Validation reports the same issue codes, with the same object ids, as the TypeScript core on a shared set of issue fixtures that both cores' tests run (EX-12.1, EX-12.4).
- [ ] CR-03.5 SQL import reads the 13 SQL fixtures in `apps/web/src/lib/core/ts-core/import/sql/fixtures/` with the same counts of tables, columns, relationships and indexes as the TypeScript importer's tests, including the six `ADD GENERATED ... AS IDENTITY (SEQUENCE NAME ...)` statements, read by the token pre-pass.
- [ ] CR-03.6 A statement SQL import does not need or cannot parse becomes a warning naming its line, and the rest of the file is still imported; no single statement fails the whole file.
- [ ] CR-03.7 SQL export writes, byte for byte, what the TypeScript core writes for each dialect it exports, on every file format fixture and on the import fixtures' diagrams.
- [ ] CR-03.8 JSON and DBML export write, byte for byte, what the TypeScript core writes on the same diagrams.
- [ ] CR-03.9 Search returns the same results, in the same order, as the TypeScript core for the queries of its search tests.
- [ ] CR-03.10 Auto layout gives the same table positions as the TypeScript core, within 1 pixel, and lays out 200 tables natively within the PF-03.1 budget (`autoLayout` in `performance-budgets.json`).
- [ ] CR-03.11 The crate has no I/O: a CI check fails when `cargo tree -p dbtablesketch-core` lists `axum`, `sqlx`, `tokio` or another I/O crate, and the crate builds for `wasm32-unknown-unknown`.
- [ ] CR-03.12 sqlparser is pinned to an exact version (`=x.y.z`), a CI check fails on any other version requirement, and a test fails when an upgrade changes any count of CR-03.5 on the 13 fixtures.
- [ ] CR-03.13 The protocol types in `packages/core-protocol` are generated from the Rust types with `ts-rs` and committed; CI fails when a fresh generation differs from the committed files.

## CR-04 Core compiled to WASM

Phase 1b. Plan: [09-core-interface.md](../09-core-interface.md), decisions D10 and D11 in [04-decisions.md](../04-decisions.md). CR-02.2, CR-05.2, PF-03.1 and PF-03.2 were proved on the TypeScript core in Phase 1; the criteria below prove them again on the WASM core.

- [ ] CR-04.1 CI builds `crates/dbtablesketch-wasm` twice with `[profile.wasm-release]` and no `wasm-opt`: `core.wasm` without the `import` feature and `import.wasm` with only the import parsers, using the `wasm-bindgen` CLI at the crate's exact version, downloaded with its sha256 checked.
- [ ] CR-04.2 The app loads both modules by relative URL (`new URL(..., import.meta.url)`) with `WebAssembly.instantiateStreaming`, from content-hashed file names, and they load under the `/dbtablesketch/` base path of the static build.
- [ ] CR-04.3 The app's worker runs the WASM core for every request the UI uses (CR-02.1's list), and the conformance suite (CR-05) passes against it in a real Web Worker in CI with no check skipped.
- [ ] CR-04.4 Conformance checks run against both the TypeScript and the WASM core give equal results on `every-field.dbts.json` and `blog.dbts.json`: open then `serialize` equal as JSON values, `search` results equal, and PostgreSQL export equal byte for byte.
- [ ] CR-04.5 `import.wasm` is not requested before the editor has rendered and is fetched and compiled at low priority once the editor is idle; when `navigator.connection.saveData` is true it is fetched only when an import starts.
- [ ] CR-04.6 An import started before `import.wasm` is ready waits for it and succeeds (a test holds the module's response back until after the import starts).
- [ ] CR-04.7 A statement with 100,000 `1 + ` terms, which overflows the stack in `import.wasm`, is reported as a failed statement; the open diagram is unchanged, and the next import succeeds without reloading the page, on a fresh instance from the compiled module.
- [ ] CR-04.8 An import that runs past the import worker's time limit is stopped and reported as failed with a message, and the next import succeeds (a test sets a short limit).
- [ ] CR-04.9 The 1 MiB PostgreSQL import of PF-03.1 runs on the WASM core within the `import` budget of `performance-budgets.json` in Chrome in the CI performance job, with no main-thread task over 50 ms (CR-02.2's rule).
- [ ] CR-04.10 `performance-budgets.json` has a `wasm` block (`coreGzipBytes`, `importGzipBytes`, `totalGzipBytes`, gzip level 9, set from the first real build plus about 10%), `scripts/bundle-size.ts` fails the `js` job when a module is over it, and `totalGzipBytes` is never above 2,000,000.
- [ ] CR-04.11 The memory panel's core memory (PF-02.2) shows the WASM core's `wasm_memory_bytes` from the `stats` request: the linear memory of both modules, which grows when a 500-table diagram opens.
- [ ] CR-04.12 The TypeScript core is not in the app build: a CI check on the default build finds none of the `ts-core` modules in its JavaScript, and the TypeScript core runs only in tests, as the reference of CR-03 and CR-04.4.

## CR-05 Conformance test suite

Phase 1.

- [x] CR-05.1 The suite covers every Phase 1 request and operation, including undo of each operation and error codes.
- [x] CR-05.2 The suite passes against the TypeScript core in CI (and later against the WASM core, Phase 1b).

## CR-06 File format and upgrades

Phase 1.

- [x] CR-06.1 Saved documents follow `06-data-model.md` with `format: "dbtablesketch"` and `format_version: 1`; a JSON Schema for the format is published in the repository and validates every fixture. (#333)
- [x] CR-06.2 Documents with an older `format_version` are upgraded on open by ordered upgrade steps (tested with a synthetic version 0 fixture). (#333)
- [x] CR-06.3 Documents with a newer `format_version` open read-only with a warning. (#333)

## PF-01 Large diagram rendering

Phase 1.

- [x] PF-01.1 The UI renders only objects in view from the viewport subscription; the light index is sent once on open and then patched. (#591)
- [x] PF-01.2 Three levels of detail switch at about 50% and 25% zoom: full tables, name plus key columns, name only. (#591)
- [x] PF-01.3 The tables panel, search results and issue list are virtualized: with 5,000 tables the panel keeps fewer than 100 rows in the DOM. (#591)
- [x] PF-01.4 A scripted pan and zoom in headless Chromium in CI stays within the dropped-frame and long-task budgets (no main-thread task over 50 ms; dropped-frame share set in the budgets file) with 500 and 2,000 tables. The budgets are tuned by SPIKE-01 so they stand for the D11 targets (60 fps at 500 tables, at least 30 fps at 2,000), which CI runners without a GPU cannot measure directly. (#402)
- [x] PF-01.5 The PF-01.4 check runs on every pull request that changes the canvas, with the design preview's features in use (several selected tables, groups, hand-shaped lines, enum and attribute badges, presentation drawings), and stays within the same budgets at 500 and 2,000 tables (owner, 2026-12-02: stable and fast). (#591)
- [x] PF-01.6 Below 15% zoom with 500 or more tables in view (both measured and kept in the budgets file), the canvas draws tables as plain colored rectangles on one `<canvas>` from the light index, with no table nodes in Svelte Flow; a scripted pan with 5,000 tables at the lowest zoom, 10% (CV-01.2), stays within the PF-01.4 budgets, and the design preview's samples never switch (D11, owner 2026-12-10). (#529)

## PF-02 Memory and performance panel

Phase 1.

- [x] PF-02.1 The panel is off by default and turned on in settings; the choice is remembered. When on, the status bar shows a short summary (core memory and frame rate), and clicking it opens a popover with every metric (D12, owner 2026-12-10). (#523)
- [x] PF-02.2 It shows diagram size counts, frame rate, storage used and quota, and core memory; JS heap and device memory only where the browser exposes them, otherwise "not available in this browser". (#523)
- [x] PF-02.3 When memory or storage passes 80% of a known limit, the status bar summary turns amber and one toast per session suggests the simpler view or Save to file (D12, owner 2026-12-10). (#523)

## PF-03 Performance budgets in CI

Phase 1.

- [x] PF-03.1 CI measures import time for a 1 MB SQL fixture (under 1 s), auto layout of 200 tables (under 500 ms) and the app's JavaScript bundle size, and fails when a budget is exceeded. (#557)
- [x] PF-03.2 Budgets live in one config file; WASM size budgets are added in Phase 1b. (#557)

## TH-01 Light and dark theme

Phase 1.

- [x] TH-01.1 The app follows the system theme by default; View > Theme switches between System, Light and Dark, and the choice is remembered. (#581)
- [x] TH-01.2 Every screen, the canvas, table colors, note colors and dialogs pass text contrast checks (4.5:1, large text 3:1) and keep icons and lines that carry meaning at 3:1, in both themes. (Field and card outlines, WCAG 1.4.11, are left for TH-04 or a later accessibility pass; owner, 2026-12-11.) (#581)
- [x] TH-01.3 The canvas background, grid, lines and every canvas control follow the app's theme, also when it differs from the system theme (a light app on a dark system and the other way round) (owner report 2026-12-01). (#380)

## TH-04 Keyboard and screen reader support

Phase 1.

- [x] TH-04.1 Every action is reachable by keyboard; focus is always visible. (#604)
- [x] TH-04.2 On the canvas, Tab moves between tables (including tables outside the view, which the view pans to), arrow keys move the selected table one grid step (Shift for larger steps) as one undo step per run, and Enter opens it in the Tables list (reworded 2026-12-11 to the design preview). (#604)
- [x] TH-04.3 Tables, groups and notes on the canvas have accessible names ("Table users, 6 columns, 2 relationships"; lines are reached through their column, reworded 2026-12-11) and actions are announced ("Column email added"). (#604)
- [x] TH-04.4 axe finds no violations on the diagram list, the editor and every dialog. (#604)
- [x] TH-04.5 Focus is never trapped: Escape returns focus to the canvas region and the next Tab leaves it; F6 and Shift+F6 cycle between the top bar, panels, canvas and status bar. (#604)
