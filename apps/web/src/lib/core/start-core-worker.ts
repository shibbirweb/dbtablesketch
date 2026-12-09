// Starts the core in its own Web Worker and returns a CoreClient talking to it. The worker starts
// from the script kept in memory once the app has fetched it (PG-10.2, `core-worker-script.ts`),
// so a session started with the network gone still starts. Until then the `new URL` form starts
// it, which Vite bundles with its dependencies (and Vitest runs from source).
import { CoreClient } from "./core-client";
import { keptCoreWorkerScriptUrl } from "./core-worker-script";
import { workerTransport, type WorkerTransport } from "./worker-transport";

import { messages } from "#lib/i18n/en.ts";

/**
 * `onFailure` is told once when the worker crashes (CR-02.4), after every request still waiting
 * has failed with `internal`.
 */
export function startCoreWorker(onFailure?: (problem: string) => void): CoreClient {
  const keptScriptUrl = keptCoreWorkerScriptUrl();
  // Vite reads the second form's options as written, so they stay inline in both.
  const worker = keptScriptUrl
    ? new Worker(keptScriptUrl, { type: "module", name: "dbtablesketch-core" })
    : new Worker(new URL("./core-worker.ts", import.meta.url), {
        type: "module",
        name: "dbtablesketch-core",
      });
  const transport = workerTransport(worker);
  const client = new CoreClient(transport);
  reportFailureOnce(transport, client, onFailure);
  return client;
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
