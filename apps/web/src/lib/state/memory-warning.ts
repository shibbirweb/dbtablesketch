// The memory panel's warning (PF-02.3, D12): past 80% of a known limit. Known limits: the JS heap
// limit, the storage quota, and 4 GB of WASM memory once the Rust core reports it.
import type { MemorySnapshot } from "./memory-monitor.svelte.ts";

export const warningShare = 0.8;
export const wasmMemoryLimitBytes = 4 * 1024 ** 3;
export type MemoryLimit = "coreMemory" | "jsHeap" | "storage";

/** The limits the snapshot has passed 80% of, in this order. */
export function passedMemoryLimits(snapshot: MemorySnapshot): MemoryLimit[] {
  const passed: MemoryLimit[] = [];
  if (
    snapshot.isCoreMemoryWasm &&
    snapshot.coreMemoryBytes !== null &&
    snapshot.coreMemoryBytes >= warningShare * wasmMemoryLimitBytes
  ) {
    passed.push("coreMemory");
  }
  if (
    snapshot.jsHeap &&
    snapshot.jsHeap.limitBytes > 0 &&
    snapshot.jsHeap.usedBytes >= warningShare * snapshot.jsHeap.limitBytes
  ) {
    passed.push("jsHeap");
  }
  if (
    snapshot.storage &&
    snapshot.storage.quotaBytes > 0 &&
    snapshot.storage.usedBytes >= warningShare * snapshot.storage.quotaBytes
  ) {
    passed.push("storage");
  }
  return passed;
}

let hasWarnedThisSession = false;

/** True the first time in this page's life it is asked (one toast per session, D12). */
export function takeSessionWarning(): boolean {
  if (hasWarnedThisSession) {
    return false;
  }
  hasWarnedThisSession = true;
  return true;
}

/** For tests. */
export function forgetSessionWarning(): void {
  hasWarnedThisSession = false;
}
