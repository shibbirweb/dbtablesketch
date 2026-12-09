// The core worker's script (PG-10.2): fetched once after start and kept as a Blob URL, so a core
// session started after the network is gone still starts. Until then, and in development and
// tests (where the worker is a module with imports a Blob URL cannot resolve), startCoreWorker
// starts it from its built URL. The built worker is one file with no imports of other chunks, so
// its Blob URL runs on its own.
import builtWorkerUrl from "./core-worker.ts?worker&url";

let keptScriptUrl: string | null = null;
let fetching: Promise<void> | null = null;

/** The kept script's Blob URL, or null until it is kept (start from the built worker then). */
export function keptCoreWorkerScriptUrl(): string | null {
  return keptScriptUrl;
}

/** Fetches the worker script once and keeps it; a failure leaves the built URL and may be retried. */
export function keepCoreWorkerScript(
  fetchScript: typeof fetch = fetch,
  isProduction: boolean = import.meta.env.PROD,
): Promise<void> {
  if (!isProduction || keptScriptUrl !== null) {
    return Promise.resolve();
  }
  fetching ??= fetchScript(builtWorkerUrl)
    .then((response) => {
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response.blob();
    })
    .then((script) => {
      keptScriptUrl = URL.createObjectURL(new Blob([script], { type: "text/javascript" }));
    })
    .catch(() => {
      // Stays on the built URL; the next call tries again.
    })
    .finally(() => {
      fetching = null;
    });
  return fetching;
}

/** Drops the kept script, so the built URL is used again (tests). */
export function forgetKeptCoreWorkerScript(): void {
  if (keptScriptUrl !== null) {
    URL.revokeObjectURL(keptScriptUrl);
  }
  keptScriptUrl = null;
  fetching = null;
}
