// The workers' scripts (PG-10.2): the core worker's (wasm-core-worker.ts) and the import worker's
// (import-worker.ts), fetched once after start and kept as Blob URLs, so a core session started
// after the network is gone still starts. Until then, and in development and tests (where a
// worker is a module with imports a Blob URL cannot resolve), startCoreWorker starts each from its
// built URL. Each built worker is one file with no imports of other chunks and no `.wasm` URL
// (the page posts it both modules, core-module-loading.ts and import-module-loading.ts), so its
// Blob URL runs on its own.
import builtCoreWorkerUrl from "./wasm-core-worker.ts?worker&url";
import builtImportWorkerUrl from "./import-worker.ts?worker&url";

/** The worker scripts the page keeps. */
export type WorkerScriptName = "core" | "import";

const builtWorkerUrls: Record<WorkerScriptName, string> = {
  core: builtCoreWorkerUrl,
  import: builtImportWorkerUrl,
};

const keptScriptUrls = new Map<WorkerScriptName, string>();
let fetching: Promise<void> | null = null;

/** A worker's kept script as a Blob URL, or null until it is kept (start from the built URL then). */
export function keptWorkerScriptUrl(workerName: WorkerScriptName): string | null {
  return keptScriptUrls.get(workerName) ?? null;
}

async function keepScript(workerName: WorkerScriptName, fetchScript: typeof fetch) {
  if (keptScriptUrls.has(workerName)) {
    return;
  }
  const response = await fetchScript(builtWorkerUrls[workerName]);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const script = await response.blob();
  keptScriptUrls.set(
    workerName,
    URL.createObjectURL(new Blob([script], { type: "text/javascript" })),
  );
}

/**
 * Fetches each worker script once and keeps it; a failure leaves that worker on its built URL
 * and may be retried.
 */
export function keepWorkerScripts(
  fetchScript: typeof fetch = fetch,
  isProduction: boolean = import.meta.env.PROD,
): Promise<void> {
  if (!isProduction || keptScriptUrls.size === Object.keys(builtWorkerUrls).length) {
    return Promise.resolve();
  }
  fetching ??= Promise.allSettled(
    (Object.keys(builtWorkerUrls) as WorkerScriptName[]).map((workerName) =>
      keepScript(workerName, fetchScript),
    ),
  )
    .then(() => {
      // A worker whose fetch failed stays on its built URL; the next call tries again.
    })
    .finally(() => {
      fetching = null;
    });
  return fetching;
}

/** Drops the kept scripts, so the built URLs are used again (tests). */
export function forgetKeptWorkerScripts(): void {
  for (const keptUrl of keptScriptUrls.values()) {
    URL.revokeObjectURL(keptUrl);
  }
  keptScriptUrls.clear();
  fetching = null;
}
