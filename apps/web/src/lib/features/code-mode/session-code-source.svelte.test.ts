// The code editor's text and a core session together, through the real modules in their workers:
// nothing typed is left out of a save, an export or an undo.
import { ChangeSet } from "@codemirror/state";
import { afterEach, describe, expect, test, vi } from "vitest";

import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { CodeSync } from "./code-sync.svelte.ts";
import { sessionCodeSource } from "./session-code-source.ts";

const shop = "// The shop\nTable shops {\n  id int [pk]\n}\n";
const sessions: CoreSession[] = [];

async function shopWithCode() {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.create("Shop", "postgresql");
  const sync = new CodeSync(sessionCodeSource(session));
  session.codeWriter = sync;
  await sync.start();
  const type = (from: number, insert: string, to = from) =>
    sync.type(ChangeSet.of({ from, to, insert }, sync.text().length, "\n"));
  type(0, shop);
  await sync.whenSent();
  return { session, sync, type };
}

const savedText = (bytes: ArrayBuffer) =>
  (JSON.parse(new TextDecoder().decode(bytes)) as { dbml_text: string }).dbml_text;

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

describe("typed code and the core session", () => {
  test("CM-03.7 a save within the pause has what was typed, byte for byte", async () => {
    const { session, type } = await shopWithCode();
    await session.serialize();
    expect(session.isDirty).toBe(false);
    type(0, "// 🛒  spaced\n\n\n");
    expect(session.isDirty).toBe(true);
    expect(savedText(await session.serialize())).toBe(`// 🛒  spaced\n\n\n${shop}`);
    expect(session.isDirty).toBe(false);
  }, 60_000);

  test("CM-03.5 an undo outside the editor takes back what was just typed, and the text follows", async () => {
    const { session, sync, type } = await shopWithCode();
    type(shop.length, "\nTable carts {\n  id int\n}\n");
    expect(session.hasPendingEdits()).toBe(true);
    await session.undo();
    expect(session.counts.tables).toBe(1);
    await vi.waitFor(() => expect(sync.text()).toBe(shop), 20_000);
  }, 60_000);

  test("CM-04.6 a canvas edit within the pause loses neither", async () => {
    const { session, sync, type } = await shopWithCode();
    const matches = await session.search("shops", 1);
    type(shop.indexOf("\n}"), "\n  name text");
    await session.apply("Rename table", [
      { op: "table.update", id: matches[0]!.id, set: { name: "stores" } },
    ]);
    const both = "// The shop\nTable stores {\n  id int [pk]\n  name text\n}\n";
    await vi.waitFor(() => expect(sync.text()).toBe(both), 20_000);
    expect(savedText(await session.serialize())).toBe(both);
    expect(session.counts).toMatchObject({ tables: 1, columns: 2 });
  }, 60_000);

  test("CM-05.5 a text with an error is saved as typed with the last good schema, and opens so again", async () => {
    const { session, sync, type } = await shopWithCode();
    const end = shop.lastIndexOf("}");
    type(end, "  name text\n", end + 1);
    const broken = `${shop.slice(0, end)}  name text\n\n`;
    const bytes = await session.serialize();
    expect(savedText(bytes)).toBe(broken);
    expect(sync.errorCount).toBeGreaterThan(0);
    expect(session.counts.columns).toBe(1);

    const rewritten = vi.fn();
    session.listenToCode({ onEdits: () => {}, onDiagnostics: () => {}, onRewritten: rewritten });
    sync.forget();
    await session.open(bytes);
    await sync.start();
    expect(sync.text()).toBe(broken);
    expect(sync.errorCount).toBeGreaterThan(0);
    expect(session.counts.columns).toBe(1);
    expect(rewritten).not.toHaveBeenCalled();
    type(broken.length - 1, "}");
    await sync.whenSent();
    await vi.waitFor(() => expect(session.counts.columns).toBe(2), 20_000);
    expect(sync.errorCount).toBe(0);
  }, 60_000);

  test("CM-03.8 a Project block names the diagram, and another database type is only a notice", async () => {
    const { session, sync, type } = await shopWithCode();
    type(0, "Project corner_shop {\n  database_type: 'MySQL'\n  Note: 'Small'\n}\n");
    await sync.whenSent();
    await vi.waitFor(() => expect(session.diagramName).toBe("corner_shop"), 20_000);
    expect(session.dialect).toBe("postgresql");
    expect(sync.errorCount).toBe(0);
    expect(sync.diagnostics.map(({ severity, message }) => ({ severity, message }))).toEqual([
      {
        severity: "notice",
        message: expect.stringContaining("Change the dialect in Diagram settings.") as string,
      },
    ]);
  }, 60_000);
});
