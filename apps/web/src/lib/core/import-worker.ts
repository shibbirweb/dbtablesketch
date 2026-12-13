// The import worker (D1, D16 of the rust-core-wasm plan): holds the `import.wasm` instance and
// runs the parses the core worker sends over a MessagePort, one slice per event loop turn, so a
// parse that never returns can be stopped by terminating this worker without touching the core
// worker (part 6). The page starts it next to the WebAssembly core worker, hands it one end of
// the port and posts it the compiled module (import-module-loading.ts); it instantiates the
// module as soon as it arrives, so the first import does not wait. A parse that arrives first
// asks the page for the module and waits for it (CR-04.6).
import {
  inWorkerImportParserHost,
  messageChannelTurns,
  serveImportParses,
} from "./import-parser-host";
import {
  importModuleReceiver,
  type ImportModuleMessage,
  type ImportModuleWanted,
} from "./import-module-loading";
import { initSync, WasmImportParser } from "./wasm-modules/import/import.js";

const importModule = importModuleReceiver(() => {
  self.postMessage({ kind: "module-wanted" } satisfies ImportModuleWanted);
});

async function loadImportParser(): Promise<typeof WasmImportParser> {
  initSync({ module: await importModule.wait() });
  return WasmImportParser;
}

const importParserHost = inWorkerImportParserHost(loadImportParser, messageChannelTurns());

self.addEventListener("message", (event: MessageEvent<ImportModuleMessage>) => {
  const message = event.data;
  if (message.kind === "connect") {
    serveImportParses(message.port, importParserHost);
  } else if (message.kind === "module") {
    importModule.receive(message.module);
    initSync({ module: message.module });
  } else if (message.kind === "module-failed") {
    importModule.receiveFailure(message.message);
  }
});
