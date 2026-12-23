// The real editor's import source against the temporary TypeScript core in a real Web Worker.
import { afterEach, describe, expect, test } from "vitest";

import blogFileText from "../../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { createEditorImportSource } from "./editor-import-source.ts";

const importedSql = `CREATE TABLE users (
  id bigint PRIMARY KEY,
  nickname text
);
CREATE TABLE gift_cards (
  id serial PRIMARY KEY,
  code varchar(40) NOT NULL UNIQUE
);
CREATE VIEW recent_users AS SELECT * FROM users;
`;

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

const sessions: CoreSession[] = [];

/** The editor's session with the blog diagram open (tables `users` and `posts`). */
async function openBlogSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.open(bytesOf(blogFileText));
  return session;
}

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

describe("editor import source", () => {
  test("parse reads through the editor's session", async () => {
    const session = await openBlogSession();
    const tablesBefore = session.counts.tables;
    const source = createEditorImportSource(session, { gridStep: 12 });

    const reading = await source.parse(bytesOf(importedSql));

    expect(reading.format).toBe("sql");
    expect(reading.dialect).toBe("postgresql");
    expect(reading.stats.tables).toBe(2);
    expect(reading.skipped).toEqual([
      { line: 9, statement: "CREATE VIEW recent_users AS SELECT * FROM users" },
    ]);
    expect(reading.conflicts).toEqual(["users"]);
    expect(session.counts.tables).toBe(tablesBefore);

    const asMysql = await source.parse(bytesOf(importedSql), "sql", "mysql");
    expect(asMysql.dialect).toBe("mysql");
  });

  test("discard forgets the reading", async () => {
    const session = await openBlogSession();
    const source = createEditorImportSource(session, { gridStep: 12 });
    const reading = await source.parse(bytesOf(importedSql));

    await source.discard(reading.import_id);

    await expect(source.apply(reading.import_id, "keep_both")).rejects.toThrow();
    expect(session.isDirty).toBe(false);
  });

  test("apply applies the reading with the name clash choice", async () => {
    const keepBothSession = await openBlogSession();
    const tablesBefore = keepBothSession.counts.tables;
    const keepBothSource = createEditorImportSource(keepBothSession, { gridStep: 12 });
    const keepBothReading = await keepBothSource.parse(bytesOf(importedSql));

    await keepBothSource.apply(keepBothReading.import_id, "keep_both");

    expect(keepBothSession.counts.tables).toBe(tablesBefore + 2);
    expect(keepBothSession.history.canUndo).toBe(true);
    await keepBothSession.undo();
    expect(keepBothSession.counts.tables).toBe(tablesBefore);

    const overrideSession = await openBlogSession();
    const overrideSource = createEditorImportSource(overrideSession, { gridStep: 12 });
    const overrideReading = await overrideSource.parse(bytesOf(importedSql));

    await overrideSource.apply(overrideReading.import_id, "override");

    expect(overrideSession.counts.tables).toBe(tablesBefore + 1);
  });
});
