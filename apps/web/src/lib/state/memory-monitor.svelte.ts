// MemoryMonitor (D12, PF-02): while started, reads the core's stats, the JS heap, device memory,
// storage and the frame rate every 2 s; started only while the panel is on, so it costs nothing off.
import type { RequestResult } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import {
  browserMemorySources,
  type HeapReading,
  type MemorySources,
  type StorageReading,
} from "./memory-sources.ts";

export type MemorySnapshot = {
  /** `stats.wasm_memory_bytes` when above 0 (the Rust core), else `stats.core_heap_bytes`, else null (D4). */
  coreMemoryBytes: number | null;
  /** True when `coreMemoryBytes` is the Rust core's WASM memory, the only core memory with a known limit (D12). */
  isCoreMemoryWasm: boolean;
  jsHeap: HeapReading | null;
  deviceMemoryGigabytes: number | null;
  storage: StorageReading | null;
  /** Null until a full second was measured. */
  framesPerSecond: number | null;
  tables: number;
  columns: number;
  relationships: number;
  renderedObjects: number;
};

/** How often a started monitor reads everything again. */
export const refreshMilliseconds = 2000;

const oneSecond = 1000;
const contextKey = Symbol("memory-monitor");

const emptySnapshot: MemorySnapshot = {
  coreMemoryBytes: null,
  isCoreMemoryWasm: false,
  jsHeap: null,
  deviceMemoryGigabytes: null,
  storage: null,
  framesPerSecond: null,
  tables: 0,
  columns: 0,
  relationships: 0,
  renderedObjects: 0,
};

/** The core's memory: the Rust core's WASM memory, else the TypeScript core's heap (D4). */
function coreMemoryOf(stats: RequestResult<"stats">): number | null {
  if (stats.wasm_memory_bytes > 0) {
    return stats.wasm_memory_bytes;
  }
  return stats.core_heap_bytes ?? null;
}

export class MemoryMonitor {
  snapshot = $state.raw<MemorySnapshot>(emptySnapshot);
  isStarted = $state(false);

  readonly #readStats: () => Promise<RequestResult<"stats">>;
  readonly #countRenderedObjects: () => number;
  readonly #sources: MemorySources;
  #repeatHandle: number | null = null;
  #frameHandle: number | null = null;
  #frameCount = 0;
  #secondStartTime: number | null = null;

  constructor(
    readStats: () => Promise<RequestResult<"stats">>,
    countRenderedObjects: () => number,
    sources: MemorySources = browserMemorySources,
  ) {
    this.#readStats = readStats;
    this.#countRenderedObjects = countRenderedObjects;
    this.#sources = sources;
  }

  /** Reads once now, then every `refreshMilliseconds`, and starts the frame counter. */
  start(): void {
    if (this.isStarted) {
      return;
    }
    this.isStarted = true;
    // A rate from an earlier start would describe another moment.
    this.snapshot = { ...this.snapshot, framesPerSecond: null };
    this.#frameCount = 0;
    this.#secondStartTime = null;
    void this.refresh();
    this.#repeatHandle = this.#sources.setRepeat(() => void this.refresh(), refreshMilliseconds);
    this.#frameHandle = this.#sources.requestFrame(this.#countFrame);
  }

  /** Clears the repeat and the frame loop; the last snapshot stays. */
  stop(): void {
    if (this.#repeatHandle !== null) {
      this.#sources.clearRepeat(this.#repeatHandle);
      this.#repeatHandle = null;
    }
    if (this.#frameHandle !== null) {
      this.#sources.cancelFrame(this.#frameHandle);
      this.#frameHandle = null;
    }
    this.isStarted = false;
  }

  /** One read of everything into a new snapshot; a failed stats request keeps the last core numbers. */
  async refresh(): Promise<void> {
    const statsReading = this.#readStats().then(
      (stats) => stats,
      () => null,
    );
    const [stats, storage] = await Promise.all([statsReading, this.#sources.estimateStorage()]);
    // Built from the snapshot as it is now, so a frame rate measured meanwhile is kept.
    const last = this.snapshot;
    this.snapshot = {
      coreMemoryBytes: stats ? coreMemoryOf(stats) : last.coreMemoryBytes,
      isCoreMemoryWasm: stats ? stats.wasm_memory_bytes > 0 : last.isCoreMemoryWasm,
      jsHeap: this.#sources.readJsHeap(),
      deviceMemoryGigabytes: this.#sources.readDeviceMemoryGigabytes(),
      storage,
      framesPerSecond: last.framesPerSecond,
      tables: stats ? stats.tables : last.tables,
      columns: stats ? stats.columns : last.columns,
      relationships: stats ? stats.relationships : last.relationships,
      renderedObjects: this.#countRenderedObjects(),
    };
  }

  /** Counts frames; each time a second has passed by the frame timestamps, sets the rate. */
  readonly #countFrame = (time: number): void => {
    this.#frameHandle = null;
    if (!this.isStarted) {
      return;
    }
    if (this.#secondStartTime === null) {
      this.#secondStartTime = time;
      this.#frameCount = 0;
    } else {
      this.#frameCount += 1;
      const elapsed = time - this.#secondStartTime;
      if (elapsed >= oneSecond) {
        const framesPerSecond = Math.round((this.#frameCount * oneSecond) / elapsed);
        this.snapshot = { ...this.snapshot, framesPerSecond };
        this.#secondStartTime = time;
        this.#frameCount = 0;
      }
    }
    this.#frameHandle = this.#sources.requestFrame(this.#countFrame);
  };
}

export function provideMemoryMonitor(monitor: MemoryMonitor): MemoryMonitor {
  return setContext(contextKey, monitor);
}

export function useMemoryMonitor(): MemoryMonitor {
  return getContext<MemoryMonitor>(contextKey);
}
