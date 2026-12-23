// The real editor's import source against the temporary TypeScript core in a real Web Worker.
import type { Rect } from "@dbtablesketch/core-protocol";
import { afterEach, describe, expect, test } from "vitest";

import blogFileText from "../../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import emptyFileText from "../../../../../../packages/file-format/fixtures/valid/empty.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";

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

/** The editor's session with a diagram file open: the blog (tables `users` and `posts`). */
async function openSession(fileText = blogFileText): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.open(bytesOf(fileText));
  return session;
}

/** The import source of an editor on this session; `fittedBoxes` gets each fit to view. */
async function importSourceOf(session: CoreSession, fittedBoxes: (Rect | null)[] = []) {
  const index = new DiagramIndex();
  session.onChange((change) => index.applyChange(change));
  await index.load(session);
  return createEditorImportSource({
    session,
    layout: { gridStep: 12 },
    index,
    viewport: { fitTo: (box) => fittedBoxes.push(box) },
  });
}

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

describe("editor import source", () => {
  test("parse reads through the editor's session", async () => {
    const session = await openSession();
    const tablesBefore = session.counts.tables;
    const source = await importSourceOf(session);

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
    const session = await openSession();
    const source = await importSourceOf(session);
    const reading = await source.parse(bytesOf(importedSql));

    await source.discard(reading.import_id);

    await expect(source.apply(reading.import_id, "keep_both")).rejects.toThrow();
    expect(session.isDirty).toBe(false);
  });

  test("apply applies the reading with the name clash choice", async () => {
    const keepBothSession = await openSession();
    const tablesBefore = keepBothSession.counts.tables;
    const keepBothSource = await importSourceOf(keepBothSession);
    const keepBothReading = await keepBothSource.parse(bytesOf(importedSql));

    await keepBothSource.apply(keepBothReading.import_id, "keep_both");

    expect(keepBothSession.counts.tables).toBe(tablesBefore + 2);
    expect(keepBothSession.history.canUndo).toBe(true);
    await keepBothSession.undo();
    expect(keepBothSession.counts.tables).toBe(tablesBefore);

    const overrideSession = await openSession();
    const overrideSource = await importSourceOf(overrideSession);
    const overrideReading = await overrideSource.parse(bytesOf(importedSql));

    await overrideSource.apply(overrideReading.import_id, "override");

    expect(overrideSession.counts.tables).toBe(tablesBefore + 1);
  });

  test("CV-06.2 the view fits an import into an empty diagram, and stays for any other", async () => {
    const importInto = async (fileText: string) => {
      const fittedBoxes: (Rect | null)[] = [];
      const source = await importSourceOf(await openSession(fileText), fittedBoxes);
      const reading = await source.parse(bytesOf(importedSql));
      await source.apply(reading.import_id, "keep_both");
      return fittedBoxes;
    };

    expect(await importInto(blogFileText)).toEqual([]);
    const [fittedBox, ...others] = await importInto(emptyFileText);
    expect(others).toEqual([]);
    expect(fittedBox).toMatchObject({ x: 84, y: 84 });
  });
});
