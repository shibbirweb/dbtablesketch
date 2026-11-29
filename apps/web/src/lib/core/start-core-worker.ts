// Starts the core in its own Web Worker and returns a CoreClient talking to it. The `new URL`
// form lets Vite bundle the worker with its dependencies.
import { CoreClient } from "./core-client";
import { workerTransport } from "./worker-transport";

export function startCoreWorker(): CoreClient {
  const worker = new Worker(new URL("./core-worker.ts", import.meta.url), {
    type: "module",
    name: "dbtablesketch-core",
  });
  return new CoreClient(workerTransport(worker));
}
