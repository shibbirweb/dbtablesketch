// The shared diagram's client on a fake `fetch`.
import { expect, test } from "vitest";

import { SharingClient } from "./sharing-client.ts";

const messages = { unreachable: "No answer.", unexpectedAnswer: "Not understood." };
const shareId = "Zm9vYmFyYmF6cXV4MTIzNA";

type SentRequest = { path: string; method: string; ifNoneMatch: string | null };

function clientAnswering(answer: () => Response | Promise<Response>) {
  const sent: SentRequest[] = [];
  const fetchFunction = (async (path: RequestInfo | URL, init?: RequestInit) => {
    sent.push({
      path: String(path),
      method: init?.method ?? "GET",
      ifNoneMatch: new Headers(init?.headers).get("If-None-Match"),
    });
    return answer();
  }) as typeof fetch;
  return { client: new SharingClient(messages, fetchFunction), sent };
}

const notFound = () =>
  Response.json({ error: { code: "not_found", message: "Nothing here." } }, { status: 404 });

test("SH-03.6 the first request has no tag, and the answer has the document and its tag", async () => {
  const document = { id: "shop", name: "Shop" };
  const { client, sent } = clientAnswering(() =>
    Response.json({ revision: 3, updated_at: "", document }, { headers: { ETag: 'W/"3"' } }),
  );
  const answer = await client.readSharedDiagram(shareId, null);
  expect(sent).toEqual([{ path: `/api/shared/${shareId}`, method: "GET", ifNoneMatch: null }]);
  if (answer.kind !== "diagram") {
    throw new Error(`answered ${answer.kind}`);
  }
  expect(answer).toMatchObject({ entityTag: 'W/"3"', diagramId: "shop" });
  expect(JSON.parse(new TextDecoder().decode(answer.bytes))).toEqual(document);
});

test("SH-03.6 the tag held is sent back, and 304 says nothing changed", async () => {
  const { client, sent } = clientAnswering(() => new Response(null, { status: 304 }));
  expect(await client.readSharedDiagram(shareId, 'W/"3"')).toEqual({ kind: "unchanged" });
  expect(sent[0]?.ifNoneMatch).toBe('W/"3"');
});

test("SH-03.7 the server's not_found says the diagram is not shared, another 404 does not", async () => {
  expect(await clientAnswering(notFound).client.readSharedDiagram(shareId, null)).toEqual({
    kind: "not_shared",
  });
  const proxyPage = clientAnswering(() => new Response("<h1>404</h1>", { status: 404 })).client;
  await expect(proxyPage.readSharedDiagram(shareId, null)).rejects.toThrow("Not understood.");
});

test("DC-01.4 DC-06.2 the owner's docs ask for the diagram itself, with the tag they hold", async () => {
  const { client, sent } = clientAnswering(() => new Response(null, { status: 304 }));
  expect(await client.readOwnDiagram("a shop", 'W/"3"')).toEqual({ kind: "unchanged" });
  expect(sent).toEqual([{ path: "/api/diagrams/a%20shop", method: "GET", ifNoneMatch: 'W/"3"' }]);
  expect(await clientAnswering(notFound).client.readOwnDiagram("shop", null)).toEqual({
    kind: "not_shared",
  });
});

test.each([
  ["no answer", () => Promise.reject(new TypeError("Failed to fetch")), "No answer."],
  ["a server error", () => Response.json({}, { status: 500 }), "Not understood."],
  ["an answer without a document", () => Response.json({ revision: 1 }), "Not understood."],
  ["an answer that is null", () => Response.json(null), "Not understood."],
])("SH-03.6 %s is a failure, not an answer", async (_name, answer, message) => {
  await expect(clientAnswering(answer).client.readSharedDiagram(shareId, null)).rejects.toThrow(
    message,
  );
});

test("VH-06.1 the versions have a name and a date, and nothing of the owner's", async () => {
  const { client, sent } = clientAnswering(() =>
    Response.json([
      { version_id: "v2", name: "Second", created_at: "2026-12-24T10:00:00Z", note: "Private" },
    ]),
  );
  expect(await client.listVersions(shareId)).toEqual([
    {
      id: "v2",
      name: "Second",
      note: "",
      taggedAt: "2026-12-24T10:00:00Z",
      revision: null,
      author: null,
    },
  ]);
  expect(sent[0]?.path).toBe(`/api/shared/${shareId}/versions`);
});

test("VH-06.3 a version comes with its document, from its own place in the path", async () => {
  const document = { id: "shop", name: "Shop" };
  const { client, sent } = clientAnswering(() =>
    Response.json({
      version_id: "v1",
      name: "First",
      created_at: "2026-12-23T10:00:00Z",
      document,
    }),
  );
  const version = await client.readVersion(shareId, "v/1");
  expect(sent[0]?.path).toBe(`/api/shared/${shareId}/versions/v%2F1`);
  expect(version?.summary).toMatchObject({ id: "v1", name: "First", note: "", author: null });
  expect(JSON.parse(new TextDecoder().decode(version?.bytes))).toEqual(document);
});

test("VH-06.1 VH-06.3 not_found is null, and any other wrong answer a failure", async () => {
  const gone = clientAnswering(notFound).client;
  expect(await gone.listVersions(shareId)).toBeNull();
  expect(await gone.readVersion(shareId, "v1")).toBeNull();
  for (const answer of [
    () => Response.json({ name: "First" }),
    () => Response.json([{ name: "First" }]),
    () => new Response("<h1>404</h1>", { status: 404 }),
    () => Response.json([], { status: 500 }),
  ]) {
    const { client } = clientAnswering(answer);
    await expect(client.listVersions(shareId)).rejects.toThrow("Not understood.");
    await expect(client.readVersion(shareId, "v1")).rejects.toThrow("Not understood.");
  }
});

test("a share id from the address stays inside its place in the path", async () => {
  const { client, sent } = clientAnswering(notFound);
  await client.readSharedDiagram("a/../b?c", null);
  expect(sent[0]?.path).toBe("/api/shared/a%2F..%2Fb%3Fc");
});

test("SH-01.6 only an answer that opens the diagram makes it the visitor's own", async () => {
  const owner = clientAnswering(() => new Response(null, { status: 200 }));
  expect(await owner.client.isOwnDiagram("shop")).toBe(true);
  expect(owner.sent).toEqual([{ path: "/api/diagrams/shop", method: "HEAD", ifNoneMatch: null }]);
  for (const status of [401, 404, 500]) {
    const visitor = clientAnswering(() => new Response(null, { status }));
    expect(await visitor.client.isOwnDiagram("shop")).toBe(false);
  }
  const offline = clientAnswering(() => Promise.reject(new TypeError("Failed to fetch")));
  expect(await offline.client.isOwnDiagram("shop")).toBe(false);
});
