// The port for tagged versions: one list of tests run on both adapters, BrowserVersions over an
// in-memory IndexedDB and ServerVersions over a small fake of the server's API.
import { readFileSync } from "node:fs";

import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test } from "vitest";

import { openBrowserDatabase, sharedDatabaseConnection } from "./browser-database.ts";
import { BrowserStorage } from "./browser-storage.ts";
import { BrowserVersions } from "./browser-versions.ts";
import { describeDiagramFile } from "./diagram-summary.ts";
import { ServerStorage } from "./server-storage.ts";
import { ServerVersions } from "./server-versions.ts";
import { StorageError, type StorageAdapter } from "./storage-adapter.ts";
import { versionProblems, type VersionStorage } from "./version-storage.ts";

const blogFileText = readFileSync(
  new URL("../../../../../packages/file-format/fixtures/valid/blog.dbts.json", import.meta.url),
  "utf8",
);

/** The blog fixture as another diagram, or as a later save of it under another name. */
function documentText(diagramId: string, diagramName: string): string {
  const document = JSON.parse(blogFileText) as Record<string, unknown>;
  return `${JSON.stringify({ ...document, id: diagramId, name: diagramName }, null, 2)}\n`;
}

function textOf(bytes: ArrayBuffer): string {
  return new TextDecoder().decode(bytes);
}

async function saveDocument(diagrams: StorageAdapter, text: string): Promise<void> {
  const bytes = new TextEncoder().encode(text).buffer as ArrayBuffer;
  const described = describeDiagramFile(bytes);
  await diagrams.save(described.id, bytes, { ...described, savedAt: "2026-12-23T10:00:00.000Z" });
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

/** A clock one minute later on every reading. */
function steppingClock(): () => Date {
  let minutes = 0;
  return () => new Date(Date.UTC(2026, 11, 23, 12, minutes++));
}

type StorageUnderTest = { diagrams: StorageAdapter; versions: VersionStorage };

function browserUnderTest(): StorageUnderTest {
  const databaseFactory = new IDBFactory();
  const database = sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory));
  return {
    diagrams: new BrowserStorage({ database }),
    versions: new BrowserVersions({ database, now: steppingClock() }),
  };
}

function serverUnderTest(): StorageUnderTest {
  const fetchFunction = fakeServer();
  const diagrams = new ServerStorage({ fetchFunction });
  return { diagrams, versions: new ServerVersions({ diagrams, fetchFunction }) };
}

/** Keeps diagrams and versions behind `fetch` with the answers of the server's API. */
function fakeServer(): typeof fetch {
  type FakeVersion = { diagramId: string; document: unknown; fields: Record<string, unknown> };
  const diagrams = new Map<string, { revision: number; document: unknown }>();
  const versions = new Map<string, FakeVersion>();
  const now = steppingClock();
  const answer = (status: number, body: unknown) => Response.json(body, { status });
  const failure = (status: number, code: string, extra = {}) =>
    answer(status, { error: { code, message: code, ...extra } });
  const saved = (status: number, revision: number) =>
    answer(status, { revision, updated_at: "2026-12-23T10:00:00Z" });

  return (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), "http://localhost");
    const [diagramId = "", versionsSegment, versionId] = url.pathname.split("/").slice(3);
    const method = init.method ?? "GET";
    const body: unknown = init.body ? JSON.parse(textOf(init.body as ArrayBuffer)) : undefined;

    if (method === "POST" && diagramId === "") {
      diagrams.set((body as { id: string }).id, { revision: 1, document: body });
      return saved(201, 1);
    }
    const diagram = diagrams.get(diagramId);
    if (!diagram) {
      return failure(404, "not_found");
    }
    if (versionsSegment === undefined) {
      if (method === "PUT") {
        diagrams.set(diagramId, { revision: diagram.revision + 1, document: body });
        return saved(200, diagram.revision + 1);
      }
      if (method === "DELETE") {
        diagrams.delete(diagramId);
        for (const [id, version] of versions) {
          if (version.diagramId === diagramId) {
            versions.delete(id);
          }
        }
        return new Response(null, { status: 204 });
      }
      return answer(200, { ...diagram, updated_at: "2026-12-23T10:00:00Z" });
    }
    if (versionId === undefined) {
      if (method === "GET") {
        const own = [...versions.values()].filter((version) => version.diagramId === diagramId);
        return answer(200, own.map((version) => version.fields).reverse());
      }
      const request = body as { name: string; note: string; revision: number };
      if (versionProblems(request).length > 0) {
        return failure(422, "invalid_version", { fields: [] });
      }
      if (request.revision !== diagram.revision) {
        return failure(409, "revision_conflict", { revision: diagram.revision });
      }
      const fields = {
        version_id: crypto.randomUUID(),
        name: request.name.trim(),
        note: request.note,
        revision: request.revision,
        created_at: now().toISOString(),
        author: "Ada",
      };
      versions.set(fields.version_id, { diagramId, document: diagram.document, fields });
      return answer(201, fields);
    }
    const version = versions.get(versionId);
    if (version?.diagramId !== diagramId) {
      return failure(404, "not_found");
    }
    if (method === "DELETE") {
      versions.delete(versionId);
      return new Response(null, { status: 204 });
    }
    return answer(200, { ...version.fields, document: version.document });
  }) as typeof fetch;
}

describe.each([
  { adapter: "BrowserVersions", createStorage: browserUnderTest },
  { adapter: "ServerVersions", createStorage: serverUnderTest },
])("$adapter", ({ createStorage }) => {
  test("VH-01.4 VH-02.2 tags versions and lists them newest first", async () => {
    const { diagrams, versions } = createStorage();
    await saveDocument(diagrams, documentText("blog", "Blog"));
    expect(await versions.list("blog")).toEqual([]);

    const first = await versions.tag("blog", { name: "  First release ", note: "Sent to Ada\n" });
    const second = await versions.tag("blog", { name: "Second release", note: "" });

    expect(first).toMatchObject({ name: "First release", note: "Sent to Ada\n" });
    expect(second).toMatchObject({ name: "Second release", note: "" });
    expect(await versions.list("blog")).toEqual([second, first]);
  });

  test("VH-03.3 loads the version's summary and its document as tagged", async () => {
    const { diagrams, versions } = createStorage();
    await saveDocument(diagrams, documentText("blog", "Blog"));
    const tagged = await versions.tag("blog", { name: "Before", note: "" });
    await saveDocument(diagrams, documentText("blog", "Blog, edited"));

    const loaded = await versions.load("blog", tagged.id);

    expect(loaded.summary).toEqual(tagged);
    expect(textOf(loaded.bytes)).toBe(documentText("blog", "Blog"));
  });

  test("VH-02.3 removes one version and keeps the diagram and its other versions", async () => {
    const { diagrams, versions } = createStorage();
    await saveDocument(diagrams, documentText("blog", "Blog"));
    const kept = await versions.tag("blog", { name: "Kept", note: "" });
    const removed = await versions.tag("blog", { name: "Removed", note: "" });

    await versions.remove("blog", removed.id);

    expect(await versions.list("blog")).toEqual([kept]);
    expect((await rejection(versions.load("blog", removed.id))).problem).toBe("not_found");
    expect((await rejection(versions.remove("blog", removed.id))).problem).toBe("not_found");
    expect(textOf(await diagrams.load("blog"))).toBe(documentText("blog", "Blog"));
  });

  test("VH-01.4 two versions may have the same name", async () => {
    const { diagrams, versions } = createStorage();
    await saveDocument(diagrams, documentText("blog", "Blog"));
    const first = await versions.tag("blog", { name: "Release", note: "" });
    const second = await versions.tag("blog", { name: "Release", note: "" });

    expect(second.id).not.toBe(first.id);
    expect((await versions.list("blog")).map((version) => version.id)).toEqual([
      second.id,
      first.id,
    ]);
  });

  test("VH-01.3 VH-01.4 refuses a name or note that breaks its rule and tags nothing", async () => {
    const { diagrams, versions } = createStorage();
    await saveDocument(diagrams, documentText("blog", "Blog"));

    for (const version of [
      { name: "   ", note: "" },
      { name: "n".repeat(101), note: "" },
      { name: "Release", note: "n".repeat(2001) },
    ]) {
      expect((await rejection(versions.tag("blog", version))).problem).toBe("failed");
    }
    expect(await versions.list("blog")).toEqual([]);

    await versions.tag("blog", { name: "😀".repeat(100), note: "😀".repeat(2000) });
    expect(await versions.list("blog")).toHaveLength(1);
  });

  test("VH-02.2 VH-03.3 an unknown diagram or version is not_found", async () => {
    const { diagrams, versions } = createStorage();
    await saveDocument(diagrams, documentText("blog", "Blog"));

    for (const request of [
      () => versions.tag("missing", { name: "Release", note: "" }),
      () => versions.list("missing"),
      () => versions.load("missing", "version"),
      () => versions.load("blog", "version"),
      () => versions.remove("blog", "version"),
    ]) {
      expect((await rejection(request())).problem).toBe("not_found");
    }
  });

  test("VH-02.2 VH-03.3 a version of another diagram is not_found and stays", async () => {
    const { diagrams, versions } = createStorage();
    await saveDocument(diagrams, documentText("blog", "Blog"));
    await saveDocument(diagrams, documentText("shop", "Shop"));
    const tagged = await versions.tag("blog", { name: "Release", note: "" });

    expect(await versions.list("shop")).toEqual([]);
    expect((await rejection(versions.load("shop", tagged.id))).problem).toBe("not_found");
    expect((await rejection(versions.remove("shop", tagged.id))).problem).toBe("not_found");
    expect(await versions.list("blog")).toEqual([tagged]);
  });

  test("VH-01.5 20 versions stay as tagged through 50 saves, until the diagram is deleted", async () => {
    const { diagrams, versions } = createStorage();
    const taggedTexts = new Map<string, string>();
    for (let save = 1; save <= 50; save++) {
      const text = documentText("blog", `Blog, save ${save}`);
      await saveDocument(diagrams, text);
      if (save <= 20) {
        const tagged = await versions.tag("blog", { name: `Version ${save}`, note: "" });
        taggedTexts.set(tagged.id, text);
      }
    }

    const listed = await versions.list("blog");
    expect(listed.map((version) => version.name)).toEqual(
      Array.from({ length: 20 }, (_, index) => `Version ${20 - index}`),
    );
    for (const { id } of listed) {
      expect(textOf((await versions.load("blog", id)).bytes)).toBe(taggedTexts.get(id));
    }

    await diagrams.remove("blog");
    expect((await rejection(versions.load("blog", listed[0]!.id))).problem).toBe("not_found");
  });
});

describe("versionProblems", () => {
  test("VH-01.1 names each rule a name and note break", () => {
    expect(versionProblems({ name: ` ${"n".repeat(100)} `, note: "n".repeat(2000) })).toEqual([]);
    expect(versionProblems({ name: " \n", note: "" })).toEqual(["name_required"]);
    expect(versionProblems({ name: "n".repeat(101), note: "n".repeat(2001) })).toEqual([
      "name_too_long",
      "note_too_long",
    ]);
  });
});
