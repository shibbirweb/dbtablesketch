// MemoryMonitor (D12, PF-02.2): what one refresh reads, which number stands for the core's memory,
// how the frame rate is counted, and that nothing runs before start or after stop.
import type { RequestResult } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { MemoryMonitor, refreshMilliseconds } from "./memory-monitor.svelte.ts";
import type { HeapReading, MemorySources, StorageReading } from "./memory-sources.ts";

type FakeReadings = {
  jsHeap: HeapReading | null;
  deviceMemoryGigabytes: number | null;
  storage: StorageReading | null;
};

/** Browser sources whose frames and repeats run only when the test says so. */
function fakeSources(readings: FakeReadings) {
  const frames = new Map<number, (time: number) => void>();
  const repeats = new Map<number, { run: () => void; milliseconds: number }>();
  let nextHandle = 1;
  const sources: MemorySources = {
    readJsHeap: () => readings.jsHeap,
    readDeviceMemoryGigabytes: () => readings.deviceMemoryGigabytes,
    estimateStorage: async () => readings.storage,
    requestFrame: (step) => {
      const handle = nextHandle++;
      frames.set(handle, step);
      return handle;
    },
    cancelFrame: (handle) => {
      frames.delete(handle);
    },
    setRepeat: (run, milliseconds) => {
      const handle = nextHandle++;
      repeats.set(handle, { run, milliseconds });
      return handle;
    },
    clearRepeat: (handle) => {
      repeats.delete(handle);
    },
  };
  /** Runs the frames waiting now at `time`, as the browser does once per frame. */
  function runFrame(time: number): void {
    const waiting = [...frames.values()];
    frames.clear();
    for (const step of waiting) {
      step(time);
    }
  }
  return { sources, frames, repeats, runFrame };
}

function statsOf(
  memory: { wasm: number; heap?: number },
  counts = { tables: 3, columns: 12, relationships: 2 },
): RequestResult<"stats"> {
  return {
    wasm_memory_bytes: memory.wasm,
    ...(memory.heap === undefined ? {} : { core_heap_bytes: memory.heap }),
    ...counts,
    revision: 4,
  };
}

const chromiumReadings: FakeReadings = {
  jsHeap: { usedBytes: 40_000_000, limitBytes: 4_000_000_000 },
  deviceMemoryGigabytes: 8,
  storage: { usedBytes: 1_500_000, quotaBytes: 2_000_000_000 },
};

describe("MemoryMonitor", () => {
  test("PF-02.2 a refresh reads the core's counts and memory, the JS heap, device memory and storage", async () => {
    const { sources } = fakeSources(chromiumReadings);
    const monitor = new MemoryMonitor(
      async () => statsOf({ wasm: 0, heap: 25_000_000 }),
      () => 17,
      sources,
    );
    await monitor.refresh();
    expect(monitor.snapshot).toEqual({
      coreMemoryBytes: 25_000_000,
      isCoreMemoryWasm: false,
      jsHeap: { usedBytes: 40_000_000, limitBytes: 4_000_000_000 },
      deviceMemoryGigabytes: 8,
      storage: { usedBytes: 1_500_000, quotaBytes: 2_000_000_000 },
      framesPerSecond: null,
      tables: 3,
      columns: 12,
      relationships: 2,
      renderedObjects: 17,
    });
  });

  test("PF-02.2 core memory is the WASM memory when the core reports it, else the core's JS heap", async () => {
    const cases: { wasm: number; heap?: number; expected: number | null }[] = [
      { wasm: 5, heap: 7, expected: 5 },
      { wasm: 0, heap: 7, expected: 7 },
      { wasm: 0, expected: null },
    ];
    for (const { wasm, heap, expected } of cases) {
      const { sources } = fakeSources(chromiumReadings);
      const monitor = new MemoryMonitor(
        async () => statsOf({ wasm, heap }),
        () => 0,
        sources,
      );
      await monitor.refresh();
      expect(monitor.snapshot.coreMemoryBytes).toBe(expected);
    }
  });

  test("PF-02.2 a number the browser does not expose stays null", async () => {
    const { sources } = fakeSources({ jsHeap: null, deviceMemoryGigabytes: null, storage: null });
    const monitor = new MemoryMonitor(
      async () => statsOf({ wasm: 0 }),
      () => 0,
      sources,
    );
    await monitor.refresh();
    expect(monitor.snapshot.jsHeap).toBeNull();
    expect(monitor.snapshot.deviceMemoryGigabytes).toBeNull();
    expect(monitor.snapshot.storage).toBeNull();
    expect(monitor.snapshot.coreMemoryBytes).toBeNull();
  });

  test("PF-02.2 a failed stats request keeps the last core numbers", async () => {
    const { sources } = fakeSources(chromiumReadings);
    let isFailing = false;
    const monitor = new MemoryMonitor(
      async () => {
        if (isFailing) {
          throw new Error("no document open");
        }
        return statsOf({ wasm: 0, heap: 9 });
      },
      () => 0,
      sources,
    );
    await monitor.refresh();
    isFailing = true;
    await monitor.refresh();
    expect(monitor.snapshot.coreMemoryBytes).toBe(9);
    expect(monitor.snapshot.tables).toBe(3);
  });

  test("PF-02.2 the frame rate counts the frames of each second", () => {
    const { sources, runFrame } = fakeSources(chromiumReadings);
    const monitor = new MemoryMonitor(
      async () => statsOf({ wasm: 0 }),
      () => 0,
      sources,
    );
    monitor.start();
    // The first frame starts the second; 60 more frames 16.7 ms apart end it.
    for (let frame = 0; frame <= 60; frame += 1) {
      runFrame(1000 + frame * 16.7);
      if (frame < 60) {
        expect(monitor.snapshot.framesPerSecond).toBeNull();
      }
    }
    expect(monitor.snapshot.framesPerSecond).toBe(60);
    monitor.stop();
  });

  test("PF-02.2 it reads nothing until started and stops its timer and frame loop when stopped", async () => {
    const { sources, frames, repeats } = fakeSources(chromiumReadings);
    let statsCalls = 0;
    const monitor = new MemoryMonitor(
      async () => {
        statsCalls += 1;
        return statsOf({ wasm: 0 });
      },
      () => 0,
      sources,
    );
    expect(statsCalls).toBe(0);
    expect(repeats.size).toBe(0);
    expect(frames.size).toBe(0);

    monitor.start();
    monitor.start();
    expect(monitor.isStarted).toBe(true);
    expect(statsCalls).toBe(1);
    expect([...repeats.values()].map((repeat) => repeat.milliseconds)).toEqual([
      refreshMilliseconds,
    ]);
    expect(frames.size).toBe(1);
    [...repeats.values()][0]!.run();
    expect(statsCalls).toBe(2);

    monitor.stop();
    expect(monitor.isStarted).toBe(false);
    expect(repeats.size).toBe(0);
    expect(frames.size).toBe(0);
  });
});
