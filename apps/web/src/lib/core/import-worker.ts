// The import worker (D1, D16 of the rust-core-wasm plan): holds the `import.wasm` instance and
// runs the parses and framework exports the core worker sends over a MessagePort, a parse one
// slice per event loop turn, so one that never returns can be stopped by terminating this worker
// without touching the core worker (part 6). The page starts it next to the WebAssembly core worker, hands it one end of
// the port and posts it the compiled module (import-module-loading.ts); it instantiates the
// module as soon as it arrives, so the first import does not wait. A parse that arrives first
// asks the page for the module and waits for it (CR-04.6). It reports each slice to the page and
// a crash of `import.wasm` (CR-04.7, CR-04.8); the page then replaces it. Each step it sends the
// core worker carries the instance's memory, for the memory panel (CR-04.11).
import {
  inWorkerImportModuleHost,
  messageChannelTurns,
  serveImportModuleWork,
  type ImportModuleClasses,
  type ImportWorkerReport,
} from "./import-module-host";
import {
  importModuleReceiver,
  type ImportModuleMessage,
  type ImportModuleWanted,
} from "./import-module-loading";
import { initSync, WasmExportWriter, WasmImportParser } from "./wasm-modules/import/import.js";

const importModule = importModuleReceiver(() => {
  self.postMessage({ kind: "module-wanted" } satisfies ImportModuleWanted);
});

/** The instance's memory, once the module is instantiated (CR-04.11). */
let importMemory: WebAssembly.Memory | null = null;

/** Instantiates the module the first time; the glue keeps the instance after that. */
function instantiate(module: WebAssembly.Module) {
  importMemory = initSync({ module }).memory;
}

async function loadImportModule(): Promise<ImportModuleClasses> {
  instantiate(await importModule.wait());
  return { WasmImportParser, WasmExportWriter };
}

/** Tells the page about the parses and exports, for its time limit and restarts (import-worker-restarts.ts). */
function reportToPage(report: ImportWorkerReport) {
  self.postMessage(report);
}

const importModuleHost = inWorkerImportModuleHost(
  loadImportModule,
  messageChannelTurns(),
  (workKind) => reportToPage({ kind: "slice-starts", workKind }),
);

self.addEventListener("message", (event: MessageEvent<ImportModuleMessage>) => {
  const message = event.data;
  if (message.kind === "connect") {
    serveImportModuleWork(
      message.port,
      importModuleHost,
      reportToPage,
      () => importMemory?.buffer.byteLength ?? 0,
    );
  } else if (message.kind === "module") {
    importModule.receive(message.module);
    instantiate(message.module);
  } else if (message.kind === "module-failed") {
    importModule.receiveFailure(message.message);
  }
});
