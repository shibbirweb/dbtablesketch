# Part 3: Warning

## Goal

Past 80% of a known limit (the JS heap limit, the storage quota, the 4 GB WASM limit once the Rust core reports WASM memory) the status bar summary turns amber and one toast per session suggests the simpler view or Save to file (PF-02.3), with unit tests.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- Handoff from part 2; `docs/plans/04-decisions.md` D12 (warning).
- The files the Code section names, by line range.

## Known facts

- Checked 2026-12-10: the toast with an action button follows `apps/web/src/lib/features/canvas-ui/undo-message.ts:14` to `:21` (`toast(text, { id, duration, action: { label, onClick } })`, from `@dbtablesketch/ui/components/ui/sonner/index.js`).
- The simpler view is the column display (CV-22): `layout.setColumnDisplay("names")` (`apps/web/src/lib/state/layout-state.svelte.ts:252`). Save to file opens Save as: `layout.openSaveAs()` (`apps/web/src/lib/features/shell/diagram-editor.svelte:282`).
- From part 2 (Handoff): `MemorySummary` (`apps/web/src/lib/features/shell/memory-summary.svelte`) already takes `isWarning?: boolean` and turns its trigger amber (`text-warning`); the editor renders it in the `memorySummary` snippet in `diagram-editor.svelte`, just above `{#if !layout.isPresenting}`, as `<MemorySummary snapshot={memoryMonitor.snapshot} />`; `toast` is already imported there. The monitor runs while `layout.isMemoryPanelShown && session.documentId !== null`.
- `MemorySnapshot` (part 1) has `coreMemoryBytes`, `jsHeap { usedBytes, limitBytes }`, `storage { usedBytes, quotaBytes }`; `coreMemoryOf(stats)` in `memory-monitor.svelte.ts` picks `wasm_memory_bytes` when above 0, else `core_heap_bytes`.

## Code

- Files:
  - `apps/web/src/lib/state/memory-monitor.svelte.ts`: add `isCoreMemoryWasm: boolean` to `MemorySnapshot` (true only when `coreMemoryOf` took `wasm_memory_bytes`; `false` in the empty snapshot and when it kept the last numbers it keeps the last flag). Only WASM memory has a known limit (D12: 4 GB per module).
  - `apps/web/src/lib/state/memory-warning.ts` (new):
    ```ts
    // The memory panel's warning (PF-02.3, D12): past 80% of a known limit. Known limits: the JS heap
    // limit, the storage quota, and 4 GB of WASM memory once the Rust core reports it.
    import type { MemorySnapshot } from "./memory-monitor.svelte.ts";

    export const warningShare = 0.8;
    export const wasmMemoryLimitBytes = 4 * 1024 ** 3;
    export type MemoryLimit = "coreMemory" | "jsHeap" | "storage";

    /** The limits the snapshot has passed 80% of, in this order. */
    export function passedMemoryLimits(snapshot: MemorySnapshot): MemoryLimit[] {
      const passed: MemoryLimit[] = [];
      if (snapshot.isCoreMemoryWasm && snapshot.coreMemoryBytes !== null && snapshot.coreMemoryBytes >= warningShare * wasmMemoryLimitBytes) { passed.push("coreMemory"); }
      if (snapshot.jsHeap && snapshot.jsHeap.limitBytes > 0 && snapshot.jsHeap.usedBytes >= warningShare * snapshot.jsHeap.limitBytes) { passed.push("jsHeap"); }
      if (snapshot.storage && snapshot.storage.quotaBytes > 0 && snapshot.storage.usedBytes >= warningShare * snapshot.storage.quotaBytes) { passed.push("storage"); }
      return passed;
    }

    let hasWarnedThisSession = false;
    /** True the first time in this page's life it is asked (one toast per session, D12). */
    export function takeSessionWarning(): boolean { if (hasWarnedThisSession) { return false; } hasWarnedThisSession = true; return true; }
    /** For tests. */
    export function forgetSessionWarning(): void { hasWarnedThisSession = false; }
    ```
  - `apps/web/src/lib/state/memory-warning.test.ts` (new):
    - `PF-02.3 the JS heap passes its limit at 80%` (79% none, 80% `["jsHeap"]`)
    - `PF-02.3 storage passes its quota at 80%`
    - `PF-02.3 core memory warns only against the WASM limit` (3.3 GB WASM warns; 3.3 GB from the TypeScript core's heap does not)
    - `PF-02.3 a number the browser does not expose never warns` (nulls and a 0 limit)
    - `PF-02.3 the toast is offered once per session` (`takeSessionWarning()` true, then false; `forgetSessionWarning()` in `beforeEach`)
  - `apps/web/src/lib/features/shell/memory-summary.svelte`: replace the `isWarning` prop with `passedLimits: MemoryLimit[] = []`; the trigger is amber (as now) and has `data-warning="true"` when the list is not empty; the popover rows for Core memory, JS heap and Storage get `text-warning` and `data-warning="true"` when their limit is in the list.
  - `apps/web/src/lib/features/shell/diagram-editor.svelte`: `const passedLimits = $derived(layout.isMemoryPanelShown ? passedMemoryLimits(memoryMonitor.snapshot) : [])`; pass it as `passedLimits` to `MemorySummary`; an `$effect`: when `passedLimits.length > 0 && takeSessionWarning()`, call `showMemoryWarning(...)`.
  - `apps/web/src/lib/features/shell/memory-warning-toast.ts` (new), like `undo-message.ts`: `showMemoryWarning(useSimplerView: () => void, saveToFile: () => void)` shows `messages.memory.warning` ("The browser is close to its memory or storage limit. A simpler view or saving to a file helps.") with `id: "memory-warning"`, `duration: 10000` and `action: { label: messages.memory.saveToFile, onClick: saveToFile }`, plus a `cancel` button `{ label: messages.memory.simplerView, onClick: useSimplerView }` (sonner's second button; check the sonner wrapper in `packages/ui` passes it through). The editor passes `() => layout.setColumnDisplay("names")` and `() => layout.openSaveAs()`.
  - `en.ts`: `memory.warning`, `memory.saveToFile` ("Save to file"), `memory.simplerView` ("Names only").
- Pattern to copy: `apps/web/src/lib/features/canvas-ui/undo-message.ts`.
- Local checks: `cd apps/web && bunx --bun vitest run src/lib/state --reporter=dot`, `bun run check`.

## Steps

1. `git pull` on `feat/memory-panel`.
2. Follow the Code section.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#257] ...` or `test:[#257] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
