import { beforeEach, describe, expect, test } from "vitest";

import type { MemorySnapshot } from "./memory-monitor.svelte.ts";
import {
  forgetSessionWarning,
  passedMemoryLimits,
  takeSessionWarning,
  wasmMemoryLimitBytes,
} from "./memory-warning.ts";

const gigabyte = 1024 ** 3;

function snapshotWith(changes: Partial<MemorySnapshot>): MemorySnapshot {
  return {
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
    ...changes,
  };
}

describe("memory warning", () => {
  beforeEach(() => {
    forgetSessionWarning();
  });

  test("PF-02.3 the JS heap passes its limit at 80%", () => {
    const below = snapshotWith({ jsHeap: { usedBytes: 79, limitBytes: 100 } });
    const at = snapshotWith({ jsHeap: { usedBytes: 80, limitBytes: 100 } });
    expect(passedMemoryLimits(below)).toEqual([]);
    expect(passedMemoryLimits(at)).toEqual(["jsHeap"]);
  });

  test("PF-02.3 storage passes its quota at 80%", () => {
    const below = snapshotWith({ storage: { usedBytes: 79, quotaBytes: 100 } });
    const at = snapshotWith({ storage: { usedBytes: 80, quotaBytes: 100 } });
    expect(passedMemoryLimits(below)).toEqual([]);
    expect(passedMemoryLimits(at)).toEqual(["storage"]);
  });

  test("PF-02.3 core memory warns only against the WASM limit", () => {
    const wasm = snapshotWith({ coreMemoryBytes: 3.3 * gigabyte, isCoreMemoryWasm: true });
    const heap = snapshotWith({ coreMemoryBytes: 3.3 * gigabyte, isCoreMemoryWasm: false });
    expect(3.3 * gigabyte).toBeGreaterThan(0.8 * wasmMemoryLimitBytes);
    expect(passedMemoryLimits(wasm)).toEqual(["coreMemory"]);
    expect(passedMemoryLimits(heap)).toEqual([]);
  });

  test("PF-02.3 a number the browser does not expose never warns", () => {
    expect(passedMemoryLimits(snapshotWith({}))).toEqual([]);
    const zeroLimits = snapshotWith({
      jsHeap: { usedBytes: 50, limitBytes: 0 },
      storage: { usedBytes: 50, quotaBytes: 0 },
    });
    expect(passedMemoryLimits(zeroLimits)).toEqual([]);
  });

  test("PF-02.3 the toast is offered once per session", () => {
    expect(takeSessionWarning()).toBe(true);
    expect(takeSessionWarning()).toBe(false);
  });
});
