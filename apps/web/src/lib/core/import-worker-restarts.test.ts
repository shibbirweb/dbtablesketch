// The page keeps an import worker running (CR-04.7, CR-04.8): on fake workers and timers, a crash
// or a parse past the time limit replaces the worker, the kept module is posted to the new one
// with no new load, and the core worker gets the new port with the reason.
import { describe, expect, test } from "vitest";

import type { ImportWorkerConnection, ImportWorkerReport } from "./import-module-host";
import { compiledModuleLoader, type ImportModuleMessage } from "./import-module-loading";
import {
  IMPORT_TIME_LIMIT_MILLISECONDS,
  importTimeLimitMilliseconds,
  keepImportWorker,
  type ImportWorkerHandle,
  type WatchdogTimers,
} from "./import-worker-restarts";

/** A worker the test drives: what the page posts to it, and reports it sends the page. */
class FakeImportWorker implements ImportWorkerHandle {
  readonly posted: unknown[] = [];
  readonly listeners = new Set<(event: MessageEvent<unknown>) => void>();
  isTerminated = false;

  postMessage(message: unknown): void {
    this.posted.push(message);
  }

  addEventListener(_type: string, listener: unknown): void {
    this.listeners.add(listener as (event: MessageEvent<unknown>) => void);
  }

  removeEventListener(_type: string, listener: unknown): void {
    this.listeners.delete(listener as (event: MessageEvent<unknown>) => void);
  }

  terminate(): void {
    this.isTerminated = true;
  }

  report(report: ImportWorkerReport): void {
    for (const listener of [...this.listeners]) {
      listener(new MessageEvent("message", { data: report }));
    }
  }

  postedKinds(): string[] {
    return this.posted.map((message) => (message as ImportModuleMessage).kind);
  }
}

/** Timers the test fires by hand. */
function manualTimers() {
  let nextTimer = 1;
  const waiting = new Map<number, { run: () => void; milliseconds: number }>();
  const timers: WatchdogTimers = {
    setTimeout(run, milliseconds) {
      const timer = nextTimer;
      nextTimer += 1;
      waiting.set(timer, { run, milliseconds });
      return timer;
    },
    clearTimeout(timer) {
      waiting.delete(timer as number);
    },
  };
  return {
    timers,
    waitingLimits: () => [...waiting.values()].map((entry) => entry.milliseconds),
    fireAll: () => {
      for (const [timer, entry] of [...waiting]) {
        waiting.delete(timer);
        entry.run();
      }
    },
  };
}

/** A kept module: a load that has already happened once. */
async function loadedModule() {
  let compiles = 0;
  const module = {} as WebAssembly.Module;
  const loader = compiledModuleLoader(() => {
    compiles += 1;
    return Promise.resolve(module);
  });
  await loader.load();
  return { loader, module, compiles: () => compiles };
}

/** The DBML module, which these tests never ask for. */
const unusedModule = compiledModuleLoader(() => Promise.reject(new Error("not wanted")));

function keptWorkers(options: { timeLimit?: number } = {}) {
  const workers: FakeImportWorker[] = [];
  const connections: ImportWorkerConnection[] = [];
  const clock = manualTimers();
  return {
    workers,
    connections,
    clock,
    start(loader: ReturnType<typeof compiledModuleLoader>) {
      return keepImportWorker({
        startImportWorker: () => {
          const worker = new FakeImportWorker();
          workers.push(worker);
          return worker;
        },
        importModules: { import: loader, dbml: unusedModule, export: unusedModule },
        connectCoreWorker: (connection) => connections.push(connection),
        timeLimitMilliseconds: () => options.timeLimit ?? IMPORT_TIME_LIMIT_MILLISECONDS,
        timers: clock.timers,
      });
    },
  };
}

function closePorts(connections: ImportWorkerConnection[]) {
  for (const connection of connections) {
    connection.importWorkerPort.close();
  }
}

describe("keeping the import worker", () => {
  test("starts one import worker, connects it to the core worker and serves it the module", async () => {
    const { loader, module } = await loadedModule();
    const kept = keptWorkers();
    kept.start(loader);
    expect(kept.workers).toHaveLength(1);
    expect(kept.workers[0]?.postedKinds()).toEqual(["module", "connect"]);
    expect((kept.workers[0]?.posted[0] as { module: unknown }).module).toBe(module);
    expect(kept.connections).toHaveLength(1);
    expect(kept.connections[0]?.previousWorkerStop).toBeUndefined();
    closePorts(kept.connections);
  });

  test("CR-04.7 a crash replaces the worker with a fresh one from the kept module and tells the core worker", async () => {
    const { loader, module, compiles } = await loadedModule();
    const kept = keptWorkers();
    kept.start(loader);
    kept.workers[0]?.report({
      kind: "crashed",
      workId: 2,
      statementIndex: 1,
      reason: "it is nested too deeply to read here",
    });
    expect(kept.workers[0]?.isTerminated).toBe(true);
    expect(kept.workers).toHaveLength(2);
    expect(kept.workers[1]?.postedKinds()).toEqual(["module", "connect"]);
    expect((kept.workers[1]?.posted[0] as { module: unknown }).module).toBe(module);
    expect(compiles()).toBe(1);
    expect(kept.connections[1]?.previousWorkerStop).toEqual({
      kind: "crashed",
      workId: 2,
      statementIndex: 1,
      reason: "it is nested too deeply to read here",
    });
    // The old worker is no longer heard.
    kept.workers[0]?.report({ kind: "crashed", workId: 3, statementIndex: null, reason: "late" });
    expect(kept.workers).toHaveLength(2);
    closePorts(kept.connections);
  });

  test("CR-04.8 a parse with no slice for the time limit replaces the worker and tells the core worker", async () => {
    const { loader } = await loadedModule();
    const kept = keptWorkers({ timeLimit: 250 });
    kept.start(loader);
    expect(kept.clock.waitingLimits()).toEqual([]);
    kept.workers[0]?.report({ kind: "slice-starts", workKind: "parse" });
    kept.workers[0]?.report({ kind: "slice-starts", workKind: "parse" });
    // Each slice starts the limit again: one timer waits.
    expect(kept.clock.waitingLimits()).toEqual([250]);
    kept.clock.fireAll();
    expect(kept.workers[0]?.isTerminated).toBe(true);
    expect(kept.workers).toHaveLength(2);
    expect(kept.connections[1]?.previousWorkerStop).toEqual({
      kind: "timed-out",
      workKind: "parse",
    });
    expect(kept.clock.waitingLimits()).toEqual([]);
    closePorts(kept.connections);
  });

  test("an export past the time limit replaces the worker and says it was an export", async () => {
    const { loader } = await loadedModule();
    const kept = keptWorkers({ timeLimit: 250 });
    kept.start(loader);
    kept.workers[0]?.report({ kind: "slice-starts", workKind: "export" });
    kept.clock.fireAll();
    expect(kept.connections[1]?.previousWorkerStop).toEqual({
      kind: "timed-out",
      workKind: "export",
    });
    closePorts(kept.connections);
  });

  test("CR-04.8 an idle worker is never stopped", async () => {
    const { loader } = await loadedModule();
    const kept = keptWorkers();
    kept.start(loader);
    kept.workers[0]?.report({ kind: "slice-starts", workKind: "parse" });
    kept.workers[0]?.report({ kind: "idle" });
    expect(kept.clock.waitingLimits()).toEqual([]);
    expect(kept.workers).toHaveLength(1);
    closePorts(kept.connections);
  });

  test("stopping terminates the worker and nothing restarts it", async () => {
    const { loader } = await loadedModule();
    const kept = keptWorkers();
    const keeper = kept.start(loader);
    kept.workers[0]?.report({ kind: "slice-starts", workKind: "parse" });
    keeper.stop();
    expect(kept.workers[0]?.isTerminated).toBe(true);
    expect(kept.clock.waitingLimits()).toEqual([]);
    kept.workers[0]?.report({ kind: "crashed", workId: 1, statementIndex: 0, reason: "late" });
    expect(kept.workers).toHaveLength(1);
    closePorts(kept.connections);
  });
});

describe("the import time limit", () => {
  test("CR-04.8 is 10 seconds unless a test sets a shorter one on the page's global object", () => {
    expect(IMPORT_TIME_LIMIT_MILLISECONDS).toBe(10_000);
    expect(importTimeLimitMilliseconds({})).toBe(10_000);
    expect(importTimeLimitMilliseconds({ importTimeLimitForTests: 5 })).toBe(5);
    expect(importTimeLimitMilliseconds({ importTimeLimitForTests: "5" })).toBe(10_000);
    expect(importTimeLimitMilliseconds({ importTimeLimitForTests: 0 })).toBe(10_000);
  });
});
