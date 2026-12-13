// The workers' scripts kept in memory after start (PG-10.2), so a core session started with the
// network gone still starts: the core worker's and the import worker's.
import { afterEach, describe, expect, test } from "vitest";

import builtCoreWorkerUrl from "./wasm-core-worker.ts?worker&url";
import builtImportWorkerUrl from "./import-worker.ts?worker&url";

import {
  forgetKeptWorkerScripts,
  keepWorkerScripts,
  keptWorkerScriptUrl,
} from "./core-worker-script";

const workerScript = "self.onmessage = () => {};";

/** A fetch that answers each URL from its own list of responses, and offline once that is empty. */
function fakeFetch(responsesByUrl: Record<string, (() => Response)[]>) {
  const requestedUrls: string[] = [];
  const fetchScript = ((url: string) => {
    requestedUrls.push(url);
    const nextResponse = responsesByUrl[url]?.shift();
    if (!nextResponse) {
      return Promise.reject(new TypeError("offline"));
    }
    return Promise.resolve(nextResponse());
  }) as unknown as typeof fetch;
  return { fetchScript, requestedUrls };
}

afterEach(() => {
  forgetKeptWorkerScripts();
});

describe("worker scripts", () => {
  test("PG-10.2 both worker scripts are fetched once and kept as Blob URLs", async () => {
    const { fetchScript, requestedUrls } = fakeFetch({
      [builtCoreWorkerUrl]: [() => new Response(workerScript), () => new Response(workerScript)],
      [builtImportWorkerUrl]: [() => new Response(workerScript), () => new Response(workerScript)],
    });

    await Promise.all([keepWorkerScripts(fetchScript, true), keepWorkerScripts(fetchScript, true)]);
    await keepWorkerScripts(fetchScript, true);

    expect(requestedUrls.toSorted()).toEqual([builtCoreWorkerUrl, builtImportWorkerUrl].toSorted());
    for (const workerName of ["core", "import"] as const) {
      const keptUrl = keptWorkerScriptUrl(workerName) ?? "";
      expect(keptUrl).toMatch(/^blob:/);
      expect(await (await fetch(keptUrl)).text()).toBe(workerScript);
    }
  });

  test("PG-10.2 a failed fetch keeps that worker's built URL and only it is retried", async () => {
    const { fetchScript, requestedUrls } = fakeFetch({
      [builtCoreWorkerUrl]: [() => new Response(workerScript)],
      [builtImportWorkerUrl]: [
        () => new Response("not found", { status: 404 }),
        () => new Response(workerScript),
      ],
    });

    await keepWorkerScripts(fetchScript, true);
    expect(keptWorkerScriptUrl("core")).toMatch(/^blob:/);
    expect(keptWorkerScriptUrl("import")).toBeNull();

    await keepWorkerScripts(fetchScript, true);
    expect(requestedUrls.filter((url) => url === builtCoreWorkerUrl)).toHaveLength(1);
    expect(requestedUrls.filter((url) => url === builtImportWorkerUrl)).toHaveLength(2);
    expect(keptWorkerScriptUrl("import")).toMatch(/^blob:/);
  });

  test("PG-10.2 nothing is fetched outside a production build", async () => {
    const { fetchScript, requestedUrls } = fakeFetch({
      [builtCoreWorkerUrl]: [() => new Response(workerScript)],
    });

    await keepWorkerScripts(fetchScript, false);

    expect(requestedUrls).toEqual([]);
    expect(keptWorkerScriptUrl("core")).toBeNull();
    expect(keptWorkerScriptUrl("import")).toBeNull();
  });
});
