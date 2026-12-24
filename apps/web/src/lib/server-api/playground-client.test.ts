// The playground's client on a fake `fetch`.
import { afterEach, expect, test, vi } from "vitest";

import { PlaygroundClient } from "./playground-client.ts";

test.each([
  [{ open: true, table_cap: null }, true],
  [{ open: false, table_cap: null }, false],
  [{ open: "yes" }, false],
  [{}, false],
])("PG-01.5 the answer %j reads as open: %s", async (body, isOpen) => {
  const requestedPaths: string[] = [];
  const answerBody = (async (input: RequestInfo | URL) => {
    requestedPaths.push(String(input));
    return new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  const client = new PlaygroundClient({ unreachable: "", unexpectedAnswer: "" }, answerBody);

  expect(await client.readStatus()).toEqual({ isOpen, tableCap: null });
  expect(requestedPaths).toEqual(["/api/playground"]);
});

function clientAnswering(answer: () => Promise<Response>): PlaygroundClient {
  return new PlaygroundClient({ unreachable: "", unexpectedAnswer: "" }, answer as typeof fetch);
}

afterEach(() => {
  vi.useRealTimers();
});

test.each([
  [{ open: true, table_cap: 3 }, 3],
  [{ open: true, table_cap: null }, null],
  [{ open: true, table_cap: "3" }, null],
])("PG-02.1 the answer %j has the table cap %s", async (body, tableCap) => {
  const client = clientAnswering(async () => new Response(JSON.stringify(body)));
  expect(await client.readTableCap()).toBe(tableCap);
});

test("PG-02.2 without an answer, or without one in time, nothing is capped", async () => {
  const failing = clientAnswering(() => Promise.reject(new TypeError("Failed to fetch")));
  expect(await failing.readTableCap()).toBeNull();

  vi.useFakeTimers();
  const waiting = clientAnswering(() => new Promise(() => undefined)).readTableCap();
  await vi.advanceTimersByTimeAsync(3000);
  expect(await waiting).toBeNull();
});
