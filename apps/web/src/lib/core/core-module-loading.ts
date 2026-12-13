// How `core.wasm` reaches the core workers (PG-10.2 on the WebAssembly core, D22 of the
// rust-core-wasm plan). The page fetches and compiles the module once, when the app prefetches
// its code after start or when the first core worker starts, keeps the compiled
// WebAssembly.Module and posts it to every core worker. So no worker fetches a `.wasm` file
// itself: a core session started after the network is gone (another diagram, a restart after a
// crash) starts with no fetch, and both workers can start from the scripts kept as Blob URLs
// (core-worker-script.ts), which could not resolve a module's relative URL.
import type { CompiledModuleLoader } from "./import-module-loading";

/** What the page sends a core worker about `core.wasm`. */
export type CoreModuleMessage =
  | { kind: "core-module"; module: WebAssembly.Module }
  | { kind: "core-module-failed"; message: string };

export function isCoreModuleMessage(message: unknown): message is CoreModuleMessage {
  const kind = (message as { kind?: unknown } | null)?.kind;
  return kind === "core-module" || kind === "core-module-failed";
}

/**
 * Loads the module (once per page; a failed load is tried again by the next worker) and posts it
 * to `coreWorker`, or posts why it could not load, so the worker's requests fail with the reason.
 */
export function serveCoreModule(
  coreWorker: Pick<Worker, "postMessage">,
  loader: CompiledModuleLoader,
): void {
  loader.load().then(
    (module) => coreWorker.postMessage({ kind: "core-module", module } satisfies CoreModuleMessage),
    (error: unknown) =>
      coreWorker.postMessage({
        kind: "core-module-failed",
        message: error instanceof Error ? error.message : String(error),
      } satisfies CoreModuleMessage),
  );
}

export type CoreModuleReceiver = {
  /** Resolves with the module once the page has sent it, or rejects with the page's reason. */
  readonly module: Promise<WebAssembly.Module>;
  receive(message: CoreModuleMessage): void;
};

/** The core worker's side: the first message about the module settles `module`. */
export function coreModuleReceiver(): CoreModuleReceiver {
  let resolveModule: (module: WebAssembly.Module) => void = () => {};
  let rejectModule: (error: Error) => void = () => {};
  const module = new Promise<WebAssembly.Module>((resolve, reject) => {
    resolveModule = resolve;
    rejectModule = reject;
  });
  return {
    module,
    receive(message) {
      if (message.kind === "core-module") {
        resolveModule(message.module);
      } else {
        rejectModule(new Error(message.message));
      }
    },
  };
}
