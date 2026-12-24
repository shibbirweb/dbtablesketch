// The import worker (D1, D16 of the rust-core-wasm plan): holds the `import.wasm` instance, one of
// `dbml.wasm` once a DBML text is read (an import's, or code mode's) and one of `export.wasm` once an export it writes
// is asked for, and runs the parses, the exports and the SQL formatting the core
// worker sends over a MessagePort, a parse one slice per event loop turn, so one that never
// returns can be stopped by terminating this worker without touching the core worker (part 6). The
// page starts it next to the WebAssembly core worker, hands it one end of the port and posts it the
// compiled modules (import-module-loading.ts); it instantiates `import.wasm` as soon as it arrives,
// so the first import does not wait. A parse or an export that arrives before its module asks the page for it
// and waits (CR-04.6). It reports each slice to the page and a crash of a module (CR-04.7,
// CR-04.8); the page then replaces it. Each step it sends the core worker carries the instances'
// memory, for the memory panel (CR-04.11).
import {
  inWorkerImportModuleHost,
  messageChannelTurns,
  serveImportModuleWork,
  type DbmlModuleClasses,
  type ExportModuleClasses,
  type ImportModuleClasses,
  type ImportWorkerReport,
  type ParserModuleClasses,
  type ParserModuleName,
} from "./import-module-host";
import {
  importModuleReceiver,
  type ImportModuleMessage,
  type ImportModuleName,
  type ImportModuleWanted,
} from "./import-module-loading";
import {
  initSync as instantiateDbmlModule,
  WasmCodeReader,
  WasmImportParser as WasmDbmlParser,
} from "./wasm-modules/dbml/dbml.js";
import {
  initSync as instantiateExportModule,
  WasmExportWriter,
} from "./wasm-modules/export/export.js";
import {
  initSync as instantiateImportModule,
  WasmImportParser,
  WasmSqlFormatter,
} from "./wasm-modules/import/import.js";

const receiverOf = (moduleName: ImportModuleName) =>
  importModuleReceiver(() => {
    self.postMessage({ kind: "module-wanted", moduleName } satisfies ImportModuleWanted);
  });

const receivers = {
  import: receiverOf("import"),
  dbml: receiverOf("dbml"),
  export: receiverOf("export"),
};

/** The memory of each module instantiated so far (CR-04.11). */
const memories: Partial<Record<ImportModuleName, WebAssembly.Memory>> = {};

const memoryBytes = () =>
  Object.values(memories).reduce((total, memory) => total + memory.buffer.byteLength, 0);

/** Instantiates `import.wasm` the first time; the glue keeps the instance after that. */
function instantiateImport(module: WebAssembly.Module) {
  memories.import = instantiateImportModule({ module }).memory;
}

function loadModule(moduleName: "import"): Promise<ImportModuleClasses>;
function loadModule(moduleName: "dbml"): Promise<DbmlModuleClasses>;
function loadModule(moduleName: ParserModuleName): Promise<ParserModuleClasses>;
function loadModule(moduleName: "export"): Promise<ExportModuleClasses>;
async function loadModule(
  moduleName: ImportModuleName,
): Promise<ParserModuleClasses | DbmlModuleClasses | ImportModuleClasses | ExportModuleClasses> {
  const module = await receivers[moduleName].wait();
  if (moduleName === "dbml") {
    memories.dbml = instantiateDbmlModule({ module }).memory;
    return { WasmImportParser: WasmDbmlParser, WasmCodeReader };
  }
  if (moduleName === "export") {
    memories.export = instantiateExportModule({ module }).memory;
    return { WasmExportWriter };
  }
  instantiateImport(module);
  return { WasmImportParser, WasmSqlFormatter };
}

/** Tells the page about the parses and exports, for its time limit and restarts (import-worker-restarts.ts). */
function reportToPage(report: ImportWorkerReport) {
  self.postMessage(report);
}

const importModuleHost = inWorkerImportModuleHost(loadModule, messageChannelTurns(), (workKind) =>
  reportToPage({ kind: "slice-starts", workKind }),
);

self.addEventListener("message", (event: MessageEvent<ImportModuleMessage>) => {
  const message = event.data;
  if (message.kind === "connect") {
    serveImportModuleWork(message.port, importModuleHost, reportToPage, memoryBytes);
  } else if (message.kind === "module") {
    receivers[message.moduleName].receive(message.module);
    if (message.moduleName === "import") {
      instantiateImport(message.module);
    }
  } else if (message.kind === "module-failed") {
    receivers[message.moduleName].receiveFailure(message.message);
  }
});
