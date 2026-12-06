// Starts the core in its own Web Worker and returns a CoreClient talking to it. The `new URL`
// form lets Vite bundle the worker with its dependencies.
import { CoreClient } from "./core-client";
import { workerTransport, type WorkerTransport } from "./worker-transport";

import { messages } from "#lib/i18n/en.ts";

/**
 * `onFailure` is told once when the worker crashes (CR-02.4), after every request still waiting
 * has failed with `internal`.
 */
export function startCoreWorker(onFailure?: (problem: string) => void): CoreClient {
  const worker = new Worker(new URL("./core-worker.ts", import.meta.url), {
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
