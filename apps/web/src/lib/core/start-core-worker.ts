// Starts the core in its own Web Worker and returns a CoreClient talking to it. The worker starts
// from the script kept in memory once the app has fetched it (PG-10.2, `core-worker-script.ts`),
// so a session started with the network gone still starts. Until then the `new URL` form starts
// it, which Vite bundles with its dependencies (and Vitest runs from source).
//
// The core is the TypeScript core unless the page was loaded with `?core=wasm`, which starts the
// Rust core from WebAssembly instead (wasm-core-worker.ts, CR-04.2) until it becomes the app's
// core (part 7 of the rust-core-wasm plan). The choice is read once per page load, so it holds
// across the app's own navigations. The WebAssembly worker always starts from its built URL,
// never from the kept script: a Blob URL worker resolves `import.meta.url` to the blob, and its
// relative `.wasm` URLs would not load.
//
// The WebAssembly core worker comes with an import worker of its own (import-worker.ts, D16),
// which runs `import.wasm`: the page starts both and connects them with a MessagePort, and
// serves the import worker the compiled module, fetched once per page at low priority when the
// app is idle (`prefetchImportModule`, CR-04.5) or when an import asks for it first.
import { CoreClient } from "./core-client";
import { keptCoreWorkerScriptUrl } from "./core-worker-script";
import type { ImportWorkerConnection } from "./import-parser-host";
import {
  compileImportModule,
  importModuleLoader,
  isSaveDataOn,
  serveImportModule,
  type ImportModuleMessage,
} from "./import-module-loading";
import { workerTransport, type WorkerTransport } from "./worker-transport";

import { messages } from "#lib/i18n/en.ts";

/** Which core the worker runs. */
export type CoreChoice = "typescript" | "wasm";

/** The core a page's query string asks for: `core=wasm` for WebAssembly, otherwise TypeScript. */
export function coreChoiceFrom(search: string): CoreChoice {
  return new URLSearchParams(search).get("core") === "wasm" ? "wasm" : "typescript";
}

const chosenCore = coreChoiceFrom(globalThis.location?.search ?? "");

/** `import.wasm`, loaded once per page for every import worker. */
const importModule = importModuleLoader(() =>
  compileImportModule(new URL("./wasm-modules/import/import_bg.wasm", import.meta.url)),
);

/**
 * Fetches and compiles `import.wasm` ahead of the first import (CR-04.5), called once the app is
 * idle (app-prefetch.ts). Nothing happens on the TypeScript core or when the browser asks to save
 * data: then the module loads only when an import starts.
 */
export async function prefetchImportModule(): Promise<void> {
  if (chosenCore !== "wasm" || isSaveDataOn()) {
    return;
  }
  await importModule.load().catch(() => {
    // An import tries again and reports the failure.
  });
}

/**
 * `onFailure` is told once when the worker crashes (CR-02.4), after every request still waiting
 * has failed with `internal`.
 */
export function startCoreWorker(onFailure?: (problem: string) => void): CoreClient {
  const transport =
    chosenCore === "wasm" ? startWasmCoreWorkers() : workerTransport(startTypeScriptWorker());
  const client = new CoreClient(transport);
  reportFailureOnce(transport, client, onFailure);
  return client;
}

/**
 * Starts the WebAssembly core worker and its import worker, connected by a MessagePort, with the
 * import module served to the import worker. Closing the transport stops both.
 */
export function startWasmCoreWorkers(): WorkerTransport {
  // Vite reads the `new URL` forms' options as written, so they stay inline in each.
  const coreWorker = new Worker(new URL("./wasm-core-worker.ts", import.meta.url), {
    type: "module",
    name: "dbtablesketch-core",
  });
  const importWorker = new Worker(new URL("./import-worker.ts", import.meta.url), {
    type: "module",
    name: "dbtablesketch-import",
  });
  const stopServingModule = serveImportModule(importWorker, importModule);
  const channel = new MessageChannel();
  importWorker.postMessage({ kind: "connect", port: channel.port2 } satisfies ImportModuleMessage, [
    channel.port2,
  ]);
  coreWorker.postMessage({ importWorkerPort: channel.port1 } satisfies ImportWorkerConnection, [
    channel.port1,
  ]);
  const transport = workerTransport(coreWorker);
  return {
    ...transport,
    close() {
      transport.close();
      stopServingModule();
      importWorker.terminate();
    },
  };
}

function startTypeScriptWorker(): Worker {
  const keptScriptUrl = keptCoreWorkerScriptUrl();
  return keptScriptUrl
    ? new Worker(keptScriptUrl, { type: "module", name: "dbtablesketch-core" })
    : new Worker(new URL("./core-worker.ts", import.meta.url), {
        type: "module",
        name: "dbtablesketch-core",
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
