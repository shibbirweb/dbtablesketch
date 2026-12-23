// The TypeScript core in a real Web Worker (core-worker.ts), reached only through CoreClient and
// messages (09-core-interface.md, Pieces). The app runs the Rust core (wasm-core-worker.test.ts);
// the TypeScript core stays in tests as the reference (CR-04.4, CR-04.12).
import { describe, expect, test } from "vitest";

import { conformanceChecks, runConformance } from "@dbtablesketch/core-protocol/conformance";
import newerBlogFile from "../../../../../packages/file-format/fixtures/newer/blog-version-7.dbts.json?raw";

import { CoreClient, CoreRequestError } from "./core-client";
import { workerTransport } from "./worker-transport";

function startWorker(): Worker {
  return new Worker(new URL("./core-worker.ts", import.meta.url), { type: "module" });
}

function startTypeScriptCoreClient(): CoreClient {
  return new CoreClient(workerTransport(startWorker()));
}

/** DBML is read by the Rust core only, so the checks that need its reader are skipped here. */
const dbmlCheckNames = conformanceChecks
  .filter((check) => check.requires.includes("import:dbml"))
  .map((check) => check.name);

describe("core in a Web Worker", () => {
  test("CR-02.1 the TypeScript core answers in a Web Worker and passes every conformance check so far", async () => {
    const results = await runConformance(() => workerTransport(startWorker()), {
      timeoutMilliseconds: 5000,
    });
    expect(
      results.filter(
        (result) => result.status !== "passed" && !dbmlCheckNames.includes(result.name),
      ),
    ).toEqual([]);
    expect(results).toHaveLength(conformanceChecks.length);
    // Every check starts its own worker, so the whole suite takes a few seconds.
  }, 30_000);

  test("CR-05.2 the TypeScript core passes every conformance check in a Web Worker and skips only DBML's", async () => {
    const results = await runConformance(() => workerTransport(startWorker()), {
      timeoutMilliseconds: 5000,
    });
    expect(
      results.filter((result) => result.status === "skipped").map((result) => result.name),
    ).toEqual(dbmlCheckNames);
    expect(results.filter((result) => result.status === "failed")).toEqual([]);
    expect(results).toHaveLength(conformanceChecks.length);
  }, 30_000);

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
