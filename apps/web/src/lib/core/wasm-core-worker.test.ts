// The Rust core from WebAssembly as the app runs it (CR-04.3): in a real Web Worker
// (wasm-core-worker.ts) with its import worker (import-worker.ts), started as the app starts them
// and reached only through messages, against the whole conformance suite.
// The modules come from `bun run build:wasm` (wasm-modules/, built once in CI by the wasm job).
import { describe, expect, test } from "vitest";

import { conformanceChecks, runConformance } from "@dbtablesketch/core-protocol/conformance";

import { CoreClient } from "./core-client";
import { startCoreWorker, startWasmCoreWorkers } from "./start-core-worker";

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

/**
 * A diagram file (`.dbts.json`) with `tableCount` tables, made by the Rust core from SQL in a core
 * of its own, so opening it reads no SQL.
 */
async function diagramFileWithTables(tableCount: number): Promise<ArrayBuffer> {
  const sql = Array.from(
    { length: tableCount },
    (_, index) =>
      `CREATE TABLE table_${index} (id int PRIMARY KEY, name varchar(40) NOT NULL, note text);`,
  ).join("\n");
  const maker = startCoreWorker();
  try {
    await maker.request("open", { bytes: sqlBytes(sql), format: "sql", name: "Large" });
    const { bytes } = await maker.request("serialize", { format: "dbtablesketch" });
    return bytes;
  } finally {
    maker.close();
  }
}

describe("the app's core", () => {
  test("CR-04.12 startCoreWorker starts the Rust core from WebAssembly", async () => {
    const client = startCoreWorker();
    const hello = await client.request("hello", { client_version: "test" });
    client.close();
    expect(hello.core).toBe("rust");
  });

  test("CR-04.11 stats reports the WebAssembly memory of the core, and it grows when a 500-table diagram opens", async () => {
    const client = startCoreWorker();
    await client.request("new", { name: "Empty", dialect: "postgresql" });
    const emptyStats = await client.request("stats", {});
    expect(emptyStats.wasm_memory_bytes).toBeGreaterThan(0);
    expect(emptyStats.wasm_memory_bytes % 65_536).toBe(0);

    await client.request("open", { bytes: await diagramFileWithTables(500) });
    const largeStats = await client.request("stats", {});
    client.close();
    expect(largeStats.tables).toBe(500);
    expect(largeStats.wasm_memory_bytes).toBeGreaterThan(emptyStats.wasm_memory_bytes);
  }, 60_000);

  test("CR-04.11 stats adds the import module's memory once an import has run", async () => {
    const client = startCoreWorker();
    await client.request("new", { name: "Library", dialect: "mysql" });
    const before = await client.request("stats", {});
    await client.request("import.parse", { bytes: sqlBytes(manyTablesSql), format: "sql" });
    const after = await client.request("stats", {});
    client.close();
    // The import worker's whole instance is added: at least the memory it starts with.
    expect(after.wasm_memory_bytes - before.wasm_memory_bytes).toBeGreaterThanOrEqual(65_536);
  }, 60_000);
});

describe("DBML in the WebAssembly core's workers", () => {
  test("a DBML text is read by dbml.wasm beside import.wasm, and SQL is read after it", async () => {
    const client = startCoreWorker();
    await client.request("new", { name: "Library", dialect: "postgresql" });
    const bytesOf = (text: string) => new TextEncoder().encode(text).buffer;
    await client.request("import.parse", { bytes: bytesOf("CREATE TABLE shelves (id int);") });
    const before = await client.request("stats", {});
    const dbml = await client.request("import.parse", {
      bytes: bytesOf("Table authors {\n  id int [pk]\n  name text\n}\n"),
    });
    expect(dbml).toMatchObject({
      format: "dbml",
      dialect: "postgresql",
      stats: { tables: 1, columns: 2 },
    });
    const after = await client.request("stats", {});
    // The second module's memory is counted too (CR-04.11).
    expect(after.wasm_memory_bytes - before.wasm_memory_bytes).toBeGreaterThanOrEqual(65_536);
    const sql = await client.request("import.parse", {
      bytes: bytesOf("CREATE TABLE books (id int);"),
    });
    client.close();
    expect(sql.format).toBe("sql");
  }, 60_000);

  test("IM-09.7 PG-09.1 a DBML text opens as a new diagram with the name given, and a broken one is refused at its place", async () => {
    const client = startCoreWorker();
    const bytesOf = (text: string) => new TextEncoder().encode(text).buffer;
    await client.request("open", {
      bytes: bytesOf("Table authors {\n  id int [pk]\n}\n\nTable books {\n  id int [pk]\n}\n"),
      name: "library",
    });
    expect(await client.request("diagram.summary", {})).toMatchObject({
      name: "library",
      tables: 2,
    });
    await expect(
      client.request("open", { bytes: bytesOf("Table authors {\n  id int [pk\n}\n") }),
    ).rejects.toThrow(/^Line \d+, column \d+: /);
    client.close();
  }, 60_000);
});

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

describe("exports in the WebAssembly core's workers", () => {
  test("EX-02.1 an edit made while a SQL export waits is not in the file, and is in the next one", async () => {
    const client = new CoreClient(startWasmCoreWorkers());
    await client.request("open", {
      bytes: sqlBytes("CREATE TABLE books (id int);"),
      format: "sql",
      name: "Library",
    });
    const sqlOf = async () => {
      const { bytes } = await client.request("export", {
        format: "sql",
        scope: "all",
        options: {},
      });
      return new TextDecoder().decode(bytes);
    };
    const { matches } = await client.request("search", { query: "books", limit: 1 });
    // Sent before the import worker has `export.wasm`, so the export waits while the table changes.
    const [waited] = await Promise.all([
      sqlOf(),
      client.request("apply", {
        label: "Rename",
        merge_key: null,
        ops: [{ op: "table.update", id: matches[0]!.table_id, set: { name: "volumes" } }],
      }),
    ]);
    const next = await sqlOf();
    client.close();
    expect(waited).toContain("CREATE TABLE `books`");
    expect(next).toContain("CREATE TABLE `volumes`");
  }, 60_000);

  test("EX-03.1 a Laravel export asked for while an import is read is answered, and so is the import", async () => {
    const client = new CoreClient(startWasmCoreWorkers());
    await client.request("new", { name: "Library", dialect: "mysql" });
    const [parsed, exported] = await Promise.all([
      client.request("import.parse", { bytes: sqlBytes(manyTablesSql), format: "sql" }),
      client.request("export", { format: "laravel", scope: "all", options: {} }),
    ]);
    client.close();
    expect(parsed.stats.tables).toBe(3000);
    expect(exported.filename).toBe("Library-laravel-migrations.zip");
    expect(exported.mime).toBe("application/zip");
  }, 60_000);
});
