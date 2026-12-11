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
