// The version storage of each build (VH-01 to VH-04) is loaded when versions are first needed, so
// it is not part of the first load; the idle prefetch (app-prefetch.ts) also loads it, so versions
// work offline (PG-10.2).
export const loadBrowserVersions = () => import("./browser-versions.ts");
export const loadServerVersions = () => import("./server-versions.ts");

/** Runs `load` on the first call and keeps its answer; a failed load is tried again next time. */
export function loadOnce<Loaded>(load: () => Promise<Loaded>): () => Promise<Loaded> {
  let loading: Promise<Loaded> | null = null;
  return () => {
    loading ??= load().catch((error: unknown) => {
      loading = null;
      throw error;
    });
    return loading;
  };
}
