// The playground's table cap (PG-02) in CoreSession, against the TypeScript core in a real worker.
import { afterEach, describe, expect, test, vi } from "vitest";

import type { Operation } from "@dbtablesketch/core-protocol";

import blogFileText from "../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import { newObjectId, startCoreWorker } from "#lib/core";

import { CoreSession } from "./core-session.svelte.ts";
import { TableCap, TableCapError } from "./table-cap.ts";

const users = "01a2291d-7571-7137-9195-a41b879f8eca";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

/** The blog's two tables, `users` and `posts`, open in a session with this cap. */
async function openBlog(
  maximumTables: Promise<number | null> | null,
  saveToAccount?: () => void,
): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  if (maximumTables !== null) {
    session.tableCap = new TableCap(maximumTables, saveToAccount);
  }
  await session.start("test");
  await session.open(bytesOf(blogFileText));
  return session;
}

function addTable(name: string): Operation {
  return { op: "table.add", table: { id: newObjectId(), name }, position: { x: 900, y: 0 } };
}

describe("the playground's table cap", () => {
  test("PG-02.2 a table over the cap is refused, changes nothing and offers Save to account", async () => {
    const saveToAccount = vi.fn();
    const session = await openBlog(Promise.resolve(3), saveToAccount);
    await session.apply("Add table tags", [addTable("tags")]);
    const { revision, history } = session;

    const refusal = await session
      .apply("Add table roles", [addTable("roles")])
      .catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(TableCapError);
    expect((refusal as TableCapError).message).toBe(
      "This instance allows 3 tables per diagram in the playground. Save it to an account to add more.",
    );
    expect((refusal as TableCapError).saveToAccount).toBe(saveToAccount);
    expect(session.counts.tables).toBe(3);
    expect(session.revision).toBe(revision);
    expect(session.history).toEqual(history);
  });

  test("PG-02.2 duplicate and paste are refused whole", async () => {
    const session = await openBlog(Promise.resolve(3));
    const copiedJson = await session.copyObjects((await session.objectIndex()).map(({ id }) => id));
    await expect(
      session.apply("Paste", [
        { op: "objects.paste", json: copiedJson, position: { x: 900, y: 0 } },
      ]),
    ).rejects.toBeInstanceOf(TableCapError);
    expect(session.counts.tables).toBe(2);

    await session.apply("Add table tags", [addTable("tags")]);
    await expect(
      session.apply("Duplicate", [
        { op: "table.duplicate", id: users, new_id: newObjectId(), id_map: {} },
      ]),
    ).rejects.toBeInstanceOf(TableCapError);
    expect(session.counts.tables).toBe(3);
  });

  test("PG-02.2 an import counts what it adds: Override takes the place of tables", async () => {
    const session = await openBlog(Promise.resolve(2));
    const sql = "CREATE TABLE users (id bigint PRIMARY KEY);";
    const reading = await session.parseImport(bytesOf(sql), "sql", "postgresql");

    await expect(session.applyImport(reading.import_id, "keep_both", null)).rejects.toBeInstanceOf(
      TableCapError,
    );
    expect(session.counts.tables).toBe(2);
    await session.applyImport(reading.import_id, "override", null);
    expect(session.counts.tables).toBe(2);
  });

  test("PG-02.2 two quick changes never pass together, also before the cap is known", async () => {
    let answerCap: (maximumTables: number) => void = () => undefined;
    const session = await openBlog(new Promise((resolveCap) => (answerCap = resolveCap)));
    const adding = Promise.allSettled([
      session.apply("Add table tags", [addTable("tags")]),
      session.apply("Add table roles", [addTable("roles")]),
    ]);
    expect(session.hasPendingEdits()).toBe(true);
    answerCap(3);

    expect((await adding).map(({ status }) => status)).toEqual(["fulfilled", "rejected"]);
    expect(session.counts.tables).toBe(3);
  });

  test("PG-02.3 a diagram over the cap opens and takes no more, and undo and redo still work", async () => {
    const session = await openBlog(Promise.resolve(1));
    expect(session.counts.tables).toBe(2);
    await expect(session.requireTableCap()).rejects.toBeInstanceOf(TableCapError);
    await expect(session.apply("Add table tags", [addTable("tags")])).rejects.toBeInstanceOf(
      TableCapError,
    );

    await session.apply("Delete table users", [{ op: "table.delete", id: users }]);
    await session.undo();
    expect(session.counts.tables).toBe(2);
    await session.redo();
    expect(session.counts.tables).toBe(1);
  });

  test("PG-02.3 changes from a link with more tables than the cap are refused", async () => {
    const session = await openBlog(Promise.resolve(1));
    await session.create("From a link", "mysql");
    await expect(
      session.applyPatch("Open link", [addTable("tags"), addTable("roles")], 16),
    ).rejects.toBeInstanceOf(TableCapError);
  });

  test.each([
    ["no cap", () => Promise.resolve(null)],
    ["no answer", () => Promise.reject(new Error("offline"))],
    ["no playground", () => null],
  ])("PG-02.4 with %s every table is added", async (_case, readTableCap) => {
    const session = await openBlog(readTableCap());
    await session.apply("Add tables", [addTable("tags"), addTable("roles")]);
    await session.requireTableCap();
    expect(session.counts.tables).toBe(4);
  });
});
