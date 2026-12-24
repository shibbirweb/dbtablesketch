// ServerStorage on a fake `fetch` that records each request and answers from a list (SV-06.9).
import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { ServerStorage, thumbnailAddress } from "./server-storage.ts";
import { StorageError } from "./storage-adapter.ts";

const blogFileText = readFileSync(
  new URL("../../../../../packages/file-format/fixtures/valid/blog.dbts.json", import.meta.url),
  "utf8",
);
const blogDocument = JSON.parse(blogFileText) as { id: string; name: string };
const blogId = blogDocument.id;

const storageMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };

type RecordedRequest = { path: string; method: string; init: RequestInit };

/** A fetch that answers each call with the next response and records what it was asked. */
function fakeFetch(responses: Array<Response | Error>) {
  const requests: RecordedRequest[] = [];
  const fetchFunction = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ path: String(input), method: init?.method ?? "GET", init: init ?? {} });
    const next = responses.shift();
    if (next === undefined || next instanceof Error) {
      throw next ?? new Error("no answer left");
    }
    return next;
  }) as typeof fetch;
  const storage = new ServerStorage({ fetchFunction, messages: storageMessages });
  return { requests, storage };
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function errorResponse(status: number, code: string, message: string, extra = {}) {
  return jsonResponse(status, { error: { code, message, ...extra } });
}

function diagramResponse(revision: number) {
  return jsonResponse(200, {
    revision,
    updated_at: "2026-12-16T10:00:00Z",
    document: blogDocument,
  });
}

function savedResponse(status: number, revision: number) {
  return jsonResponse(status, { id: blogId, revision, updated_at: "2026-12-16T10:05:00Z" });
}

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function textOf(bytes: ArrayBuffer): string {
  return new TextDecoder().decode(bytes);
}

async function rejection(promise: Promise<unknown>): Promise<StorageError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(StorageError);
    return error as StorageError;
  }
  throw new Error("expected the promise to reject");
}

describe("ServerStorage", () => {
  test("SV-06.9 a save after load sends base_revision of the loaded revision", async () => {
    const { requests, storage } = fakeFetch([diagramResponse(4), savedResponse(200, 5)]);

    const bytes = await storage.load(blogId);
    await storage.save(blogId, bytes);

    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      `GET /api/diagrams/${blogId}`,
      `PUT /api/diagrams/${blogId}?base_revision=4`,
    ]);
    expect(requests[1]?.init.body).toBe(bytes);
    expect(requests[1]?.init.credentials).toBe("same-origin");
    expect(requests[1]?.init.headers).toMatchObject({ "Content-Type": "application/json" });
    expect(storage.revisionOf(blogId)).toBe(5);
  });

  test("SV-06.9 a second save sends the revision the first save answered", async () => {
    const { requests, storage } = fakeFetch([
      diagramResponse(1),
      savedResponse(200, 2),
      savedResponse(200, 3),
    ]);

    const bytes = await storage.load(blogId);
    await storage.save(blogId, bytes);
    await storage.save(blogId, bytes);

    expect(requests.map((request) => request.path)).toEqual([
      `/api/diagrams/${blogId}`,
      `/api/diagrams/${blogId}?base_revision=1`,
      `/api/diagrams/${blogId}?base_revision=2`,
    ]);
    expect(storage.revisionOf(blogId)).toBe(3);
  });

  test("SV-06.9 a diagram never loaded or saved is created with POST, then saved with PUT", async () => {
    const { requests, storage } = fakeFetch([savedResponse(201, 1), savedResponse(200, 2)]);
    const bytes = bytesOf(blogFileText);

    await storage.save(blogId, bytes);
    await storage.save(blogId, bytes);

    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      "POST /api/diagrams",
      `PUT /api/diagrams/${blogId}?base_revision=1`,
    ]);
  });

  test("SV-06.9 a 409 revision_conflict is the conflict problem and keeps the remembered revision", async () => {
    const { requests, storage } = fakeFetch([
      diagramResponse(3),
      errorResponse(409, "revision_conflict", "The diagram was changed.", { revision: 7 }),
      savedResponse(200, 4),
    ]);

    const bytes = await storage.load(blogId);
    const error = await rejection(storage.save(blogId, bytes));

    expect(error.problem).toBe("conflict");
    expect(error.storedRevision).toBe(7);
    expect(error.message).toBe("The diagram was changed.");
    expect(storage.revisionOf(blogId)).toBe(3);
    // The next save still sends the revision this tab holds: the server keeps the other save.
    await storage.save(blogId, bytes);
    expect(requests[2]?.path).toBe(`/api/diagrams/${blogId}?base_revision=3`);
  });

  test("DM-07.4 a 409 diagram_exists is the exists problem", async () => {
    const { requests, storage } = fakeFetch([
      errorResponse(409, "diagram_exists", "A diagram with this id already exists."),
    ]);

    const error = await rejection(storage.save(blogId, bytesOf(blogFileText)));

    expect(error.problem).toBe("exists");
    expect(error.message).toBe("A diagram with this id already exists.");
    expect(requests.map((request) => request.method)).toEqual(["POST"]);
    // Nothing was created, so the next save is a `POST` again.
    expect(storage.revisionOf(blogId)).toBeNull();
  });

  test("DM-07.4 create sends POST even for a diagram this tab already loaded, so it never saves over it", async () => {
    const { requests, storage } = fakeFetch([
      diagramResponse(3),
      errorResponse(409, "diagram_exists", "A diagram with this id already exists."),
    ]);

    const bytes = await storage.load(blogId);
    const error = await rejection(storage.create(blogId, bytes));

    expect(error.problem).toBe("exists");
    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      `GET /api/diagrams/${blogId}`,
      "POST /api/diagrams",
    ]);
    // The diagram this tab loaded keeps its revision.
    expect(storage.revisionOf(blogId)).toBe(3);
  });

  test("DM-07.4 create remembers the created revision", async () => {
    const { storage } = fakeFetch([savedResponse(201, 1)]);

    await storage.create(blogId, bytesOf(blogFileText));

    expect(storage.revisionOf(blogId)).toBe(1);
  });

  test("SV-06.9 a fetch that throws is the offline problem and keeps the remembered revision", async () => {
    const { storage } = fakeFetch([diagramResponse(2), new TypeError("Failed to fetch")]);

    const bytes = await storage.load(blogId);
    const error = await rejection(storage.save(blogId, bytes));

    expect(error.problem).toBe("offline");
    expect(error.message).toBe(storageMessages.unreachable);
    expect(storage.revisionOf(blogId)).toBe(2);
  });

  test("SV-06.9 a 500 is the failed problem with the server's message", async () => {
    const { storage } = fakeFetch([
      diagramResponse(2),
      errorResponse(500, "internal", "Something went wrong."),
    ]);

    const bytes = await storage.load(blogId);
    const error = await rejection(storage.save(blogId, bytes));

    expect(error.problem).toBe("failed");
    expect(error.message).toBe("Something went wrong.");
  });

  test("SV-05.8 a 413 diagram_too_large is the failed problem with the server's message and keeps the revision", async () => {
    const { requests, storage } = fakeFetch([
      diagramResponse(2),
      errorResponse(413, "diagram_too_large", "This diagram is larger than this server takes."),
      savedResponse(200, 3),
    ]);

    const bytes = await storage.load(blogId);
    const error = await rejection(storage.save(blogId, bytes));

    expect(error.problem).toBe("failed");
    expect(error.message).toBe("This diagram is larger than this server takes.");
    expect(storage.revisionOf(blogId)).toBe(2);
    await storage.save(blogId, bytes);
    expect(requests[2]?.path).toBe(`/api/diagrams/${blogId}?base_revision=2`);
  });

  test("an answer that is not the API's, such as a proxy's page, is the failed problem", async () => {
    const { storage } = fakeFetch([new Response("<html>Bad gateway</html>", { status: 502 })]);

    const error = await rejection(storage.load(blogId));

    expect(error.problem).toBe("failed");
    expect(error.message).toBe(storageMessages.unexpectedAnswer);
  });

  test("load gives the document from the envelope, and a 404 is not_found", async () => {
    const { storage } = fakeFetch([
      diagramResponse(1),
      errorResponse(404, "not_found", "The diagram was not found."),
    ]);

    const bytes = await storage.load(blogId);
    expect(JSON.parse(textOf(bytes))).toEqual(blogDocument);
    expect(textOf(bytes).endsWith("}\n")).toBe(true);

    const error = await rejection(storage.load("0193b8a0-0000-7000-8000-00000000dead"));
    expect(error.problem).toBe("not_found");
  });

  test("list maps the API's items to summaries", async () => {
    const { storage } = fakeFetch([
      jsonResponse(200, [
        {
          id: blogId,
          name: "Blog",
          description: "",
          dialect: "postgresql",
          revision: 3,
          table_count: 3,
          created_at: "2026-12-15T09:00:00Z",
          updated_at: "2026-12-16T10:00:00Z",
          thumbnail_revision: null,
          is_favorite: false,
        },
      ]),
    ]);

    expect(await storage.list()).toEqual([
      {
        id: blogId,
        name: "Blog",
        dialect: "postgresql",
        tableCount: 3,
        savedAt: "2026-12-16T10:00:00Z",
      },
    ]);
    // The list's revision is not the one this tab opened, so it is not remembered.
    expect(storage.revisionOf(blogId)).toBeNull();
  });

  test("DM-01.1 DM-09.3 listDashboard maps every list field for the dashboard's cards in one request", async () => {
    const { requests, storage } = fakeFetch([
      jsonResponse(200, [
        {
          id: blogId,
          name: "Blog",
          description: "Posts and comments",
          dialect: "postgresql",
          revision: 3,
          table_count: 3,
          created_at: "2026-12-15T09:00:00Z",
          updated_at: "2026-12-16T10:00:00Z",
          thumbnail_revision: 2,
          is_favorite: true,
          visibility: "public",
          share_id: "AAAAAAAAAAAAAAAAAAAAAA",
        },
      ]),
    ]);

    expect(await storage.listDashboard()).toEqual([
      {
        id: blogId,
        name: "Blog",
        description: "Posts and comments",
        dialect: "postgresql",
        tableCount: 3,
        editedAt: "2026-12-16T10:00:00Z",
        createdAt: "2026-12-15T09:00:00Z",
        thumbnailRevision: 2,
        isFavorite: true,
        visibility: "public",
        revision: 3,
      },
    ]);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ method: "GET", path: "/api/diagrams" });
  });

  test("listDashboard reads missing or wrong-typed fields as empty", async () => {
    const { storage } = fakeFetch([
      jsonResponse(200, [
        {
          id: blogId,
          name: "Blog",
          description: 7,
          dialect: "mysql",
          table_count: 0,
          updated_at: "2026-12-16T10:00:00Z",
          thumbnail_revision: "2",
          is_favorite: "yes",
          visibility: true,
        },
      ]),
    ]);

    expect(await storage.listDashboard()).toEqual([
      {
        id: blogId,
        name: "Blog",
        description: "",
        dialect: "mysql",
        tableCount: 0,
        editedAt: "2026-12-16T10:00:00Z",
        createdAt: "2026-12-16T10:00:00Z",
        thumbnailRevision: null,
        isFavorite: false,
        visibility: "private",
        revision: 0,
      },
    ]);
  });

  test("listDashboard fails with the unexpected answer when the list is not an array", async () => {
    const { storage } = fakeFetch([jsonResponse(200, { diagrams: [] })]);

    const error = await rejection(storage.listDashboard());

    expect(error).toMatchObject({ problem: "failed", message: "Odd answer." });
  });

  test("DM-10.1 setFavorite sends PUT to star and DELETE to unstar", async () => {
    const { requests, storage } = fakeFetch([
      new Response(null, { status: 204 }),
      new Response(null, { status: 204 }),
    ]);

    await storage.setFavorite(blogId, true);
    await storage.setFavorite(blogId, false);

    expect(requests.map(({ method, path }) => ({ method, path }))).toEqual([
      { method: "PUT", path: `/api/diagrams/${blogId}/favorite` },
      { method: "DELETE", path: `/api/diagrams/${blogId}/favorite` },
    ]);
  });

  test("setFavorite on another user's diagram is the not_found problem", async () => {
    const { storage } = fakeFetch([errorResponse(404, "not_found", "No such diagram.")]);

    const error = await rejection(storage.setFavorite(blogId, true));

    expect(error.problem).toBe("not_found");
  });

  test("SH-02.2 SH-02.4 the access is what the server last said, and private for a new diagram", async () => {
    const publicAccess = { visibility: "public", shareId: "first" };
    const { requests, storage } = fakeFetch([
      jsonResponse(200, {
        revision: 1,
        updated_at: "2026-12-16T10:00:00Z",
        document: blogDocument,
        visibility: "private",
        share_id: null,
      }),
      jsonResponse(200, { visibility: "public", share_id: "first" }),
      savedResponse(200, 2),
      jsonResponse(200, { visibility: "public", share_id: "second" }),
      errorResponse(409, "diagram_private", "The diagram is private."),
      savedResponse(201, 1),
    ]);

    expect(storage.accessOf(blogId)).toBeNull();
    const bytes = await storage.load(blogId);
    expect(storage.accessOf(blogId)).toEqual({ visibility: "private", shareId: null });

    expect(await storage.setVisibility(blogId, "public")).toEqual(publicAccess);
    expect(requests[1]).toMatchObject({
      method: "PUT",
      path: `/api/diagrams/${blogId}/visibility`,
    });
    expect(requests[1]?.init.headers).toMatchObject({ "Content-Type": "application/json" });
    expect(await (requests[1]?.init.body as Blob).text()).toBe('{"visibility":"public"}');
    // This save's answer says nothing about it, and neither request changes the revision.
    expect(storage.revisionOf(blogId)).toBe(1);
    await storage.save(blogId, bytes);
    expect(storage.accessOf(blogId)).toEqual(publicAccess);

    expect(await storage.makeNewLink(blogId)).toEqual({ visibility: "public", shareId: "second" });
    expect(requests[3]).toMatchObject({
      method: "POST",
      path: `/api/diagrams/${blogId}/share-link`,
    });
    const refused = await rejection(storage.makeNewLink(blogId));
    expect(refused).toMatchObject({ serverCode: "diagram_private" });

    await storage.save("copy", bytes);
    expect(storage.accessOf("copy")).toEqual({ visibility: "private", shareId: null });
  });

  test("SH-04.2 a save takes in an access another tab changed, but not over this tab's newer choice", async () => {
    const savedWith = (revision: number, access: object) =>
      jsonResponse(200, { revision, updated_at: "2026-12-16T10:00:00Z", ...access });
    const publicWith = (shareId: string) => ({ visibility: "public", share_id: shareId });
    const { storage } = fakeFetch([
      jsonResponse(200, {
        revision: 1,
        updated_at: "2026-12-16T10:00:00Z",
        document: blogDocument,
        visibility: "private",
        share_id: null,
      }),
      savedWith(2, publicWith("first")),
      savedWith(3, { visibility: "private", share_id: null }),
      savedWith(4, publicWith("outdated")),
      jsonResponse(200, publicWith("chosen here")),
    ]);
    const bytes = await storage.load(blogId);

    await storage.save(blogId, bytes);
    expect(storage.accessOf(blogId)).toEqual({ visibility: "public", shareId: "first" });
    await storage.save(blogId, bytes);
    expect(storage.accessOf(blogId)).toEqual({ visibility: "private", shareId: null });

    const saving = storage.save(blogId, bytes);
    await Promise.all([saving, storage.setVisibility(blogId, "public")]);
    expect(storage.accessOf(blogId)).toEqual({ visibility: "public", shareId: "chosen here" });
  });

  test("SH-04.2 uploadShareImage sends the PNG with its revision, and a newer one stored is fine", async () => {
    const { requests, storage } = fakeFetch([
      new Response(null, { status: 204 }),
      errorResponse(409, "share_image_outdated", "A newer image is stored."),
      errorResponse(409, "diagram_private", "The diagram is private."),
    ]);
    const image = new Blob(["image"], { type: "image/png" });

    await storage.uploadShareImage(blogId, 4, image);
    expect(requests[0]).toMatchObject({
      method: "PUT",
      path: `/api/diagrams/${blogId}/share-image?revision=4`,
    });
    expect(requests[0]?.init.body).toBe(image);
    expect(new Headers(requests[0]?.init.headers).get("Content-Type")).toBe("image/png");
    await expect(storage.uploadShareImage(blogId, 3, image)).resolves.toBeUndefined();
    const refused = await rejection(storage.uploadShareImage(blogId, 4, image));
    expect(refused).toMatchObject({ serverCode: "diagram_private" });
  });

  test("SH-04.2 readPublicDocument leaves what this tab knows as it is, and is null when private", async () => {
    const answerWith = (revision: number, access: object) =>
      jsonResponse(200, {
        revision,
        updated_at: "2026-12-16T10:00:00Z",
        document: blogDocument,
        ...access,
      });
    const publicAccess = { visibility: "public", share_id: "first" };
    const { storage } = fakeFetch([
      answerWith(1, publicAccess),
      answerWith(5, publicAccess),
      answerWith(5, { visibility: "private", share_id: null }),
    ]);

    const loaded = await storage.load(blogId);
    const read = await storage.readPublicDocument(blogId);
    expect(read?.revision).toBe(5);
    expect(textOf(read!.bytes)).toBe(textOf(loaded));
    // The next save still says it is based on revision 1, so a newer one is not saved over.
    expect(storage.revisionOf(blogId)).toBe(1);
    expect(await storage.readPublicDocument(blogId)).toBeNull();
    expect(storage.accessOf(blogId)).toEqual({ visibility: "public", shareId: "first" });
  });

  test("SH-02.2 an answer without a visibility or a public one without a link is refused", async () => {
    const { storage } = fakeFetch([
      jsonResponse(200, {}),
      jsonResponse(200, { visibility: "public", share_id: null }),
    ]);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const error = await rejection(storage.setVisibility(blogId, "public"));
      expect(error.message).toBe(storageMessages.unexpectedAnswer);
    }
    expect(storage.accessOf(blogId)).toBeNull();
  });

  test("DM-01.6 uploadThumbnail sends the WebP with PUT to the revision's thumbnail address", async () => {
    const { requests, storage } = fakeFetch([new Response(null, { status: 204 })]);
    const image = new Blob(["image"], { type: "image/webp" });

    await storage.uploadThumbnail(blogId, 4, image);

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      method: "PUT",
      path: `/api/diagrams/${blogId}/thumbnail?revision=4`,
    });
    expect(requests[0]?.init.body).toBe(image);
    expect(new Headers(requests[0]?.init.headers).get("Content-Type")).toBe("image/webp");
  });

  test("DM-01.6 uploadThumbnail resolves quietly when a newer thumbnail is stored", async () => {
    const { storage } = fakeFetch([
      errorResponse(409, "thumbnail_outdated", "A newer thumbnail is stored."),
    ]);

    await expect(
      storage.uploadThumbnail(blogId, 3, new Blob(["image"], { type: "image/webp" })),
    ).resolves.toBeUndefined();
  });

  test("DM-01.6 uploadThumbnail throws a StorageError for any other failure", async () => {
    const { storage } = fakeFetch([
      errorResponse(413, "payload_too_large", "The thumbnail is too large."),
      new Error("network down"),
    ]);
    const image = new Blob(["image"], { type: "image/webp" });

    const tooLarge = await rejection(storage.uploadThumbnail(blogId, 3, image));
    const offline = await rejection(storage.uploadThumbnail(blogId, 3, image));

    expect(tooLarge).toMatchObject({ problem: "failed", message: "The thumbnail is too large." });
    expect(offline.problem).toBe("offline");
  });

  test("rename loads the document, saves it renamed with the loaded revision", async () => {
    const { requests, storage } = fakeFetch([diagramResponse(6), savedResponse(200, 7)]);

    const renamed = await storage.rename(blogId, "Journal");

    expect(requests[1]?.path).toBe(`/api/diagrams/${blogId}?base_revision=6`);
    const sentDocument = JSON.parse(textOf(requests[1]?.init.body as ArrayBuffer)) as {
      name: string;
    };
    expect(sentDocument.name).toBe("Journal");
    expect(renamed).toMatchObject({ id: blogId, name: "Journal", savedAt: "2026-12-16T10:05:00Z" });
  });

  test("remove sends DELETE and forgets the revision", async () => {
    const { requests, storage } = fakeFetch([
      diagramResponse(2),
      new Response(null, { status: 204 }),
    ]);

    await storage.load(blogId);
    await storage.remove(blogId);

    expect(requests[1]).toMatchObject({ method: "DELETE", path: `/api/diagrams/${blogId}` });
    expect(storage.revisionOf(blogId)).toBeNull();
  });
});

describe("thumbnailAddress", () => {
  test("DM-01.7 puts the thumbnail's revision in the address", () => {
    expect(thumbnailAddress("diagram 1", 3)).toBe("/api/diagrams/diagram%201/thumbnail?revision=3");
  });
});
