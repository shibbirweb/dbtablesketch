// Two large documents are compared in time by the core from WebAssembly, in its Web Worker (VH-05.1).
// A `.timing.test.ts` file runs after every other test and alone (vite.config.ts), so the time it
// measures is its own and not that of the tests beside it.
import type { Diagram } from "@dbtablesketch/core-protocol";
import { blogDiagram, encodeDocument } from "@dbtablesketch/core-protocol/conformance";
import { expect, test } from "vitest";

import { startWasmCoreWorkers } from "./start-core-worker";
import { CoreClient } from "./core-client";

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
