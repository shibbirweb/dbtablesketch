# Part 1: Metrics

## Goal

A `MemoryMonitor` state class that, while started, reads every metric of D12's table every 2 seconds through injected sources, and the TypeScript core's memory in its `stats` answer (D4). Unit tests name PF-02.2. No UI yet: part 2 adds the setting, the status bar summary and the popover.

## Read first

- `README.md` (rules, D3, D4) and Handoff (plan start).
- `docs/plans/04-decisions.md`, D12 (the metric table and "Where it shows and how it warns").
- `docs/plans/acceptance/07-platform.md` lines 54 to 56 (PF-02).
- The files the Code section names, by line range.

## Known facts

- Checked 2026-12-10 on `be8318a`: the core already answers `stats` with `{ wasm_memory_bytes, tables, columns, relationships, revision }` (`packages/core-protocol/src/requests.ts:67` to `:75`, documented in `docs/plans/09-core-interface.md:84`); the TypeScript core answers it in `apps/web/src/lib/core/ts-core/requests/session-requests.ts:151` to `:162` with `wasm_memory_bytes: 0`. `apps/web/src/lib/core/core-worker.test.ts:77` calls it.
- `CoreSession` (`apps/web/src/lib/state/core-session.svelte.ts`) holds the client as `#client` and wraps each request in a method (for example `setViewport` at `:251`); `counts` (`:62`) already holds tables, columns and relationships from the `changed` events.
- The rendered objects are `RenderCache.objects` (`apps/web/src/lib/state/render-cache.svelte.ts:40`, a `Map`); the editor creates one cache at `apps/web/src/lib/features/shell/diagram-editor.svelte:157`.
- State classes are provided through context with `provideX` and `useX` functions (pattern: `apps/web/src/lib/state/layout-state.svelte.ts:309` to `:315`).
- Unit tests of `.svelte.ts` classes run in Vitest in `apps/web` (pattern: `apps/web/src/lib/state/viewport-state.svelte.test.ts`).

## Code

- Files:
  - `packages/core-protocol/src/requests.ts`: in `stats.result`, after `wasm_memory_bytes`, add
    ```ts
    /** The TypeScript core's used JS heap in its worker, where the browser tells it (D12, D4). */
    core_heap_bytes?: number;
    ```
  - `docs/plans/09-core-interface.md:84`: the `stats` row's result becomes `{ wasm_memory_bytes, core_heap_bytes?, tables, columns, relationships, revision }`, and its note `(for the memory panel, D12; core_heap_bytes only from the TypeScript core)`.
  - `apps/web/src/lib/core/ts-core/requests/session-requests.ts`, the `stats` handler: add `core_heap_bytes` from `(globalThis.performance as PerformanceWithMemory).memory?.usedJSHeapSize`, left out when undefined (spread `...(heap === undefined ? {} : { core_heap_bytes: heap })`). Declare `type PerformanceWithMemory = Performance & { memory?: { usedJSHeapSize: number } }` in the handler file itself: the core never imports UI code, so it cannot share the type in `memory-sources.ts`.
  - `apps/web/src/lib/state/core-session.svelte.ts`: add
    ```ts
    /** The core's size and memory for the memory panel (PF-02.2). */
    async readStats(): Promise<RequestResult<"stats">> {
      return this.#client.request("stats", {});
    }
    ```
  - `apps/web/src/lib/state/memory-sources.ts` (new): the browser reads, one function each, and their types.
    ```ts
    // What the memory panel reads from the browser (D12). Every read returns null where the browser
    // does not expose the number, so the panel shows "not available in this browser".
    export type HeapReading = { usedBytes: number; limitBytes: number };
    export type StorageReading = { usedBytes: number; quotaBytes: number };

    export type MemorySources = {
      readJsHeap(): HeapReading | null;           // performance.memory, Chromium only
      readDeviceMemoryGigabytes(): number | null; // navigator.deviceMemory, Chromium only
      estimateStorage(): Promise<StorageReading | null>; // navigator.storage.estimate()
      requestFrame(step: (time: number) => void): number; // requestAnimationFrame
      cancelFrame(handle: number): void;
      setRepeat(run: () => void, milliseconds: number): number; // setInterval
      clearRepeat(handle: number): void;
    };

    export const browserMemorySources: MemorySources = { ... }; // the real reads, each guarded with typeof checks
    ```
    `estimateStorage` returns null when `navigator.storage?.estimate` is missing or the estimate has no `usage` or `quota`, and never throws (catch to null).
  - `apps/web/src/lib/state/memory-monitor.svelte.ts` (new):
    ```ts
    // MemoryMonitor (D12, PF-02): while started, reads the core's stats, the JS heap, device memory,
    // storage and the frame rate every 2 s; started only while the panel is on, so it costs nothing off.
    export type MemorySnapshot = {
      coreMemoryBytes: number | null;     // stats.wasm_memory_bytes when > 0, else stats.core_heap_bytes, else null (D4)
      jsHeap: HeapReading | null;
      deviceMemoryGigabytes: number | null;
      storage: StorageReading | null;
      framesPerSecond: number | null;     // null until a full second was measured
      tables: number; columns: number; relationships: number;
      renderedObjects: number;
    };

    export class MemoryMonitor {
      snapshot = $state.raw<MemorySnapshot>(emptySnapshot);
      isStarted = $state(false);
      constructor(
        readStats: () => Promise<RequestResult<"stats">>,
        countRenderedObjects: () => number,
        sources: MemorySources = browserMemorySources,
      ) {}
      start(): void   // idempotent: reads once now, then every refreshMilliseconds (2000); starts the frame counter
      stop(): void    // clears the repeat and the frame loop; keeps the last snapshot
      async refresh(): Promise<void> // one read of everything into a new snapshot; a failed stats request keeps the last core numbers
    }
    export const refreshMilliseconds = 2000;
    export function provideMemoryMonitor(monitor: MemoryMonitor): MemoryMonitor;
    export function useMemoryMonitor(): MemoryMonitor;
    ```
    Frame rate: a `requestFrame` loop counts frames; every time a second (by the frame timestamps) has passed it sets `framesPerSecond = Math.round(frames * 1000 / elapsed)` into the snapshot and starts a new count. D12 says "while panning and zooming": the meter runs whenever the monitor is started, which includes those gestures; no gesture detection.
  - `apps/web/src/lib/state/memory-monitor.svelte.test.ts` (new): with a fake `MemorySources` (a manual frame queue and a manual repeat list) and a fake `readStats`:
    - `PF-02.2 a refresh reads the core's counts and memory, the JS heap, device memory and storage`
    - `PF-02.2 core memory is the WASM memory when the core reports it, else the core's JS heap` (wasm 5 and heap 7 gives 5; wasm 0 and heap 7 gives 7; neither gives null)
    - `PF-02.2 a number the browser does not expose stays null` (sources returning null; snapshot fields null)
    - `PF-02.2 the frame rate counts the frames of each second` (60 frames 16.7 ms apart gives 60)
    - `PF-02.2 it reads nothing until started and stops its timer and frame loop when stopped` (no stats call, no repeat, no frame before `start`; none left after `stop`)
- Not in this part: wiring into `diagram-editor.svelte` (part 2, which creates the monitor with `() => session.readStats()` and `() => renderCache.objects.size`).
- Pattern to copy: context functions `apps/web/src/lib/state/layout-state.svelte.ts:309`; a class with injected browser calls `apps/web/src/lib/features/canvas-ui/edge-scroll.ts:57` (`options.requestFrame ?? ...`).
- Local checks: `cd apps/web && bunx --bun vitest run src/lib/state/memory-monitor.svelte.test.ts src/lib/core/core-worker.test.ts --reporter=dot`, `cd packages/core-protocol && bunx --bun vitest run --reporter=dot`, `bun run check` at the root.

## Steps

1. `git pull` on `feat/memory-panel`.
2. The protocol field, the doc row and the TypeScript core's `stats` (clean stop point: commit after the core tests pass).
3. `memory-sources.ts`, `MemoryMonitor`, `readStats` and the tests.
4. Local checks; commit (`feat:[#257] memory panel metrics: core memory, heap, storage and frame rate`), push, wait for CI and fix what this part broke.
5. Tick this part in Status, rewrite Handoff (the class's public names, anything part 2 must know), commit and push.

## Done when

- `MemoryMonitor` and `memory-sources.ts` exist as above, with the five PF-02.2 tests passing.
- `stats` carries `core_heap_bytes` from the TypeScript core where the worker has `performance.memory`, and the protocol type and `09-core-interface.md` say so.
- CI passes on the head commit.

## Review before ending

- `git grep -n "performance.memory\|deviceMemory\|storage.estimate" apps/web/src` shows them only in `memory-sources.ts` and the core's `stats` handler.
- Tick this part in README Status and rewrite README Handoff.
