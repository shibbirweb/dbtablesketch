// The playground's client on a fake `fetch`.
import { expect, test } from "vitest";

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

  expect(await client.readStatus()).toEqual({ isOpen });
  expect(requestedPaths).toEqual(["/api/playground"]);
});
