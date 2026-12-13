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
import { CoreClient } from "./core-client";
import { keptCoreWorkerScriptUrl } from "./core-worker-script";
import { workerTransport, type WorkerTransport } from "./worker-transport";

import { messages } from "#lib/i18n/en.ts";

/** Which core the worker runs. */
export type CoreChoice = "typescript" | "wasm";

/** The core a page's query string asks for: `core=wasm` for WebAssembly, otherwise TypeScript. */
export function coreChoiceFrom(search: string): CoreChoice {
  return new URLSearchParams(search).get("core") === "wasm" ? "wasm" : "typescript";
}

const chosenCore = coreChoiceFrom(globalThis.location?.search ?? "");

/**
 * `onFailure` is told once when the worker crashes (CR-02.4), after every request still waiting
 * has failed with `internal`.
 */
export function startCoreWorker(onFailure?: (problem: string) => void): CoreClient {
  const transport = workerTransport(startWorker());
  const client = new CoreClient(transport);
  reportFailureOnce(transport, client, onFailure);
  return client;
}

function startWorker(): Worker {
  // Vite reads the `new URL` forms' options as written, so they stay inline in each.
  if (chosenCore === "wasm") {
    return new Worker(new URL("./wasm-core-worker.ts", import.meta.url), {
      type: "module",
      name: "dbtablesketch-core",
    });
  }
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
