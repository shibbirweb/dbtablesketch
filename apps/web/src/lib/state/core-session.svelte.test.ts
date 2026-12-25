// CoreSession against the temporary TypeScript core in a real Web Worker.
import { afterEach, describe, expect, test } from "vitest";

import blogFileText from "../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import newerBlogFileText from "../../../../../packages/file-format/fixtures/newer/blog-version-9.dbts.json?raw";
import { CoreRequestError, newObjectId, startCoreWorker } from "#lib/core";

import { Announcer } from "./announcer.svelte.ts";
import { CoreSession } from "./core-session.svelte.ts";
import { DiagramIndex } from "./diagram-index.svelte.ts";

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

  test("CM-03.6 the joined columns are read once, and again when a relationship changes", async () => {
    const session = await startedSession();
    await session.open(bytesOf(blogFileText));
    const { schema } = JSON.parse(blogFileText) as {
      schema: { tables: { id: string }[]; relationships: { id: string }[] };
    };

    const first = session.joinedColumns();
    expect((await first).map(({ id }) => id).sort()).toEqual(
      schema.relationships.map(({ id }) => id).sort(),
    );

    await session.apply("Rename table", [
      { op: "table.update", id: schema.tables[0]!.id, set: { name: "renamed" } },
    ]);
    expect(session.joinedColumns()).toBe(first);

    const removedId = schema.relationships[0]!.id;
    await session.apply("Delete relationship", [{ op: "relationship.delete", id: removedId }]);
    const withoutRemoved = await session.joinedColumns();
    expect(withoutRemoved.map(({ id }) => id)).not.toContain(removedId);

    await session.undo();
    expect((await session.joinedColumns()).map(({ id }) => id)).toContain(removedId);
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

  test("DC-01.3 the docs read the document without waiting for typed code, and it stays unsaved", async () => {
    const session = await startedSession();
    await session.open(bytesOf(blogFileText));
    await session.apply("Rename diagram", [
      { op: "diagram.update", set: { name: "Company blog" } },
    ]);
    const waits: string[] = [];
    session.codeWriter = {
      isAhead: true,
      sendNow: () => {},
      whenSent: async () => void waits.push("waited"),
    };
    await session.serialize({ markSaved: false, waitsForCode: false });
    expect(waits).toEqual([]);
    await session.serialize({ markSaved: false });
    expect(waits).toEqual(["waited"]);
    session.codeWriter = null;
    expect(session.isDirty).toBe(true);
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

  test("PF-01.1 the light index is asked for once on open and then patched by every change, undo and redo", async () => {
    const client = startCoreWorker();
    const sendRequest = client.request.bind(client);
    let indexRequests = 0;
    client.request = ((type, payload) => {
      if (type === "index.get") {
        indexRequests += 1;
      }
      return sendRequest(type, payload);
    }) as typeof client.request;
    const session = new CoreSession(client);
    sessions.push(session);
    await session.start("test");
    const index = new DiagramIndex();
    session.onChange((change) => index.applyChange(change));

    await session.open(bytesOf(blogFileText));
    await index.load(session);
    const tagsId = newObjectId();
    await session.apply("Add table", [
      { op: "table.add", table: { id: tagsId, name: "tags" }, position: { x: 900, y: 0 } },
    ]);
    await session.apply("Rename table", [
      { op: "table.update", id: tagsId, set: { name: "labels" } },
    ]);
    await session.apply("Move table", [
      { op: "layout.move", moves: [{ id: tagsId, x: 1200, y: 300 }] },
    ]);
    await session.undo();
    await session.redo();

    expect(indexRequests).toBe(1);
    expect(index.get(tagsId)).toMatchObject({ name: "labels", x: 1200, y: 300 });
    const freshEntries = await session.objectIndex();
    expect(index.entries).toEqual(new Map(freshEntries.map((entry) => [entry.id, entry])));
  });
});

describe("CoreSession announcements", () => {
  /** An announcer that keeps every message it is asked to say, in order. */
  class RecordingAnnouncer extends Announcer {
    said: string[] = [];

    override say(message: string): void {
      this.said.push(message);
      super.say(message);
    }
  }

  async function announcingSession(): Promise<{
    session: CoreSession;
    announcer: RecordingAnnouncer;
    tableId: string;
  }> {
    const announcer = new RecordingAnnouncer();
    const session = new CoreSession(startCoreWorker(), announcer);
    sessions.push(session);
    await session.start("test");
    await session.open(bytesOf(blogFileText));
    const tableId = newObjectId();
    await session.apply("Table tags added", [
      { op: "table.add", table: { id: tableId, name: "tags" }, position: { x: 900, y: 0 } },
    ]);
    announcer.said = [];
    return { session, announcer, tableId };
  }

  test("TH-04.3 an applied change is announced by its undo label", async () => {
    const { session, announcer, tableId } = await announcingSession();
    await session.apply("Rename table tags to labels", [
      { op: "table.update", id: tableId, set: { name: "labels" } },
    ]);
    expect(announcer.said).toEqual(["Rename table tags to labels"]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(announcer.message).toBe("Rename table tags to labels");
  });

  test("TH-04.3 a nudge run is announced once", async () => {
    const { session, announcer, tableId } = await announcingSession();
    for (const x of [912, 924, 936]) {
      await session.apply(
        "Move table tags",
        [{ op: "layout.move", moves: [{ id: tableId, x, y: 0 }] }],
        "nudge:1",
      );
    }
    expect(announcer.said).toEqual(["Move table tags"]);
    // A new run says it again, and so does any change between two runs.
    await session.apply(
      "Move table tags",
      [{ op: "layout.move", moves: [{ id: tableId, x: 948, y: 0 }] }],
      "nudge:2",
    );
    await session.apply("Rename table tags to labels", [
      { op: "table.update", id: tableId, set: { name: "labels" } },
    ]);
    await session.apply(
      "Move table labels",
      [{ op: "layout.move", moves: [{ id: tableId, x: 960, y: 0 }] }],
      "nudge:2",
    );
    expect(announcer.said).toEqual([
      "Move table tags",
      "Move table tags",
      "Rename table tags to labels",
      "Move table labels",
    ]);
  });

  test("TH-04.3 undo and redo are announced", async () => {
    const { session, announcer, tableId } = await announcingSession();
    await session.apply("Rename table tags to labels", [
      { op: "table.update", id: tableId, set: { name: "labels" } },
    ]);
    await session.undo();
    await session.redo();
    expect(announcer.said).toEqual([
      "Rename table tags to labels",
      "Undone: Rename table tags to labels",
      "Redone: Rename table tags to labels",
    ]);
  });
});
