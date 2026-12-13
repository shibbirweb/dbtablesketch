// The TypeScript core and the Rust core from WebAssembly give equal results (CR-04.4): the same
// requests to both, each in its own Web Worker as the app runs them, on the valid file format
// fixtures. The TypeScript core is the reference (as in CR-03). The modules come from
// `bun run build:wasm` (wasm-modules/, built once in CI by the wasm job).
import { afterEach, describe, expect, test } from "vitest";

import type { RequestPayload } from "@dbtablesketch/core-protocol";
import blogFile from "../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import everyFieldFile from "../../../../../packages/file-format/fixtures/valid/every-field.dbts.json?raw";

import { CoreClient } from "./core-client";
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

describe("the TypeScript core and the WebAssembly core", () => {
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
