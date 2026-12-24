// The design preview's code through the real modules in their workers: both ways, with what the
// preview cannot hold kept.
import { ChangeSet } from "@codemirror/state";
import { afterEach, describe, expect, test, vi } from "vitest";

import { startCoreWorker } from "#lib/core";
import { CodeSync } from "#lib/features/code-mode/code-sync.svelte.ts";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { PreviewCodeSource } from "./preview-code-source.ts";
import { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { previewSampleFor } from "./preview-samples.ts";

const sources: PreviewCodeSource[] = [];

async function startSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  await session.start("test");
  return session;
}

async function shownCode() {
  const diagram = new PreviewDiagram(previewSampleFor("online-shop"), "Online shop");
  const source = new PreviewCodeSource(diagram, startSession, { gridStep: null });
  sources.push(source);
  const sync = new CodeSync(source);
  await sync.start();
  const type = async (from: number, insert: string, to = from) => {
    sync.type(ChangeSet.of({ from, to, insert }, sync.text().length, "\n"));
    await sync.whenSent();
  };
  return { diagram, source, sync, type };
}

const tableNamed = (diagram: PreviewDiagram, name: string) =>
  diagram.tables.find((table) => table.name === name);

afterEach(() => {
  for (const source of sources.splice(0)) {
    source.stop();
  }
});

describe("the design preview's code", () => {
  test("CM-03.5 typing changes the preview as one undo step and leaves the other tables", async () => {
    const { diagram, sync, type } = await shownCode();
    const before = JSON.stringify(diagram.tables);
    const text = sync.text();
    await type(
      text.length,
      "\n// typed\nTable vouchers {\n  id int [pk]\n  code text\n  owner text[]\n}\n",
    );
    const vouchers = tableNamed(diagram, "vouchers");
    expect(vouchers?.columns.map((column) => column.name)).toEqual(["id", "code", "owner"]);
    expect(JSON.stringify(diagram.tables.filter((table) => table !== vouchers))).toBe(before);
    diagram.undo();
    expect(JSON.stringify(diagram.tables)).toBe(before);
  }, 60_000);

  test("CM-03.5 undoing a typed table and relationship brings the text back as it was", async () => {
    const { diagram, source, sync, type } = await shownCode();
    const before = sync.text();
    await type(
      before.length,
      "Table gift_cards {\n  id int [pk]\n  order_id uuid\n}\nRef: gift_cards.order_id > orders.id\n",
    );
    expect(tableNamed(diagram, "gift_cards")).toBeDefined();
    diagram.undo();
    source.followDiagram();
    await vi.waitFor(() => expect(sync.text()).toBe(before), 20_000);
  }, 60_000);

  test("CM-04.5 a change on the preview changes its lines of the text, comments kept", async () => {
    const { diagram, source, sync, type } = await shownCode();
    await type(0, "// The shop\n");
    const orders = tableNamed(diagram, "orders")!;
    diagram.renameTable(orders.id, "purchases");
    source.followDiagram();
    await vi.waitFor(() => expect(sync.text()).toContain("Table purchases"), 20_000);
    expect(sync.text().startsWith("// The shop\n")).toBe(true);
    diagram.undo();
    source.followDiagram();
    await vi.waitFor(() => expect(sync.text()).toContain("Table orders"), 20_000);
  }, 60_000);

  test("CM-04.6 a rename on the preview while typed text waits loses neither", async () => {
    const { diagram, source, sync } = await shownCode();
    const end = sync.text().length;
    sync.type(ChangeSet.of({ from: end, insert: "\nTable vouchers {\n  id int\n}\n" }, end, "\n"));
    diagram.renameTable(tableNamed(diagram, "orders")!.id, "purchases");
    source.followDiagram();
    await vi.waitFor(() => {
      expect(tableNamed(diagram, "vouchers")).toBeDefined();
      expect(tableNamed(diagram, "purchases")).toBeDefined();
      expect(sync.text()).toContain("Table purchases");
      expect(sync.text()).toContain("Table vouchers");
    }, 20_000);
  }, 60_000);

  test("CM-07.1 CM-07.2 the blocks have the preview's own ids", async () => {
    const { diagram, sync } = await shownCode();
    const orders = tableNamed(diagram, "orders")!;
    const block = await sync.locate({ table: orders.id });
    expect(sync.text().slice(block!.name_from)).toMatch(/^orders /);
    const line = await sync.locate({ position: () => sync.text().indexOf("\nRef") + 1 });
    expect(line!.object!.kind).toBe("relationship");
    expect(diagram.relationships.map(({ id }) => id)).toContain(line!.object!.id);
    expect((await sync.types()).map(({ name }) => name)).toContain("jsonb");
  }, 60_000);

  test("CM-03.8 a Project block names the preview's diagram", async () => {
    const { diagram, type } = await shownCode();
    await type(0, "Project corner_shop {\n  Note: 'Small'\n}\n\n");
    expect(diagram.settings).toMatchObject({ name: "corner_shop", description: "Small" });
  }, 60_000);

  test("a relationship the preview draws no line for stays in the text", async () => {
    const { diagram, source, sync, type } = await shownCode();
    await type(
      sync.text().length,
      "\nTable tags {\n  id int [pk]\n}\nTable posts {\n  id int [pk]\n}\nRef tagged: tags.id <> posts.id\n",
    );
    expect(tableNamed(diagram, "tags")).toBeDefined();
    diagram.renameTable(tableNamed(diagram, "posts")!.id, "articles");
    source.followDiagram();
    await vi.waitFor(
      () => expect(sync.text()).toContain("Ref tagged: tags.id <> articles.id"),
      20_000,
    );
  }, 60_000);
});
