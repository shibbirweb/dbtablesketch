// Starts the core, the Rust core from WebAssembly (CR-04), in its own Web Worker
// (wasm-core-worker.ts) and returns a CoreClient talking to it. The core worker comes with an
// import worker of its own (import-worker.ts, D16 of the rust-core-wasm plan), which runs
// `import.wasm`, `dbml.wasm` and `export.wasm`: the page starts both and connects them with a MessagePort.
//
// The page loads the modules and posts each, compiled, to its workers, so no worker fetches a
// `.wasm` file (D22): `core.wasm` once per page when the app prefetches its code or the first
// core worker starts (core-module-loading.ts), `import.wasm` at low priority when the app is
// idle (`prefetchImportModule`, CR-04.5) or when an import asks for it first, `export.wasm` after it
// (`prefetchExportModule`) or when the export dialog opens first (`prepareExportModule`), `dbml.wasm` only when a DBML text
// is read. Both workers start
// from the scripts kept in memory once the app has fetched them (PG-10.2,
// `core-worker-script.ts`), so a session started with the network gone still starts. Until then
// the `new URL` forms start them, which Vite bundles with their dependencies (and Vitest runs
// from source). When a module crashes or a parse or export runs past the time limit, the page
// replaces the import worker (import-worker-restarts.ts, CR-04.7, CR-04.8).
import { CoreClient } from "./core-client";
import { serveCoreModule } from "./core-module-loading";
import { keptWorkerScriptUrl } from "./core-worker-script";
import {
  compileIdleModule,
  compileModule,
  compiledModuleLoader,
  isSaveDataOn,
} from "./import-module-loading";
import { keepImportWorker } from "./import-worker-restarts";
import { workerTransport, type WorkerTransport } from "./worker-transport";

import { messages } from "#lib/i18n/en.ts";

/** `core.wasm`, loaded once per page for every core worker. */
const coreModule = compiledModuleLoader(() =>
  compileModule(new URL("./wasm-modules/core/core_bg.wasm", import.meta.url)),
);

/** `import.wasm`, loaded once per page for every import worker. */
const importModule = compiledModuleLoader(() =>
  compileIdleModule(new URL("./wasm-modules/import/import_bg.wasm", import.meta.url)),
);

/** `dbml.wasm`, loaded once per page, when an import worker first has a DBML text to read. */
const dbmlModule = compiledModuleLoader(() =>
  compileModule(new URL("./wasm-modules/dbml/dbml_bg.wasm", import.meta.url)),
);

/** `export.wasm`, loaded once per page for every import worker. */
const exportModule = compiledModuleLoader(() =>
  compileIdleModule(new URL("./wasm-modules/export/export_bg.wasm", import.meta.url)),
);

/**
 * Fetches and compiles `core.wasm` ahead of the first core session, called once the app is idle
 * (app-prefetch.ts), so a diagram opened after the network is gone still starts (PG-10.2).
 */
export async function prefetchCoreModule(): Promise<void> {
  await coreModule.load().catch(() => {
    // The next core worker tries again and reports the failure.
  });
}

/**
 * Fetches and compiles `import.wasm` ahead of the first import (CR-04.5), called once the app is
 * idle (app-prefetch.ts). Nothing happens when the browser asks to save data: then the module
 * loads only when an import starts.
 */
export async function prefetchImportModule(): Promise<void> {
  if (isSaveDataOn()) {
    return;
  }
  await importModule.load().catch(() => {
    // An import tries again and reports the failure.
  });
}

/**
 * Fetches and compiles `export.wasm` ahead of the first export it writes, called once
 * `import.wasm` has been fetched (app-prefetch.ts), so SQL and the others work with the network gone
 * (PG-10.2). As with `import.wasm`, nothing happens when the browser asks to save data.
 */
export async function prefetchExportModule(): Promise<void> {
  if (isSaveDataOn()) {
    return;
  }
  await prepareExportModule();
}

/**
 * Fetches and compiles `export.wasm` when it has not been yet, called when the export dialog opens:
 * an export is about to be asked for, so the browser's wish to save data does not hold it back.
 */
export async function prepareExportModule(): Promise<void> {
  await exportModule.load().catch(() => {
    // An export tries again and reports the failure.
  });
}

/**
 * `onFailure` is told once when the worker crashes (CR-02.4), after every request still waiting
 * has failed with `internal`.
 */
export function startCoreWorker(onFailure?: (problem: string) => void): CoreClient {
  const transport = startWasmCoreWorkers();
  const client = new CoreClient(transport);
  reportFailureOnce(transport, client, onFailure);
  return client;
}

/**
 * Starts the WebAssembly core worker and its import worker, connected by a MessagePort, with each
 * module served to its worker; the import worker is replaced when it crashes or runs too long.
 * Closing the transport stops both.
 */
export function startWasmCoreWorkers(): WorkerTransport {
  const coreWorker = startCoreWorkerScript();
  serveCoreModule(coreWorker, coreModule);
  const importWorkerKeeper = keepImportWorker({
    startImportWorker: startImportWorkerScript,
    importModules: { import: importModule, dbml: dbmlModule, export: exportModule },
    connectCoreWorker: (connection, transfer) => coreWorker.postMessage(connection, transfer),
  });
  const transport = workerTransport(coreWorker);
  return {
    ...transport,
    close() {
      transport.close();
      importWorkerKeeper.stop();
    },
  };
}

// Vite reads the `new URL` forms' options as written, so they stay inline in each.
function startCoreWorkerScript(): Worker {
  const keptScriptUrl = keptWorkerScriptUrl("core");
  return keptScriptUrl
    ? new Worker(keptScriptUrl, { type: "module", name: "dbtablesketch-core" })
    : new Worker(new URL("./wasm-core-worker.ts", import.meta.url), {
        type: "module",
        name: "dbtablesketch-core",
      });
}

function startImportWorkerScript(): Worker {
  const keptScriptUrl = keptWorkerScriptUrl("import");
  return keptScriptUrl
    ? new Worker(keptScriptUrl, { type: "module", name: "dbtablesketch-import" })
    : new Worker(new URL("./import-worker.ts", import.meta.url), {
        type: "module",
        name: "dbtablesketch-import",
      });
}

/**
 * Fails the client's waiting requests and tells `onFailure` the first time the transport fails;
 * a dying worker can fire `error` more than once.
 */
export function reportFailureOnce(
  transport: Pick<WorkerTransport, "onFailure">,
  client: Pick<CoreClient, "failPending">,
  onFailure?: (problem: string) => void,
): void {
  let hasFailed = false;
  transport.onFailure((problem) => {
    if (hasFailed) {
      return;
    }
    hasFailed = true;
    client.failPending("internal", messages.coreCrash.requestStopped);
    onFailure?.(problem);
  });
}
