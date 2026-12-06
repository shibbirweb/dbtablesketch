// The core seen from the UI: CoreClient and how to start it. UI code imports only from here
// (`#lib/core`), never from `ts-core/` (CR-02.3, enforced by eslint.config.js).
export { CoreClient, CoreRequestError } from "./core-client";
export { reportFailureOnce, startCoreWorker } from "./start-core-worker";
export { newObjectId } from "./object-ids";
