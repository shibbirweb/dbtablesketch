// How `core.wasm` reaches the core workers (PG-10.2 on the WebAssembly core): the page loads it
// once and posts the compiled module, or why it could not load, to every core worker.
import { describe, expect, test } from "vitest";

import {
  coreModuleReceiver,
  isCoreModuleMessage,
  serveCoreModule,
  type CoreModuleMessage,
} from "./core-module-loading";
import { compiledModuleLoader } from "./import-module-loading";

/** The smallest valid module: the magic number and version 1. */
const emptyModuleBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

function fakeCoreWorker() {
  const posted: CoreModuleMessage[] = [];
  return { posted, postMessage: (message: CoreModuleMessage) => posted.push(message) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("core module loading", () => {
  test("PG-10.2 the page compiles core.wasm once and posts the same module to every core worker", async () => {
    const module = new WebAssembly.Module(emptyModuleBytes);
    let compileCount = 0;
    const loader = compiledModuleLoader(() => {
      compileCount += 1;
      return Promise.resolve(module);
    });
    const firstWorker = fakeCoreWorker();
    const secondWorker = fakeCoreWorker();

    serveCoreModule(firstWorker, loader);
    serveCoreModule(secondWorker, loader);
    await settle();

    expect(compileCount).toBe(1);
    expect(firstWorker.posted).toEqual([{ kind: "core-module", module }]);
    expect(secondWorker.posted).toEqual([{ kind: "core-module", module }]);
  });

  test("PG-10.2 a module that cannot load is reported to the worker, and the next worker tries again", async () => {
    const module = new WebAssembly.Module(emptyModuleBytes);
    const outcomes = [Promise.reject(new Error("offline")), Promise.resolve(module)];
    const loader = compiledModuleLoader(() => outcomes.shift() as Promise<WebAssembly.Module>);
    const firstWorker = fakeCoreWorker();
    const secondWorker = fakeCoreWorker();

    serveCoreModule(firstWorker, loader);
    await settle();
    serveCoreModule(secondWorker, loader);
    await settle();

    expect(firstWorker.posted).toEqual([{ kind: "core-module-failed", message: "offline" }]);
    expect(secondWorker.posted).toEqual([{ kind: "core-module", module }]);
  });

  test("PG-10.2 the core worker's receiver resolves with the module or rejects with the reason", async () => {
    const module = new WebAssembly.Module(emptyModuleBytes);
    const received = coreModuleReceiver();
    received.receive({ kind: "core-module", module });
    await expect(received.module).resolves.toBe(module);

    const failed = coreModuleReceiver();
    failed.receive({ kind: "core-module-failed", message: "HTTP 404" });
    await expect(failed.module).rejects.toThrow("HTTP 404");
  });

  test("PG-10.2 only messages about core.wasm count as core module messages", () => {
    expect(isCoreModuleMessage({ kind: "core-module", module: null })).toBe(true);
    expect(isCoreModuleMessage({ kind: "core-module-failed", message: "x" })).toBe(true);
    expect(isCoreModuleMessage({ kind: "module" })).toBe(false);
    expect(isCoreModuleMessage({ v: 1, id: 1, type: "hello", payload: {} })).toBe(false);
    expect(isCoreModuleMessage(null)).toBe(false);
  });
});
