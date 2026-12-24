// The Rust core from WebAssembly answers `diff` as the app runs it, in its Web Worker, with the
// bytes the shared pairs expect (VH-05.1, packages/core-protocol/fixtures/document-diff/). The
// TypeScript core is held to the same files in ts-core/document-diff-fixtures.test.ts.
// The module comes from `bun run build:wasm`.
import { readdirSync, readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { blogDiagram, encodeDocument } from "@dbtablesketch/core-protocol/conformance";
import { expect, test } from "vitest";

import { startWasmCoreWorkers } from "./start-core-worker";
import { CoreClient } from "./core-client";

const fixturesFolder = new URL(
  "../../../../../packages/core-protocol/fixtures/document-diff/",
  import.meta.url,
);

const caseNames = readdirSync(fixturesFolder)
  .filter((fileName) => fileName.endsWith(".diff.json"))
  .map((fileName) => fileName.slice(0, -".diff.json".length))
  .sort();

function fileBytes(fileName: string): ArrayBuffer {
  return new Uint8Array(readFileSync(new URL(fileName, fixturesFolder))).buffer;
}

/** The value as JSON text with every object's keys sorted: the cores order keys differently. */
function textWithSortedKeys(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner !== null && typeof inner === "object" && !Array.isArray(inner)
      ? Object.fromEntries(
          Object.entries(inner).sort(([first], [second]) => (first < second ? -1 : 1)),
        )
      : inner,
  );
}

test("VH-05.1 the WebAssembly core gives every pair's expected difference, byte for byte", async () => {
  const client = new CoreClient(startWasmCoreWorkers());
  expect(caseNames.length).toBeGreaterThanOrEqual(8);
  for (const caseName of caseNames) {
    const answer = await client.request("diff", {
      base: fileBytes(`${caseName}.base.dbts.json`),
      other: fileBytes(`${caseName}.other.dbts.json`),
    });
    const expected = JSON.parse(new TextDecoder().decode(fileBytes(`${caseName}.diff.json`)));
    expect(textWithSortedKeys(answer), caseName).toBe(textWithSortedKeys(expected));
  }
  client.close();
}, 30_000);

/** The blog's users table 2,000 times, each table and column with an id of its own. */
function largeDocument(columnName: string): Diagram {
  const document = blogDiagram();
  const users = document.schema.tables[0]!;
  const place = document.layout.tables["t-users"]!;
  for (let number = 0; number < 2000; number += 1) {
    const id = `table-${number}`;
    document.schema.tables.push({
      ...users,
      id,
      name: `table_${number}`,
      columns: Array.from({ length: 11 }, (_, index) => ({
        ...users.columns[1]!,
        id: `${id}-column-${index}`,
        name: index === 10 ? columnName : `column_${index}`,
      })),
    });
    document.layout.tables[id] = place;
  }
  return document;
}

test("VH-05.1 two documents of 2,000 tables are compared in time", async () => {
  const client = new CoreClient(startWasmCoreWorkers());
  await client.request("hello", { client_version: "test" });
  const base = encodeDocument(largeDocument("before"));
  const other = encodeDocument(largeDocument("after"));
  const started = performance.now();
  const answer = await client.request("diff", { base, other });
  const milliseconds = performance.now() - started;
  client.close();
  // Each table and its renamed column.
  expect(answer.changed).toHaveLength(4000);
  // Under a second on a laptop; the limit leaves room for a slow runner, not for a comparison
  // that looks through every table for every table.
  expect(milliseconds).toBeLessThan(5000);
}, 30_000);
