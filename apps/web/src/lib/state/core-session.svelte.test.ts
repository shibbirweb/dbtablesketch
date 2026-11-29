// CoreSession against the temporary TypeScript core in a real Web Worker.
import { afterEach, describe, expect, test } from "vitest";

import blogFileText from "../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import newerBlogFileText from "../../../../../packages/file-format/fixtures/newer/blog-version-2.dbts.json?raw";
import { CoreRequestError, startCoreWorker } from "#lib/core";

import { CoreSession } from "./core-session.svelte.ts";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

const sessions: CoreSession[] = [];

async function startedSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  return session;
}

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

describe("CoreSession", () => {
  test("keeps the core's capabilities from hello", async () => {
    const session = await startedSession();
    expect(session.can("open:dbtablesketch")).toBe(true);
    expect(session.can("open:not-a-format")).toBe(false);
  });

  test("opens file bytes without emptying the caller's buffer, and reads the counts", async () => {
    const session = await startedSession();
    const bytes = bytesOf(blogFileText);
    const blog = JSON.parse(blogFileText) as { id: string; schema: { tables: unknown[] } };

    const opened = await session.open(bytes);

    expect(bytes.byteLength).toBeGreaterThan(0);
    expect(opened.read_only).toBe(false);
    expect(session.documentId).toBe(blog.id);
    expect(session.isReadOnly).toBe(false);
    expect(session.counts.tables).toBe(blog.schema.tables.length);
    expect(session.isDirty).toBe(false);
  });

  test("the diagram's name and dialect follow the core through a rename, undo and redo", async () => {
    const session = await startedSession();
    await session.open(bytesOf(blogFileText));
    expect(session.diagramName).toBe("Blog");
    expect(session.dialect).toBe("postgresql");

    await session.apply("Rename diagram", [
      { op: "diagram.update", set: { name: "Company blog" } },
    ]);
    expect(session.diagramName).toBe("Company blog");

    await session.undo();
    expect(session.diagramName).toBe("Blog");

    await session.redo();
    expect(session.diagramName).toBe("Company blog");
  });

  test("serialize gives the file back byte for byte", async () => {
    const session = await startedSession();
    await session.open(bytesOf(blogFileText));
    expect(new TextDecoder().decode(await session.serialize())).toBe(blogFileText);
  });

  test("a file from a newer format version opens read-only with its warning", async () => {
    const session = await startedSession();
    await session.open(bytesOf(newerBlogFileText));
    expect(session.isReadOnly).toBe(true);
    expect(session.warnings.join(" ")).toContain("read-only");
  });

  test("bytes that are not a diagram are refused with the core's error", async () => {
    const session = await startedSession();
    await expect(session.open(bytesOf("not json"))).rejects.toBeInstanceOf(CoreRequestError);
    expect(session.documentId).toBeNull();
  });

  test("a new diagram starts empty and clean", async () => {
    const session = await startedSession();
    const documentId = await session.create("Shop", "mysql");
    expect(session.documentId).toBe(documentId);
    expect(session.counts).toEqual({ tables: 0, columns: 0, relationships: 0 });
    expect(session.isDirty).toBe(false);
  });
});
