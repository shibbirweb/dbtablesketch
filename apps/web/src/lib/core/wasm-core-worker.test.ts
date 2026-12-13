// The Rust core from WebAssembly as the app runs it (CR-04.3): in a real Web Worker
// (wasm-core-worker.ts) with its import worker (import-worker.ts), started as the app starts them
// and reached only through messages, against the whole conformance suite.
// The modules come from `bun run build:wasm` (wasm-modules/, built once in CI by the wasm job).
import { describe, expect, test } from "vitest";

import { conformanceChecks, runConformance } from "@dbtablesketch/core-protocol/conformance";

import { CoreClient } from "./core-client";
import { startWasmCoreWorkers } from "./start-core-worker";

describe("the WebAssembly core in a Web Worker", () => {
  test("CR-04.3 the worker answers from the Rust core with every capability the conformance suite needs", async () => {
    const client = new CoreClient(startWasmCoreWorkers());
    const hello = await client.request("hello", { client_version: "test" });
    client.close();
    expect(hello.core).toBe("rust");
    const needed = new Set(conformanceChecks.flatMap((check) => check.requires));
    expect([...needed].filter((capability) => !hello.capabilities.includes(capability))).toEqual(
      [],
    );
  });

  test("CR-04.3 the WASM core passes every conformance check in a Web Worker and skips none", async () => {
    const results = await runConformance(() => startWasmCoreWorkers(), {
      timeoutMilliseconds: 5000,
    });
    expect(
      results
        .filter((result) => result.status === "skipped")
        .map((result) => `${result.name}: ${result.problem}`),
    ).toEqual([]);
    expect(
      results
        .filter((result) => result.status === "failed")
        .map((result) => `${result.name}: ${result.problem}`),
    ).toEqual([]);
    expect(results).toHaveLength(conformanceChecks.length);
    // Every check starts its own workers; the core worker compiles core.wasm, the import worker
    // gets import.wasm compiled once for the whole file. A few seconds on a laptop, so the
    // timeout leaves room for a slow runner.
  }, 120_000);
});

/** Three tables; the middle one's default is a chain of 100,000 `1 +` terms. */
const deeplyNestedSql = `CREATE TABLE authors (id int);
CREATE TABLE totals (total int DEFAULT (${Array.from({ length: 100_000 }, () => "1").join(" + ")}));
CREATE TABLE books (id int);
`;

/** Many tables, so the parse takes several slices. */
const manyTablesSql = Array.from(
  { length: 3000 },
  (_, index) => `CREATE TABLE table_${index} (id int PRIMARY KEY, name varchar(40));`,
).join("\n");

const sqlBytes = (sql: string) => new TextEncoder().encode(sql).buffer;

describe("import recovery in the WebAssembly core's workers", () => {
  test("CR-04.7 a statement that overflows import.wasm is a failed statement, the rest imports and the next import works", async () => {
    const client = new CoreClient(startWasmCoreWorkers());
    await client.request("new", { name: "Library", dialect: "mysql" });
    const parsed = await client.request("import.parse", {
      bytes: sqlBytes(deeplyNestedSql),
      format: "sql",
      dialect: "mysql",
    });
    expect(parsed.stats.tables).toBe(2);
    expect(parsed.warnings).toEqual([
      {
        line: 2,
        message: "This statement could not be read (it is nested too deeply to read here)",
      },
    ]);
    expect(parsed.skipped.map((skipped) => skipped.line)).toEqual([2]);

    const next = await client.request("import.parse", {
      bytes: sqlBytes("CREATE TABLE readers (id int);"),
      format: "sql",
    });
    expect(next.stats.tables).toBe(1);
    expect(next.warnings).toEqual([]);
    client.close();
  }, 60_000);

  test("CR-04.8 an import past the time limit is stopped with a message and the next import works", async () => {
    const pageGlobal = globalThis as { importTimeLimitForTests?: number };
    const client = new CoreClient(startWasmCoreWorkers());
    await client.request("new", { name: "Library", dialect: "mysql" });
    pageGlobal.importTimeLimitForTests = 1;
    try {
      await expect(
        client.request("import.parse", { bytes: sqlBytes(manyTablesSql), format: "sql" }),
      ).rejects.toThrow("The import took too long and was stopped");
    } finally {
      delete pageGlobal.importTimeLimitForTests;
    }
    const next = await client.request("import.parse", {
      bytes: sqlBytes("CREATE TABLE readers (id int);"),
      format: "sql",
    });
    expect(next.stats.tables).toBe(1);
    client.close();
  }, 60_000);
});
