// What ServerVersions sends and how it reads the answers (VH-01.3, VH-02.2, VH-02.3, VH-03.3); the
// tests both adapters share are in version-storage.test.ts.
import { describe, expect, test } from "vitest";

import { ServerVersions } from "./server-versions.ts";
import { StorageError } from "./storage-adapter.ts";

const versionAnswer = {
  version_id: "version-1",
  name: "Release",
  note: "",
  revision: 4,
  created_at: "2026-12-23T12:00:00Z",
  author: "Ada",
};
const versionSummary = {
  id: "version-1",
  name: "Release",
  note: "",
  taggedAt: "2026-12-23T12:00:00Z",
  revision: 4,
  author: "Ada",
};

type RecordedRequest = { address: string; init: RequestInit };

/** Versions of a tab that holds `heldRevision`, on a fetch that gives one answer. */
function versionsAnswering(answer: Response | Error, heldRevision: number | null = 4) {
  const requests: RecordedRequest[] = [];
  const versions = new ServerVersions({
    diagrams: { revisionOf: () => heldRevision },
    messages: { unreachable: "No connection.", unexpectedAnswer: "Odd answer." },
    fetchFunction: (async (input: RequestInfo | URL, init: RequestInit = {}) => {
      requests.push({ address: `${init.method} ${String(input)}`, init });
      if (answer instanceof Error) {
        throw answer;
      }
      return answer;
    }) as typeof fetch,
  });
  return { requests, versions };
}

function failure(status: number, code: string, message: string, extra = {}) {
  return Response.json({ error: { code, message, ...extra } }, { status });
}

async function rejection(promise: Promise<unknown>): Promise<StorageError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(StorageError);
    return error as StorageError;
  }
  throw new Error("Expected the promise to fail");
}

describe("ServerVersions", () => {
  test("VH-01.3 tag sends the name, the note and the revision this tab holds", async () => {
    const { requests, versions } = versionsAnswering(Response.json(versionAnswer, { status: 201 }));

    expect(await versions.tag("blog/1", { name: "Release", note: "" })).toEqual(versionSummary);

    expect(requests.map((request) => request.address)).toEqual([
      "POST /api/diagrams/blog%2F1/versions",
    ]);
    const { body, credentials, headers } = requests[0]!.init;
    expect(JSON.parse(new TextDecoder().decode(body as ArrayBuffer))).toEqual({
      name: "Release",
      note: "",
      revision: 4,
    });
    expect(credentials).toBe("same-origin");
    expect(headers).toMatchObject({ "Content-Type": "application/json" });
  });

  test("VH-01.3 tag sends nothing for a diagram this tab holds no revision of", async () => {
    const { requests, versions } = versionsAnswering(Response.json(versionAnswer), null);
    const error = await rejection(versions.tag("blog", { name: "Release", note: "" }));
    expect(error.problem).toBe("not_found");
    expect(requests).toEqual([]);
  });

  test("VH-01.3 a 409 is the conflict problem with the stored revision", async () => {
    const { versions } = versionsAnswering(
      failure(409, "revision_conflict", "The diagram was changed.", { revision: 7 }),
    );
    const error = await rejection(versions.tag("blog", { name: "Release", note: "" }));
    expect(error.problem).toBe("conflict");
    expect(error.storedRevision).toBe(7);
  });

  test("VH-01.3 a 422 invalid_version fails with the server's message", async () => {
    const { versions } = versionsAnswering(
      failure(422, "invalid_version", "The name needs changes.", { fields: [] }),
    );
    const error = await rejection(versions.tag("blog", { name: "", note: "" }));
    expect(error.problem).toBe("failed");
    expect(error.message).toBe("The name needs changes.");
  });

  test("VH-02.2 a version whose author's account is gone has no author", async () => {
    const { requests, versions } = versionsAnswering(
      Response.json([{ ...versionAnswer, author: null }]),
    );
    expect(await versions.list("blog")).toEqual([{ ...versionSummary, author: null }]);
    expect(requests[0]?.address).toBe("GET /api/diagrams/blog/versions");
  });

  test("VH-02.3 VH-03.3 load and remove ask for one version", async () => {
    const reading = versionsAnswering(
      Response.json({ ...versionAnswer, document: { name: "Blog" } }),
    );
    const loaded = await reading.versions.load("blog", "version-1");
    expect(loaded.summary).toEqual(versionSummary);
    expect(new TextDecoder().decode(loaded.bytes)).toBe('{\n  "name": "Blog"\n}\n');
    expect(reading.requests[0]?.address).toBe("GET /api/diagrams/blog/versions/version-1");

    const removing = versionsAnswering(new Response(null, { status: 204 }));
    await removing.versions.remove("blog", "version-1");
    expect(removing.requests[0]?.address).toBe("DELETE /api/diagrams/blog/versions/version-1");
  });

  test("VH-02.2 VH-03.3 an answer that is not a version fails with the unexpected answer message", async () => {
    const list = versionsAnswering(Response.json({ versions: [] })).versions.list("blog");
    expect((await rejection(list)).message).toBe("Odd answer.");
    const item = versionsAnswering(Response.json([{ name: "Release" }])).versions.list("blog");
    expect((await rejection(item)).message).toBe("Odd answer.");
    // A version without its document.
    const load = versionsAnswering(Response.json(versionAnswer)).versions.load("blog", "version-1");
    expect((await rejection(load)).message).toBe("Odd answer.");
  });

  test("VH-02.2 no answer is the offline problem", async () => {
    const { versions } = versionsAnswering(new TypeError("Failed to fetch"));
    const error = await rejection(versions.list("blog"));
    expect(error.problem).toBe("offline");
    expect(error.message).toBe("No connection.");
  });
});
