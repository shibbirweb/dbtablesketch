// What Create snapshot link answers for each answer of the server (PG-07.3).
import { afterEach, beforeEach, expect, test, vi } from "vitest";

// SvelteKit's paths module is not in the unit test build.
vi.mock("$app/paths", () => ({
  resolve: (route: string, parameters: Record<string, string> = {}) =>
    `/base${route.replace(/\[(\w+)\]/g, (_, name: string) => parameters[name] ?? "")}`,
}));

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { createPlaygroundLinkMaker } from "./playground-link-maker.ts";

beforeEach(() => {
  vi.stubGlobal("location", { origin: "https://example.test" });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function refusedWith(details: { code: string; status: number; retryAfterSeconds?: number }) {
  return createPlaygroundLinkMaker({
    createSnapshot: async () => {
      throw new AuthRequestError({ message: "Said by the server.", ...details });
    },
  }).makeLink(new ArrayBuffer(0));
}

test("PG-07.3 the link names the snapshot's page", async () => {
  const linkMaker = createPlaygroundLinkMaker({ createSnapshot: async () => "snapshot-1" });
  expect(linkMaker.isAskedFirst).toBe(true);
  expect(await linkMaker.makeLink(new ArrayBuffer(0))).toEqual({
    kind: "made",
    link: "https://example.test/base/snapshot/snapshot-1",
  });
});

test.each([
  [1, "1 minute"],
  [60, "1 minute"],
  [61, "2 minutes"],
])("PG-07.3 after too many, %i seconds to wait are said as %s", async (seconds, wait) => {
  const code = "too_many_snapshots";
  expect(await refusedWith({ code, status: 429, retryAfterSeconds: seconds })).toEqual({
    kind: "failed",
    reason: `Too many snapshot links were made from your network. Try again in ${wait}.`,
  });
});

test("PG-07.3 one too large, also for a proxy, is offered as a file", async () => {
  for (const code of ["diagram_too_large", "unexpected_answer"]) {
    expect(await refusedWith({ code, status: 413 })).toEqual({ kind: "too_large" });
  }
});

test("PG-02.3 PG-01.5 every other refusal is said in the server's words", async () => {
  for (const [code, status] of [
    ["table_cap", 422],
    ["playground_closed", 403],
    ["unreachable", 0],
  ] as const) {
    expect(await refusedWith({ code, status })).toEqual({
      kind: "failed",
      reason: "Said by the server.",
    });
  }
});
