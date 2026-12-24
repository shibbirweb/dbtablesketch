// The core seen from the UI: CoreClient and how to start it. UI code imports only from here
// (`#lib/core`), never from `ts-core/` (CR-02.3, enforced by eslint.config.js), which only tests
// use as the reference core (CR-04.12).
export { CoreClient, CoreRequestError } from "./core-client";
export { keepWorkerScripts } from "./core-worker-script";
export {
  prefetchCoreModule,
  prefetchExportModule,
  prefetchImportModule,
  prepareExportModule,
  reportFailureOnce,
  startCoreWorker,
} from "./start-core-worker";
export { newObjectId } from "./object-ids";
export { shownTableName } from "./ts-core/schema-names";
