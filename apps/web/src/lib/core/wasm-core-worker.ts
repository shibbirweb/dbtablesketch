// The core worker on the Rust core from WebAssembly (CR-04.2), started instead of core-worker.ts
// when the page asks for it (`?core=wasm`, start-core-worker.ts). Both modules load by relative
// URL with `WebAssembly.instantiateStreaming` (through their `wasm-bindgen --target web` glue):
// Vite emits each `.wasm` file with a content hash in its name and writes its URL relative to
// this worker's chunk, so they load under the build's base path with no path in the code.
// `core.wasm` loads at start. Parses run in the import worker (import-worker.ts, D16), which the
// page starts beside this one and connects with a MessagePort (`{ importWorkerPort }`, a message
// outside the protocol); a parse asked for before that waits for it. After the page replaced the
// import worker (a crash or the time limit) the message says why, and the host sends its parses
// again or fails them. The glue and modules come
// from `bun run build:wasm` (wasm-modules/, not committed).
import type { RequestMessage } from "@dbtablesketch/core-protocol";

import {
  importWorkerParserHost,
  isImportWorkerConnection,
  messageChannelTurns,
} from "./import-parser-host";
import { transferablesOf } from "./transferables";
import { createWasmCore, whenCoreLoaded } from "./wasm-core";
import initCoreModule, { WasmCore } from "./wasm-modules/core/core.js";

// The build fills in the app version (vite.config.ts); tests run this file without a build.
const appVersion = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.0.0";
const scheduleTurn = messageChannelTurns();
const importParserHost = importWorkerParserHost();

async function loadCore() {
  await initCoreModule({
    module_or_path: new URL("./wasm-modules/core/core_bg.wasm", import.meta.url),
  });
  return createWasmCore({
    core: new WasmCore(appVersion),
    importParserHost,
    scheduleTurn,
  });
}

const core = whenCoreLoaded(loadCore());

self.addEventListener("message", (event: MessageEvent<unknown>) => {
  if (isImportWorkerConnection(event.data)) {
    importParserHost.connect(event.data.importWorkerPort, event.data.previousWorkerStop);
    return;
  }
  core(event.data as RequestMessage, (message) => {
    self.postMessage(message, {
      transfer: transferablesOf("result" in message ? message.result : undefined),
    });
  });
});
