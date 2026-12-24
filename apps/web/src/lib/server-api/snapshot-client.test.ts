// The snapshot client on a fake `fetch` that records each request.
import { describe, expect, test } from "vitest";

import { AuthRequestError } from "./server-api-request.ts";
import { SnapshotClient } from "./snapshot-client.ts";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };

function clientAnswering(status: number, body: unknown, headers: Record<string, string> = {}) {
  const requests: { path: string; init: RequestInit }[] = [];
  const fetchFunction = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ path: String(input), init: init ?? {} });
    return new Response(JSON.stringify(body), { status, headers });
  }) as typeof fetch;
  return { requests, client: new SnapshotClient(clientMessages, fetchFunction) };
}

const errorBody = (code: string) => ({ error: { code, message: "Said by the server." } });

describe("the snapshot client", () => {
  test("PG-07.3 creating one sends the document's own bytes and answers the id", async () => {
    const { client, requests } = clientAnswering(201, { snapshot_id: "AAAAAAAAAAAAAAAAAAAAAA" });
    const document = new TextEncoder().encode('{ "id": "shop" }\n').buffer as ArrayBuffer;

    expect(await client.createSnapshot(document)).toBe("AAAAAAAAAAAAAAAAAAAAAA");
    expect(requests).toHaveLength(1);
    expect(requests[0]?.path).toBe("/api/snapshots");
    expect(requests[0]?.init.method).toBe("POST");
    expect(requests[0]?.init.body).toBe(document);
    expect(new Headers(requests[0]?.init.headers).get("Content-Type")).toBe("application/json");
  });

  test("PG-07.3 a refusal keeps its code and how long to wait", async () => {
    const { client } = clientAnswering(429, errorBody("too_many_snapshots"), {
      "Retry-After": "90",
    });

    const refusal = await client.createSnapshot(new ArrayBuffer(0)).catch((error) => error);
    expect(refusal).toBeInstanceOf(AuthRequestError);
    expect(refusal).toMatchObject({ code: "too_many_snapshots", retryAfterSeconds: 90 });
  });

  test("PG-07.5 reading one answers its date and document", async () => {
    const { client, requests } = clientAnswering(200, {
      created_at: "2026-12-25T10:00:00Z",
      document: { id: "shop", name: "Shop" },
    });

    const answer = await client.readSnapshot("a/b");
    expect(requests.map(({ path }) => path)).toEqual(["/api/snapshots/a%2Fb"]);
    expect(answer).toMatchObject({
      kind: "snapshot",
      createdAt: "2026-12-25T10:00:00Z",
      diagramId: "shop",
    });
    const bytes = answer.kind === "snapshot" ? answer.bytes : new ArrayBuffer(0);
    expect(JSON.parse(new TextDecoder().decode(bytes))).toEqual({ id: "shop", name: "Shop" });
  });

  test("PG-05.3 PG-07.5 an expired id and an unknown one are told apart", async () => {
    const expired = clientAnswering(410, errorBody("snapshot_expired"));
    expect(await expired.client.readSnapshot("old")).toEqual({ kind: "expired" });
    const unknown = clientAnswering(404, errorBody("not_found"));
    expect(await unknown.client.readSnapshot("none")).toEqual({ kind: "not_found" });
  });

  test("PG-07.5 any other answer is a failure, not a missing snapshot", async () => {
    // A proxy's 404 has no code of the server's.
    for (const [status, body] of [
      [404, "Not here"],
      [500, errorBody("internal")],
      [200, { created_at: "2026-12-25T10:00:00Z" }],
      [200, null],
    ] as const) {
      const { client } = clientAnswering(status, body);
      await expect(client.readSnapshot("some")).rejects.toThrow(AuthRequestError);
    }
  });
});
