// The core worker: the Rust core from WebAssembly (CR-04), started by startCoreWorker. The page
// compiles `core.wasm` once and posts it here (`{ kind: "core-module" }`, a message outside the
// protocol, core-module-loading.ts), so this worker fetches no `.wasm` file and can start from a
// script kept as a Blob URL (PG-10.2, D22 of the rust-core-wasm plan); requests that arrive
// before the module wait for it. Parses run in the import worker (import-worker.ts, D16), which
// the page starts beside this one and connects with a MessagePort (`{ importWorkerPort }`,
// another message outside the protocol); a parse asked for before that waits for it. After the
// page replaced the import worker (a crash or the time limit) the message says why, and the host
// sends its parses again or fails them. `stats` answers with the linear memory of both modules
// (CR-04.11). The glue and modules come from `bun run build:wasm` (wasm-modules/, not committed).
import type { RequestMessage } from "@dbtablesketch/core-protocol";

import {
  importWorkerHost,
  isImportWorkerConnection,
  messageChannelTurns,
} from "./import-module-host";
import { coreModuleReceiver, isCoreModuleMessage } from "./core-module-loading";
import { transferablesOf } from "./transferables";
import { createWasmCore, whenCoreLoaded } from "./wasm-core";
import initCoreModule, { WasmCore } from "./wasm-modules/core/core.js";

// The build fills in the app version (vite.config.ts); tests run this file without a build.
const appVersion = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.0.0";
const scheduleTurn = messageChannelTurns();
const importModuleHost = importWorkerHost();

const coreModule = coreModuleReceiver();

async function loadCore() {
  await initCoreModule({ module_or_path: await coreModule.module });
  return createWasmCore({
    core: new WasmCore(appVersion),
    importModuleHost,
    scheduleTurn,
    memoryBytes: () => WasmCore.memoryBytes() + importModuleHost.importMemoryBytes(),
  });
}

const core = whenCoreLoaded(loadCore());

self.addEventListener("message", (event: MessageEvent<unknown>) => {
  if (isCoreModuleMessage(event.data)) {
    coreModule.receive(event.data);
    return;
  }
  if (isImportWorkerConnection(event.data)) {
    importModuleHost.connect(event.data.importWorkerPort, event.data.previousWorkerStop);
    return;
  }
  core(event.data as RequestMessage, (message) => {
    self.postMessage(message, {
      transfer: transferablesOf("result" in message ? message.result : undefined),
    });
  });
});
