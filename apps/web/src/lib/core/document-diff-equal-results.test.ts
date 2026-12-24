// The Rust core from WebAssembly answers `diff` as the app runs it, in its Web Worker, with the
// bytes the shared pairs expect (VH-05.1, packages/core-protocol/fixtures/document-diff/). The
// TypeScript core is held to the same files in ts-core/document-diff-fixtures.test.ts.
// The module comes from `bun run build:wasm`.
import { readdirSync, readFileSync } from "node:fs";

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
