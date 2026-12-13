// The core worker on the Rust core from WebAssembly (CR-04.2), started instead of core-worker.ts
// when the page asks for it (`?core=wasm`, start-core-worker.ts). Both modules load by relative
// URL with `WebAssembly.instantiateStreaming` (through their `wasm-bindgen --target web` glue):
// Vite emits each `.wasm` file with a content hash in its name and writes its URL relative to
// this worker's chunk, so they load under the build's base path with no path in the code.
// `core.wasm` loads at start; `import.wasm` on the first import (part 5 prefetches it in its own
// worker). The glue and modules come from `bun run build:wasm` (wasm-modules/, not committed).
import type { RequestMessage } from "@dbtablesketch/core-protocol";

import { inWorkerImportParserHost, messageChannelTurns } from "./import-parser-host";
import { transferablesOf } from "./transferables";
import { createWasmCore, whenCoreLoaded } from "./wasm-core";
import initCoreModule, { WasmCore } from "./wasm-modules/core/core.js";
import initImportModule, { WasmImportParser } from "./wasm-modules/import/import.js";

// The build fills in the app version (vite.config.ts); tests run this file without a build.
const appVersion = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.0.0";
const scheduleTurn = messageChannelTurns();

async function loadImportParser(): Promise<typeof WasmImportParser> {
  await initImportModule({
    module_or_path: new URL("./wasm-modules/import/import_bg.wasm", import.meta.url),
  });
  return WasmImportParser;
}

async function loadCore() {
  await initCoreModule({
    module_or_path: new URL("./wasm-modules/core/core_bg.wasm", import.meta.url),
  });
  return createWasmCore({
    core: new WasmCore(appVersion),
    importParserHost: inWorkerImportParserHost(loadImportParser, scheduleTurn),
    scheduleTurn,
  });
}

const core = whenCoreLoaded(loadCore());

self.addEventListener("message", (event: MessageEvent<RequestMessage>) => {
  core(event.data, (message) => {
    self.postMessage(message, {
      transfer: transferablesOf("result" in message ? message.result : undefined),
    });
  });
});
