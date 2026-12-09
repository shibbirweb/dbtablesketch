// The core worker's script kept in memory after start (PG-10.2), so a core session started with
// the network gone still starts.
import { afterEach, describe, expect, test } from "vitest";

import builtWorkerUrl from "./core-worker.ts?worker&url";

import {
  forgetKeptCoreWorkerScript,
  keepCoreWorkerScript,
  keptCoreWorkerScriptUrl,
} from "./core-worker-script";

const workerScript = "self.onmessage = () => {};";

function fakeFetch(responses: (() => Response)[]) {
  const requestedUrls: string[] = [];
  const fetchScript = ((url: string) => {
    requestedUrls.push(url);
    const nextResponse = responses.shift();
    if (!nextResponse) {
      return Promise.reject(new TypeError("offline"));
    }
    return Promise.resolve(nextResponse());
  }) as unknown as typeof fetch;
  return { fetchScript, requestedUrls };
}

afterEach(() => {
  forgetKeptCoreWorkerScript();
});

describe("core worker script", () => {
  test("PG-10.2 the worker script is fetched once and kept as a Blob URL", async () => {
    const { fetchScript, requestedUrls } = fakeFetch([
      () => new Response(workerScript),
      () => new Response(workerScript),
    ]);

    await Promise.all([
      keepCoreWorkerScript(fetchScript, true),
      keepCoreWorkerScript(fetchScript, true),
    ]);
    await keepCoreWorkerScript(fetchScript, true);

    expect(requestedUrls).toEqual([builtWorkerUrl]);
    const keptUrl = keptCoreWorkerScriptUrl() ?? "";
    expect(keptUrl).toMatch(/^blob:/);
    expect(await (await fetch(keptUrl)).text()).toBe(workerScript);
  });

  test("PG-10.2 a failed fetch keeps the built URL and can be retried", async () => {
    const { fetchScript, requestedUrls } = fakeFetch([
      () => new Response("not found", { status: 404 }),
      () => new Response(workerScript),
    ]);

    await keepCoreWorkerScript(fetchScript, true);
    expect(keptCoreWorkerScriptUrl()).toBeNull();

    await keepCoreWorkerScript(fetchScript, true);
    expect(requestedUrls).toEqual([builtWorkerUrl, builtWorkerUrl]);
    expect(keptCoreWorkerScriptUrl()).toMatch(/^blob:/);
  });

  test("PG-10.2 nothing is fetched outside a production build", async () => {
    const { fetchScript, requestedUrls } = fakeFetch([() => new Response(workerScript)]);

    await keepCoreWorkerScript(fetchScript, false);

    expect(requestedUrls).toEqual([]);
    expect(keptCoreWorkerScriptUrl()).toBeNull();
  });
});
