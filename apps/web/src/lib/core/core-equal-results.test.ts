// The TypeScript core and the Rust core from WebAssembly give equal results (CR-04.4): the same
// requests to both, each in its own Web Worker as the app runs them, on the valid file format
// fixtures. The TypeScript core is the reference (as in CR-03). The modules come from
// `bun run build:wasm` (wasm-modules/, built once in CI by the wasm job).
import { afterEach, describe, expect, test } from "vitest";

import type { RequestPayload } from "@dbtablesketch/core-protocol";
import newerBlogFile from "../../../../../packages/file-format/fixtures/newer/blog-version-9.dbts.json?raw";
import blogFile from "../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import everyFieldFile from "../../../../../packages/file-format/fixtures/valid/every-field.dbts.json?raw";

import laravelHardCasesFile from "../../../../../packages/core-protocol/fixtures/export-files/diagrams/laravel-hard-cases-postgresql.dbts.json?raw";
import onlineShopFile from "../../../../../packages/core-protocol/fixtures/online-shop/mysql.dbts.json?raw";

import { CoreClient, CoreRequestError } from "./core-client";
import { startWasmCoreWorkers } from "./start-core-worker";
import { workerTransport } from "./worker-transport";

/** Both cores, each in its own worker. */
type BothCores = { typescript: CoreClient; wasm: CoreClient };

const openClients: CoreClient[] = [];

function keepOpen(client: CoreClient): CoreClient {
  openClients.push(client);
  return client;
}

/** Both cores with the same diagram open. */
async function bothCoresWith(diagramFile: string): Promise<BothCores> {
  const cores: BothCores = {
    typescript: keepOpen(
      new CoreClient(
        workerTransport(
          new Worker(new URL("./core-worker.ts", import.meta.url), { type: "module" }),
        ),
      ),
    ),
    // With its import worker, as the app starts it.
    wasm: keepOpen(new CoreClient(startWasmCoreWorkers())),
  };
  for (const client of Object.values(cores)) {
    await client.request("open", {
      bytes: new TextEncoder().encode(diagramFile).buffer as ArrayBuffer,
    });
  }
  return cores;
}

afterEach(() => {
  for (const client of openClients.splice(0)) {
    client.close();
  }
});

const decoder = new TextDecoder();

/**
 * The searches each fixture is checked with: a table, a qualified column, a column, letters in
 * order, a part of a name and a common name cut by the limit. Search reads names only; each
 * column match carries its type (`column_type`), so the types are compared too.
 */
const searchesByFixture: Record<string, RequestPayload<"search">[]> = {
  blog: [
    { query: "users", limit: 50 },
    { query: "users.email", limit: 50, match: "qualified" },
    { query: "email", limit: 50 },
    { query: "usr", limit: 50 },
    { query: "post", limit: 50, match: "contains" },
    { query: "id", limit: 3 },
  ],
  "every-field": [
    { query: "orders", limit: 50 },
    { query: "orders.total", limit: 50, match: "qualified" },
    { query: "total", limit: 50 },
    { query: "ordr", limit: 50 },
    { query: "cust", limit: 50, match: "contains" },
    { query: "id", limit: 50 },
  ],
};

const fixtures = [
  { name: "blog", file: blogFile },
  { name: "every-field", file: everyFieldFile },
] as const;

/** The time in the first migration's name, `2026_12_23_235958`, which both zips are dated with. */
function firstMigrationTime(zipBytes: ArrayBuffer): string | undefined {
  return /migrations\/(\d{4}_\d{2}_\d{2}_\d{6})_/.exec(decoder.decode(zipBytes))?.[1];
}

describe("the TypeScript core and the WebAssembly core", () => {
  for (const { name, file, scope } of [
    { name: "the online shop", file: onlineShopFile, scope: "all" as const },
    { name: "two of its tables", file: onlineShopFile, scope: { ids: ["orders", "order_items"] } },
    { name: "the hard cases", file: laravelHardCasesFile, scope: "all" as const },
  ]) {
    test(`EX-03.1 ${name} as Laravel migrations, written in export.wasm, is the same zip byte for byte`, async () => {
      const cores = await bothCoresWith(file);
      const laravelExport = (client: CoreClient) =>
        client.request("export", { format: "laravel", scope, options: {} });
      // The module is loaded before the exports that are compared.
      await laravelExport(cores.wasm);
      // Each core reads its own clock, so the two are compared once they ran in the same second.
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const [typescriptExport, wasmExport] = await Promise.all([
          laravelExport(cores.typescript),
          laravelExport(cores.wasm),
        ]);
        const time = firstMigrationTime(typescriptExport.bytes);
        expect(time).toBeDefined();
        if (firstMigrationTime(wasmExport.bytes) !== time) {
          continue;
        }
        expect(wasmExport.filename).toBe(typescriptExport.filename);
        expect(wasmExport.mime).toBe("application/zip");
        expect(new Uint8Array(wasmExport.bytes)).toEqual(new Uint8Array(typescriptExport.bytes));
        return;
      }
      throw new Error("The two cores never exported in the same second");
    });
  }

  for (const { name, file, scope } of [
    { name: "the online shop", file: onlineShopFile, scope: "all" as const },
    { name: "two of its tables", file: onlineShopFile, scope: { ids: ["orders", "order_items"] } },
    { name: "the hard cases", file: laravelHardCasesFile, scope: "all" as const },
  ]) {
    test(`EX-04.1 EX-04.2 ${name} as a Laravel Blueprint draft is the same text byte for byte`, async () => {
      const cores = await bothCoresWith(file);
      const [typescriptExport, wasmExport] = await Promise.all(
        [cores.typescript, cores.wasm].map((client) =>
          client.request("export", { format: "laravel_blueprint", scope, options: {} }),
        ),
      );
      expect(wasmExport!.filename).toBe("draft.yaml");
      expect(wasmExport!.mime).toBe("application/yaml");
      const wasmText = decoder.decode(wasmExport!.bytes);
      expect(wasmText).toContain("models:\n");
      expect(wasmText).toBe(decoder.decode(typescriptExport!.bytes));
    });
  }

  test("EX-03.1 a wrong scope fails a Laravel export with the same error", async () => {
    const cores = await bothCoresWith(onlineShopFile);
    const problems = await Promise.all(
      [cores.typescript, cores.wasm].map((client) =>
        client
          .request("export", { format: "laravel", scope: { ids: ["missing"] }, options: {} })
          .catch((error: unknown) => error),
      ),
    );
    expect(problems[1]).toMatchObject({ code: "not_found" });
    expect(problems[1]).toEqual(problems[0]);
  });

  test("EX-01.2 EX-02.1 an export is refused with the same error, by core.wasm or by export.wasm", async () => {
    const cores = await bothCoresWith(onlineShopFile);
    const requests: Record<string, unknown>[] = [
      { scope: "all" },
      { format: "png", scope: 1, options: [] },
      { format: 7, scope: "all" },
      ...["json", "dbml", "sql", "markdown_ai"].flatMap((format) => [
        ...[[], "dialect", 3].map((options) => ({ format, scope: 1, options })),
        ...[null, "everything", {}, { ids: "orders" }, ["orders"], { ids: [] }].map((scope) => ({
          format,
          scope,
        })),
        { format },
        { format, scope: { ids: ["orders", "missing"] } },
        { format, scope: { ids: [12] } },
      ]),
      ...[
        "include_records",
        "include_drop_statements",
        "include_comments",
        "wrap_in_transaction",
      ].map((name) => ({ format: "sql", scope: "all", options: { [name]: "yes" } })),
      { format: "sql", scope: "all", options: { wrap_in_transaction: true } },
    ];
    const problemOf = (client: CoreClient, payload: Record<string, unknown>) =>
      client.request("export", payload as RequestPayload<"export">).then(
        () => "written",
        (error: unknown) => error,
      );
    for (const payload of requests) {
      const typescriptProblem = await problemOf(cores.typescript, payload);
      const wasmProblem = await problemOf(cores.wasm, payload);
      const place = JSON.stringify(payload);
      expect(typescriptProblem, place).toBeInstanceOf(CoreRequestError);
      expect(wasmProblem, place).toEqual(typescriptProblem);
      const { code, message, details } = wasmProblem as CoreRequestError;
      const expected = typescriptProblem as CoreRequestError;
      expect({ code, message, details }, place).toEqual({
        code: expected.code,
        message: expected.message,
        details: expected.details,
      });
    }
  });

  test("EX-02.1 EX-10.1 a read-only diagram of a newer version exports as the same SQL and Markdown", async () => {
    const cores = await bothCoresWith(newerBlogFile);
    for (const format of ["sql", "markdown_ai"] as const) {
      const [typescriptExport, wasmExport] = await Promise.all(
        [cores.typescript, cores.wasm].map((client) =>
          client.request("export", { format, scope: "all", options: {} }),
        ),
      );
      expect(wasmExport!.filename).toBe(typescriptExport!.filename);
      expect(decoder.decode(wasmExport!.bytes)).toBe(decoder.decode(typescriptExport!.bytes));
    }
  });

  for (const fixture of fixtures) {
    test(`CR-04.4 ${fixture.name}.dbts.json opened then serialized gives equal JSON values`, async () => {
      const cores = await bothCoresWith(fixture.file);
      const [typescriptFile, wasmFile] = await Promise.all(
        [cores.typescript, cores.wasm].map(async (client) => {
          const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
          return JSON.parse(decoder.decode(bytes)) as unknown;
        }),
      );
      expect(wasmFile).toEqual(typescriptFile);
    });

    test(`CR-04.4 ${fixture.name}.dbts.json gives equal search results`, async () => {
      const cores = await bothCoresWith(fixture.file);
      for (const search of searchesByFixture[fixture.name] ?? []) {
        const [typescriptResult, wasmResult] = await Promise.all([
          cores.typescript.request("search", search),
          cores.wasm.request("search", search),
        ]);
        expect(typescriptResult.matches.length, search.query).toBeGreaterThan(0);
        expect(wasmResult, search.query).toEqual(typescriptResult);
      }
    });

    test(`CR-04.4 ${fixture.name}.dbts.json gives byte for byte equal PostgreSQL exports`, async () => {
      const cores = await bothCoresWith(fixture.file);
      for (const options of [
        {},
        {
          include_records: true,
          include_drop_statements: true,
          include_comments: true,
          wrap_in_transaction: true,
        },
      ]) {
        const [typescriptExport, wasmExport] = await Promise.all(
          [cores.typescript, cores.wasm].map((client) =>
            client.request("export", { format: "sql", scope: "all", options }),
          ),
        );
        if (!typescriptExport || !wasmExport) {
          throw new Error("Both cores must answer the export");
        }
        expect(typescriptExport.mime).toBe("application/sql");
        expect(decoder.decode(typescriptExport.bytes)).toContain("CREATE TABLE");
        expect(wasmExport.filename).toBe(typescriptExport.filename);
        expect(wasmExport.mime).toBe(typescriptExport.mime);
        expect(new Uint8Array(wasmExport.bytes)).toEqual(new Uint8Array(typescriptExport.bytes));
      }
    });
  }
});
