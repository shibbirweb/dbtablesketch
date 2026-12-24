// The TypeScript core in a real Web Worker (core-worker.ts), reached only through CoreClient and
// messages (09-core-interface.md, Pieces). The app runs the Rust core (wasm-core-worker.test.ts);
// the TypeScript core stays in tests as the reference (CR-04.4, CR-04.12).
import { describe, expect, test } from "vitest";

import type { CoreMessage } from "@dbtablesketch/core-protocol";
import {
  type CheckResult,
  conformanceChecks,
  runConformance,
  type Transport,
} from "@dbtablesketch/core-protocol/conformance";
import newerBlogFile from "../../../../../packages/file-format/fixtures/newer/blog-version-8.dbts.json?raw";

import { CoreClient, CoreRequestError } from "./core-client";
import type { CorePortMessage } from "./core-worker";
import { transferablesOf } from "./transferables";
import { workerTransport } from "./worker-transport";

function startWorker(): Worker {
  return new Worker(new URL("./core-worker.ts", import.meta.url), { type: "module" });
}

/** A transport to a new core in `worker`, behind a port of its own (core-worker.ts). */
function newCoreTransport(worker: Worker): Transport {
  const { port1: port, port2: corePort } = new MessageChannel();
  const message: CorePortMessage = { corePort };
  worker.postMessage(message, [corePort]);
  const listeners = new Set<(message: CoreMessage) => void>();
  port.onmessage = (event: MessageEvent<CoreMessage>) => {
    for (const listener of [...listeners]) {
      listener(event.data);
    }
  };
  return {
    send: (request) => port.postMessage(request, transferablesOf(request.payload)),
    onMessage(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close: () => port.close(),
  };
}

/** The whole conformance suite in one worker, each check with a new core. */
async function runConformanceInWorker(): Promise<CheckResult[]> {
  const worker = startWorker();
  try {
    return await runConformance(() => newCoreTransport(worker), { timeoutMilliseconds: 5000 });
  } finally {
    worker.terminate();
  }
}

function startTypeScriptCoreClient(): CoreClient {
  return new CoreClient(workerTransport(startWorker()));
}

/** Only the Rust core reads DBML, formats SQL and applies a link's changes: their checks are skipped here. */
const rustOnlyCapabilities = ["import:dbml", "sql.format", "patch.apply"];
const rustOnlyCheckNames = conformanceChecks
  .filter((check) => check.requires.some((needed) => rustOnlyCapabilities.includes(needed)))
  .map((check) => check.name);

describe("core in a Web Worker", () => {
  test("CR-02.1 the TypeScript core answers in a Web Worker and passes every conformance check so far", async () => {
    const results = await runConformanceInWorker();
    expect(
      results.filter(
        (result) => result.status !== "passed" && !rustOnlyCheckNames.includes(result.name),
      ),
    ).toEqual([]);
    expect(results).toHaveLength(conformanceChecks.length);
  }, 30_000);

  test("CR-05.2 the TypeScript core passes every conformance check in a Web Worker and skips only what the Rust core alone does", async () => {
    const results = await runConformanceInWorker();
    expect(
      results.filter((result) => result.status === "skipped").map((result) => result.name),
    ).toEqual(rustOnlyCheckNames);
    expect(results.filter((result) => result.status === "failed")).toEqual([]);
    expect(results).toHaveLength(conformanceChecks.length);
  }, 30_000);

  test("CR-02.1 cores behind ports of their own in one worker share no document", async () => {
    const worker = startWorker();
    const [first, second] = [
      new CoreClient(newCoreTransport(worker)),
      new CoreClient(newCoreTransport(worker)),
    ];
    await first.request("new", { name: "Shop", dialect: "mysql" });
    await expect(second.request("stats", {})).rejects.toMatchObject({ code: "no_document" });
    expect((await first.request("diagram.summary", {})).name).toBe("Shop");
    worker.terminate();
  });

  test("the TypeScript core refuses DBML as unsupported", async () => {
    const client = startTypeScriptCoreClient();
    await client.request("new", { name: "Shop", dialect: "mysql" });
    const bytes = new TextEncoder().encode("Table users {\n  id int\n}").buffer as ArrayBuffer;
    const failure = await client
      .request("import.parse", { bytes, format: "dbml" })
      .catch((error: unknown) => error);
    client.close();
    expect(failure).toBeInstanceOf(CoreRequestError);
    expect((failure as CoreRequestError).code).toBe("unsupported");
  });

  test("CR-02.1 file bytes move to the worker and the saved file comes back as bytes", async () => {
    const client = startTypeScriptCoreClient();
    const hello = await client.request("hello", { client_version: "test" });
    expect(hello.core).toBe("ts");
    await client.request("new", { name: "Shop", dialect: "mysql" });
    const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
    const text = new TextDecoder().decode(bytes);
    const reopenBytes = new TextEncoder().encode(text).buffer as ArrayBuffer;
    await client.request("open", { bytes: reopenBytes });
    expect(reopenBytes.byteLength).toBe(0);
    const again = await client.request("serialize", { format: "dbtablesketch" });
    expect(new TextDecoder().decode(again.bytes)).toBe(text);
    client.close();
  });

  test("CR-02.1 a diagram open read-only refuses apply, undo, redo and serialize with unsupported, and stays viewable", async () => {
    const client = startTypeScriptCoreClient();
    const opened = await client.request("open", {
      bytes: new TextEncoder().encode(newerBlogFile).buffer as ArrayBuffer,
    });
    expect(opened.read_only).toBe(true);
    expect(opened.warnings.join(" ")).toContain("read-only");
    const refusals = await Promise.all(
      [
        client.request("apply", {
          label: "Rename",
          merge_key: null,
          ops: [{ op: "diagram.update", set: { name: "Changed" } }],
        }),
        client.request("undo", {}),
        client.request("redo", {}),
        client.request("serialize", { format: "dbtablesketch" }),
      ].map((request) =>
        request.then(
          () => null,
          (error: CoreRequestError) => error.code,
        ),
      ),
    );
    expect(refusals).toEqual(["unsupported", "unsupported", "unsupported", "unsupported"]);
    const stats = await client.request("stats", {});
    expect(stats.tables).toBeGreaterThan(0);
    client.close();
  });

  test("closing the client fails requests still waiting with cancelled", async () => {
    const client = startTypeScriptCoreClient();
    const waiting = client.request("hello", { client_version: "test" });
    client.close();
    await expect(waiting).rejects.toMatchObject({ code: "cancelled" });
  });
});
