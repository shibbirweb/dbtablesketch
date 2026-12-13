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
