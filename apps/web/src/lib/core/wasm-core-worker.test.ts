// The Rust core from WebAssembly as the app runs it (CR-04.3): in a real Web Worker
// (wasm-core-worker.ts), reached only through messages, against the whole conformance suite.
// The modules come from `bun run build:wasm` (wasm-modules/, built once in CI by the wasm job).
import { describe, expect, test } from "vitest";

import { conformanceChecks, runConformance } from "@dbtablesketch/core-protocol/conformance";

import { CoreClient } from "./core-client";
import { workerTransport } from "./worker-transport";

function startWasmWorker(): Worker {
  return new Worker(new URL("./wasm-core-worker.ts", import.meta.url), { type: "module" });
}

describe("the WebAssembly core in a Web Worker", () => {
  test("CR-04.3 the worker answers from the Rust core with every capability the conformance suite needs", async () => {
    const client = new CoreClient(workerTransport(startWasmWorker()));
    const hello = await client.request("hello", { client_version: "test" });
    client.close();
    expect(hello.core).toBe("rust");
    const needed = new Set(conformanceChecks.flatMap((check) => check.requires));
    expect([...needed].filter((capability) => !hello.capabilities.includes(capability))).toEqual(
      [],
    );
  });

  test("CR-04.3 the WASM core passes every conformance check in a Web Worker and skips none", async () => {
    const results = await runConformance(() => workerTransport(startWasmWorker()), {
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
    // Every check starts its own worker, which compiles core.wasm: about 4 seconds in all on a
    // laptop, so the timeout leaves room for a slow runner.
  }, 120_000);
});
