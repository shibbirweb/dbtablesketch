// The conformance suite against the native Rust core (CR-03.3, decision D1 of the
// rust-core-editing plan): the same checks the TypeScript core passes, through the harness binary.
// A check is skipped while the core does not report its capabilities; the core now reports every
// one, so none may be skipped. Every check must pass, and passing-checks.txt lists them, a list
// that only grows.
//
//     cargo build -p dbtablesketch-core-harness --profile conformance --locked
//     DBTABLESKETCH_CORE_HARNESS=target/conformance/dbtablesketch-core-harness \
//       bun test crates/dbtablesketch-core-harness/tests/
import { expect, test } from "bun:test";

import { runConformance } from "../../../packages/core-protocol/conformance/harness";
import { processTransport } from "./process-transport";

const harnessBinary = process.env.DBTABLESKETCH_CORE_HARNESS;
const passingChecksFile = new URL("../passing-checks.txt", import.meta.url);

/** The check names in passing-checks.txt, one per line. */
async function listedPassingChecks(): Promise<string[]> {
  const text = await Bun.file(passingChecksFile).text();
  return text.split("\n").filter((line) => line.trim() !== "");
}

test("CR-03.3 the native Rust core passes every conformance check, none skipped", async () => {
  if (!harnessBinary) {
    throw new Error(
      "Set DBTABLESKETCH_CORE_HARNESS to the harness binary (see crates/dbtablesketch-core-harness/README.md)",
    );
  }
  const results = await runConformance(() => processTransport([harnessBinary]), {
    timeoutMilliseconds: 5000,
  });
  const failed = results.filter((result) => result.status === "failed");
  expect(failed.map((result) => `${result.name}: ${result.problem}`)).toEqual([]);
  const skipped = results.filter((result) => result.status === "skipped");
  expect(skipped.map((result) => `${result.name}: ${result.problem}`)).toEqual([]);

  const passed = new Set(
    results.filter((result) => result.status === "passed").map((result) => result.name),
  );
  const listed = await listedPassingChecks();
  const listedButNotPassing = listed.filter((name) => !passed.has(name));
  expect(listedButNotPassing).toEqual([]);
  const passingButNotListed = [...passed].filter((name) => !listed.includes(name)).sort();
  // Add these to passing-checks.txt (sorted) so they can never fail again unnoticed.
  expect(passingButNotListed).toEqual([]);
  expect(listed).toEqual([...listed].sort());
}, 120_000);
