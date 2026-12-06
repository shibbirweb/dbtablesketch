import { describe, expect, test } from "vitest";

import { PROTOCOL_VERSION, type RequestMessage } from "../src/envelope";
import { conformanceChecks } from "./checks";
import { missingPhaseOneCoverage, runConformance } from "./harness";
import { stubCore } from "./stub-core";
import { type CoreHandler, inProcessTransport } from "./transport";

// Broken cores may never answer; a short wait keeps those tests fast.
const shortTimeout = { timeoutMilliseconds: 100 };

describe("conformance harness", () => {
  test("CR-01.2 the harness drives the stub core only through messages, and every check it can run passes", async () => {
    const results = await runConformance(() => inProcessTransport(stubCore));
    expect(results.filter((result) => result.status === "passed").length).toBeGreaterThanOrEqual(5);
    expect(results.filter((result) => result.status === "failed")).toEqual([]);
  });

  test("CR-01.2 the harness catches a core that echoes the wrong id", async () => {
    const coreWithWrongIds: CoreHandler = (message, post) =>
      stubCore({ ...message, id: message.id + 1 }, post);
    const results = await runConformance(() => inProcessTransport(coreWithWrongIds), shortTimeout);
    const ran = results.filter((result) => result.status !== "skipped");
    expect(ran.length).toBeGreaterThanOrEqual(5);
    expect(ran.every((result) => result.status === "failed")).toBe(true);
    expect(ran[0]?.problem).toContain("no response to request 1");
  });

  test("CR-01.2 the harness catches a core that accepts any request", async () => {
    const coreAcceptingEverything: CoreHandler = (message, post) =>
      post({
        v: PROTOCOL_VERSION,
        id: message.id,
        ok: true,
        revision: 0,
        result: {
          core: "stub",
          core_version: "1",
          protocol_version: PROTOCOL_VERSION,
          capabilities: [],
        },
      });
    const failed = (
      await runConformance(() => inProcessTransport(coreAcceptingEverything), shortTimeout)
    )
      .filter((result) => result.status === "failed")
      .map((result) => result.name);
    expect(failed).toEqual([
      "an unknown request type is refused with invalid_request",
      "another protocol version is refused with invalid_request",
    ]);
  });

  test("the in-process transport copies messages like a worker boundary", async () => {
    const seen: RequestMessage[] = [];
    const transport = inProcessTransport((message, post) => {
      seen.push(message);
      stubCore(message, post);
    });
    const payload = { client_version: "x" };
    transport.send({ v: PROTOCOL_VERSION, id: 1, type: "hello", payload });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(seen[0]?.payload).toEqual(payload);
    expect(seen[0]?.payload).not.toBe(payload);
    transport.close();
  });
});

test("CR-05.1 the checks cover every Phase 1 request, operation and error code", () => {
  expect(missingPhaseOneCoverage()).toEqual({ requests: [], operations: [], errors: [] });
  // A check that is taken away shows up as missing.
  const withoutLayout = conformanceChecks.filter(
    (check) => !check.covers.requests?.includes("layout.auto"),
  );
  expect(missingPhaseOneCoverage(withoutLayout).requests).toEqual(["layout.auto"]);
});
