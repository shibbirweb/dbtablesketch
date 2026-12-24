// How `import.wasm` reaches the import workers (CR-04.5, CR-04.6, D16 of the rust-core-wasm
// plan). The page fetches and compiles the module once, at low priority once the editor is idle
// (or, under Save-Data, only when an import asks for it), keeps the compiled WebAssembly.Module
// and posts it to every import worker, so a restarted worker (part 6) gets it without a fetch.
// An import worker that has a parse before the module asks the page for it and waits.
// `dbml.wasm`, the DBML parser, comes the same way but only when a DBML text is read: nothing
// fetches it at idle. `export.wasm`, every export but our own file and DBML, comes at idle too, after `import.wasm`.
// `core.wasm` is loaded and kept by the same CompiledModuleLoader (core-module-loading.ts).

/**
 * The modules an import worker runs: `import.wasm`, `dbml.wasm` for DBML texts and `export.wasm`
 * for the exports `core.wasm` does not write.
 */
export type ImportModuleName = "import" | "dbml" | "export";

/** What the page sends an import worker. */
export type ImportModuleMessage =
  | { kind: "connect"; port: MessagePort }
  | { kind: "module"; moduleName: ImportModuleName; module: WebAssembly.Module }
  | { kind: "module-failed"; moduleName: ImportModuleName; message: string };

/** What an import worker sends the page: it has a parse or an export and not yet the module that runs it. */
export type ImportModuleWanted = { kind: "module-wanted"; moduleName: ImportModuleName };

export function isImportModuleWanted(message: unknown): message is ImportModuleWanted {
  return (
    message !== null &&
    typeof message === "object" &&
    (message as { kind?: unknown }).kind === "module-wanted"
  );
}

/** A WebAssembly module the page compiles once and keeps for every worker that runs it. */
export type CompiledModuleLoader = {
  /**
   * Fetches and compiles the module on the first call; every later call, and every call while it
   * loads, gets the same load (one fetch, never two). A failed load is tried again next call.
   */
  load(): Promise<WebAssembly.Module>;
  /** Hears the module once it has loaded (at once when it already has); returns a stop function. */
  onLoaded(listener: (module: WebAssembly.Module) => void): () => void;
};

export function compiledModuleLoader(
  compileModule: () => Promise<WebAssembly.Module>,
): CompiledModuleLoader {
  let loading: Promise<WebAssembly.Module> | null = null;
  let loadedModule: WebAssembly.Module | null = null;
  const loadedListeners = new Set<(module: WebAssembly.Module) => void>();
  return {
    load() {
      loading ??= compileModule().then(
        (module) => {
          loadedModule = module;
          for (const listener of loadedListeners) {
            listener(module);
          }
          return module;
        },
        (error: unknown) => {
          loading = null;
          throw error;
        },
      );
      return loading;
    },
    onLoaded(listener) {
      if (loadedModule) {
        listener(loadedModule);
      }
      loadedListeners.add(listener);
      return () => loadedListeners.delete(listener);
    },
  };
}

/** Fetches a module with `requestOptions` and compiles it while it streams in. */
export async function compileModule(
  moduleUrl: URL,
  requestOptions: RequestInit = {},
  fetchModule: typeof fetch = fetch,
): Promise<WebAssembly.Module> {
  const response = fetchModule(moduleUrl, requestOptions);
  if (typeof WebAssembly.compileStreaming === "function") {
    return WebAssembly.compileStreaming(response);
  }
  return WebAssembly.compile(await (await response).arrayBuffer());
}

/**
 * Fetches a module that loads at idle at low priority (where the browser supports `priority`) and
 * compiles it while it streams in.
 */
export function compileIdleModule(
  moduleUrl: URL,
  fetchModule: typeof fetch = fetch,
): Promise<WebAssembly.Module> {
  return compileModule(moduleUrl, { priority: "low" }, fetchModule);
}

/** Whether the browser asks to save data (`navigator.connection` exists only in Chromium). */
export function isSaveDataOn(browserNavigator: unknown = globalThis.navigator): boolean {
  return (
    (browserNavigator as { connection?: { saveData?: unknown } } | undefined)?.connection
      ?.saveData === true
  );
}

/** The loader of each module an import worker runs. */
export type ImportModuleLoaders = Record<ImportModuleName, CompiledModuleLoader>;

/** The part of a Worker the page uses to serve it the modules. */
export type ImportWorkerOnPage = Pick<
  Worker,
  "postMessage" | "addEventListener" | "removeEventListener"
>;

/**
 * Posts each module to `importWorker` as soon as it has loaded, and loads it when the worker asks
 * (an import or export before the idle load, or under Save-Data; always for `dbml.wasm`). Returns a function
 * that stops serving.
 */
export function serveImportModule(
  importWorker: ImportWorkerOnPage,
  loaders: ImportModuleLoaders,
): () => void {
  const post = (message: ImportModuleMessage) => importWorker.postMessage(message);
  const moduleNames = Object.keys(loaders) as ImportModuleName[];
  const stopsHearing = moduleNames.map((moduleName) =>
    loaders[moduleName].onLoaded((module) => post({ kind: "module", moduleName, module })),
  );
  const onMessage = (event: MessageEvent<unknown>) => {
    if (!isImportModuleWanted(event.data)) {
      return;
    }
    const { moduleName } = event.data;
    // A load that succeeds reaches the worker through onLoaded.
    loaders[moduleName].load().catch((error: unknown) => {
      post({
        kind: "module-failed",
        moduleName,
        message: error instanceof Error ? error.message : String(error),
      });
    });
  };
  importWorker.addEventListener("message", onMessage);
  return () => {
    for (const stopHearing of stopsHearing) {
      stopHearing();
    }
    importWorker.removeEventListener("message", onMessage);
  };
}

export type ImportModuleReceiver = {
  /** The module, once the page has sent it; asks the page for it when it has not yet. */
  wait(): Promise<WebAssembly.Module>;
  receive(module: WebAssembly.Module): void;
  receiveFailure(message: string): void;
};

/**
 * The import worker's side of one module: keeps the module the page sends and lets parses wait for it. Waits
 * that start together ask the page once.
 */
export function importModuleReceiver(askForModule: () => void): ImportModuleReceiver {
  let receivedModule: WebAssembly.Module | null = null;
  const waiting: {
    resolve: (module: WebAssembly.Module) => void;
    reject: (error: Error) => void;
  }[] = [];
  return {
    wait() {
      if (receivedModule) {
        return Promise.resolve(receivedModule);
      }
      return new Promise((resolve, reject) => {
        waiting.push({ resolve, reject });
        if (waiting.length === 1) {
          askForModule();
        }
      });
    },
    receive(module) {
      receivedModule ??= module;
      for (const waiter of waiting.splice(0)) {
        waiter.resolve(receivedModule);
      }
    },
    receiveFailure(message) {
      for (const waiter of waiting.splice(0)) {
        waiter.reject(new Error(message));
      }
    },
  };
}
