// How `import.wasm` reaches the import workers (CR-04.5, CR-04.6), on fakes: one fetch at low
// priority however many ask, a failed load tried again, the module posted to every import
// worker, Save-Data read from `navigator.connection`, and parses waiting for the module.
import { describe, expect, test } from "vitest";

import {
  compileIdleModule,
  compiledModuleLoader,
  importModuleReceiver,
  isSaveDataOn,
  serveImportModule,
  type ImportModuleMessage,
  type ImportWorkerOnPage,
} from "./import-module-loading";

/** The smallest valid WebAssembly module: the magic number and version 1. */
const emptyModuleBytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);

/** Lets promises settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A compile the test finishes when it chooses, counting how often it started. */
function heldCompile() {
  const compiles: {
    resolve: (module: WebAssembly.Module) => void;
    reject: (error: Error) => void;
  }[] = [];
  return {
    compile: () =>
      new Promise<WebAssembly.Module>((resolve, reject) => {
        compiles.push({ resolve, reject });
      }),
    compiles,
  };
}

/** An import worker as the page sees it: the messages posted to it, and a way to send one back. */
function fakeImportWorker() {
  const posted: ImportModuleMessage[] = [];
  const listeners = new Set<(event: MessageEvent<unknown>) => void>();
  const importWorker: ImportWorkerOnPage = {
    postMessage: (message: ImportModuleMessage) => posted.push(message),
    addEventListener: (_type: string, listener: (event: MessageEvent<unknown>) => void) =>
      listeners.add(listener),
    removeEventListener: (_type: string, listener: (event: MessageEvent<unknown>) => void) =>
      listeners.delete(listener),
  } as ImportWorkerOnPage;
  return {
    importWorker,
    posted,
    send: (message: unknown) => {
      for (const listener of listeners) {
        listener({ data: message } as MessageEvent<unknown>);
      }
    },
    listenerCount: () => listeners.size,
  };
}

describe("import module loader", () => {
  test("CR-04.6 loads asked for while the module loads share one fetch", async () => {
    const held = heldCompile();
    const loader = compiledModuleLoader(held.compile);
    const first = loader.load();
    const second = loader.load();
    expect(held.compiles).toHaveLength(1);

    const module = await WebAssembly.compile(emptyModuleBytes);
    held.compiles[0]?.resolve(module);
    expect(await first).toBe(module);
    expect(await second).toBe(module);
    expect(await loader.load()).toBe(module);
    expect(held.compiles).toHaveLength(1);
  });

  test("a failed load is tried again on the next call", async () => {
    const held = heldCompile();
    const loader = compiledModuleLoader(held.compile);
    const first = loader.load();
    held.compiles[0]?.reject(new Error("offline"));
    await expect(first).rejects.toThrow("offline");

    const second = loader.load();
    expect(held.compiles).toHaveLength(2);
    const module = await WebAssembly.compile(emptyModuleBytes);
    held.compiles[1]?.resolve(module);
    expect(await second).toBe(module);
  });

  test("listeners hear the module when it loads, and at once when it already has", async () => {
    const module = await WebAssembly.compile(emptyModuleBytes);
    const loader = compiledModuleLoader(() => Promise.resolve(module));
    const heard: WebAssembly.Module[] = [];
    loader.onLoaded((loadedModule) => heard.push(loadedModule));
    await loader.load();
    loader.onLoaded((loadedModule) => heard.push(loadedModule));
    expect(heard).toEqual([module, module]);
  });

  test("CR-04.5 the module is fetched at low priority and compiled as it streams", async () => {
    const fetches: { url: string; init: RequestInit | undefined }[] = [];
    const fakeFetch = ((url: URL, init?: RequestInit) => {
      fetches.push({ url: url.href, init });
      return Promise.resolve(
        new Response(emptyModuleBytes, { headers: { "content-type": "application/wasm" } }),
      );
    }) as typeof fetch;
    const module = await compileIdleModule(
      new URL("https://example.test/import_bg-hash.wasm"),
      fakeFetch,
    );
    expect(module).toBeInstanceOf(WebAssembly.Module);
    expect(fetches).toEqual([
      { url: "https://example.test/import_bg-hash.wasm", init: { priority: "low" } },
    ]);
  });
});

describe("Save-Data", () => {
  test("CR-04.5 Save-Data is on only when navigator.connection says so", () => {
    expect(isSaveDataOn({ connection: { saveData: true } })).toBe(true);
    expect(isSaveDataOn({ connection: { saveData: false } })).toBe(false);
    // Only Chromium has navigator.connection: absent means not Save-Data.
    expect(isSaveDataOn({})).toBe(false);
    expect(isSaveDataOn(undefined)).toBe(false);
  });
});

/** A module nothing in the test asks for. */
const unusedLoader = compiledModuleLoader(() => Promise.reject(new Error("not wanted")));

describe("serving the module to an import worker", () => {
  test("dbml.wasm is loaded only when a worker asks for it, and a new worker gets it without a load", async () => {
    const importModule = await WebAssembly.compile(emptyModuleBytes);
    const dbmlModule = await WebAssembly.compile(emptyModuleBytes);
    let dbmlLoads = 0;
    const loaders = {
      import: compiledModuleLoader(() => Promise.resolve(importModule)),
      dbml: compiledModuleLoader(() => {
        dbmlLoads += 1;
        return Promise.resolve(dbmlModule);
      }),
      export: unusedLoader,
    };
    const worker = fakeImportWorker();
    serveImportModule(worker.importWorker, loaders);
    await loaders.import.load();
    expect(dbmlLoads).toBe(0);

    worker.send({ kind: "module-wanted", moduleName: "dbml" });
    await settle();
    expect(dbmlLoads).toBe(1);
    expect(worker.posted.at(-1)).toEqual({
      kind: "module",
      moduleName: "dbml",
      module: dbmlModule,
    });

    const nextWorker = fakeImportWorker();
    serveImportModule(nextWorker.importWorker, loaders);
    expect(nextWorker.posted).toHaveLength(2);
    expect(dbmlLoads).toBe(1);
  });

  test("export.wasm that fails to load is reported, tried again at the next export and kept for a new worker", async () => {
    const exportModule = await WebAssembly.compile(emptyModuleBytes);
    let exportLoads = 0;
    const loaders = {
      import: unusedLoader,
      dbml: unusedLoader,
      export: compiledModuleLoader(() => {
        exportLoads += 1;
        return exportLoads === 1
          ? Promise.reject(new Error("offline"))
          : Promise.resolve(exportModule);
      }),
    };
    const worker = fakeImportWorker();
    serveImportModule(worker.importWorker, loaders);
    worker.send({ kind: "module-wanted", moduleName: "export" });
    await settle();
    expect(worker.posted).toEqual([
      { kind: "module-failed", moduleName: "export", message: "offline" },
    ]);

    worker.send({ kind: "module-wanted", moduleName: "export" });
    await settle();
    expect(worker.posted.at(-1)).toEqual({
      kind: "module",
      moduleName: "export",
      module: exportModule,
    });

    const nextWorker = fakeImportWorker();
    serveImportModule(nextWorker.importWorker, loaders);
    expect(nextWorker.posted).toHaveLength(1);
    expect(exportLoads).toBe(2);
  });

  test("CR-04.5 the module loaded at idle is posted to every import worker, old or new", async () => {
    const module = await WebAssembly.compile(emptyModuleBytes);
    const loader = compiledModuleLoader(() => Promise.resolve(module));
    const earlier = fakeImportWorker();
    serveImportModule(earlier.importWorker, {
      import: loader,
      dbml: unusedLoader,
      export: unusedLoader,
    });
    expect(earlier.posted).toEqual([]);

    await loader.load();
    expect(earlier.posted).toEqual([{ kind: "module", moduleName: "import", module }]);
    const later = fakeImportWorker();
    serveImportModule(later.importWorker, {
      import: loader,
      dbml: unusedLoader,
      export: unusedLoader,
    });
    expect(later.posted).toEqual([{ kind: "module", moduleName: "import", module }]);
  });

  test("CR-04.6 a worker that wants the module before it loads starts the one load and gets it", async () => {
    const held = heldCompile();
    const loader = compiledModuleLoader(held.compile);
    const first = fakeImportWorker();
    const second = fakeImportWorker();
    serveImportModule(first.importWorker, {
      import: loader,
      dbml: unusedLoader,
      export: unusedLoader,
    });
    serveImportModule(second.importWorker, {
      import: loader,
      dbml: unusedLoader,
      export: unusedLoader,
    });
    first.send({ kind: "module-wanted", moduleName: "import" });
    second.send({ kind: "module-wanted", moduleName: "import" });
    expect(held.compiles).toHaveLength(1);

    const module = await WebAssembly.compile(emptyModuleBytes);
    held.compiles[0]?.resolve(module);
    await settle();
    expect(first.posted).toEqual([{ kind: "module", moduleName: "import", module }]);
    expect(second.posted).toEqual([{ kind: "module", moduleName: "import", module }]);
  });

  test("a load that fails is reported to the worker that wanted it", async () => {
    const loader = compiledModuleLoader(() => Promise.reject(new Error("offline")));
    const worker = fakeImportWorker();
    serveImportModule(worker.importWorker, {
      import: loader,
      dbml: unusedLoader,
      export: unusedLoader,
    });
    worker.send({ kind: "module-wanted", moduleName: "import" });
    await settle();
    expect(worker.posted).toEqual([
      { kind: "module-failed", moduleName: "import", message: "offline" },
    ]);
  });

  test("a worker no longer served hears nothing more", async () => {
    const module = await WebAssembly.compile(emptyModuleBytes);
    const loader = compiledModuleLoader(() => Promise.resolve(module));
    const worker = fakeImportWorker();
    const stopServing = serveImportModule(worker.importWorker, {
      import: loader,
      dbml: unusedLoader,
      export: unusedLoader,
    });
    stopServing();
    await loader.load();
    expect(worker.posted).toEqual([]);
    expect(worker.listenerCount()).toBe(0);
  });
});

describe("import module receiver", () => {
  test("CR-04.6 parses that wait together ask the page once and all get the module", async () => {
    let asks = 0;
    const receiver = importModuleReceiver(() => {
      asks += 1;
    });
    const first = receiver.wait();
    const second = receiver.wait();
    expect(asks).toBe(1);

    const module = await WebAssembly.compile(emptyModuleBytes);
    receiver.receive(module);
    expect(await first).toBe(module);
    expect(await second).toBe(module);
    expect(await receiver.wait()).toBe(module);
    expect(asks).toBe(1);
  });

  test("a module sent before any parse needs no ask", async () => {
    let asks = 0;
    const receiver = importModuleReceiver(() => {
      asks += 1;
    });
    const module = await WebAssembly.compile(emptyModuleBytes);
    receiver.receive(module);
    expect(await receiver.wait()).toBe(module);
    expect(asks).toBe(0);
  });

  test("a failed load fails the waiting parses, and the next wait asks again", async () => {
    let asks = 0;
    const receiver = importModuleReceiver(() => {
      asks += 1;
    });
    const waiting = receiver.wait();
    receiver.receiveFailure("offline");
    await expect(waiting).rejects.toThrow("offline");
    void receiver.wait();
    expect(asks).toBe(2);
  });
});
