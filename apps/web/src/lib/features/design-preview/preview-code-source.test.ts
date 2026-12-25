// The design preview's code through the real modules in their workers: both ways, with what the
// preview cannot hold kept.
import { ChangeSet } from "@codemirror/state";
import { afterEach, describe, expect, test, vi } from "vitest";

import { startCoreWorker } from "#lib/core";
import { endLabel, relationshipEnds } from "#lib/features/canvas-ui/relationship-ends.ts";
import { CodeSync } from "#lib/features/code-mode/code-sync.svelte.ts";
import { sessionCodeSource } from "#lib/features/code-mode/session-code-source.ts";
import { dbmlLinkOf } from "#lib/features/diagram-links/dbml-link.ts";
import { readDiagramLink } from "#lib/features/diagram-links/diagram-link.ts";
import { importTextIntoNewDiagram } from "#lib/features/diagrams/new-diagram-from-text.ts";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import {
  relationshipForms,
  relationshipFormsCode,
} from "../../../../tests/e2e/relationship-forms.ts";
import { libraryCode, libraryCodeInColumns } from "../../../../tests/e2e/relationship-places.ts";

import { PreviewCodeSource } from "./preview-code-source.ts";
import { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { createPreviewImportSource } from "./preview-import-source.ts";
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

  test("CM-13.4 the other place for relationships moves them, and undo brings the text back", async () => {
    const { diagram, source, sync, type } = await shownCode();
    await type(0, libraryCode, sync.text().length);
    const lines = JSON.stringify(diagram.relationships);
    diagram.applySettings({ ...diagram.settings, codeRelationships: "in_column" });
    source.followDiagram();
    await vi.waitFor(() => expect(sync.text()).toBe(libraryCodeInColumns), 20_000);
    expect(JSON.stringify(diagram.relationships)).toBe(lines);
    diagram.undo();
    expect(diagram.settings.codeRelationships).toBe("separate");
    source.followDiagram();
    await vi.waitFor(() => expect(sync.text()).toBe(libraryCode), 20_000);
  }, 60_000);

  test("CM-13.4 a choice made while an edit of the code is on its way is not lost", async () => {
    const { diagram, source, sync, type } = await shownCode();
    await type(0, libraryCode, sync.text().length);
    const end = sync.text().length;
    sync.type(ChangeSet.of({ from: end, insert: "\nTable shelves {\n  id int\n}\n" }, end, "\n"));
    const sent = sync.whenSent();
    diagram.applySettings({ ...diagram.settings, codeRelationships: "in_column" });
    source.followDiagram();
    await sent;
    await vi.waitFor(() => {
      expect(sync.text()).toContain("mentor_id int [ref: > authors.id]");
      expect(sync.text()).toContain("Table shelves");
      expect(tableNamed(diagram, "shelves")).toBeDefined();
    }, 20_000);
    expect(diagram.settings.codeRelationships).toBe("in_column");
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

  test("CM-12.1 every Ref operator with its optional sides gives the ends it writes", async () => {
    const { diagram, sync, type } = await shownCode();
    await type(0, `${relationshipFormsCode}\n`, sync.text().length);
    expect(diagram.tables).toHaveLength(2);
    const [left] = diagram.tables;
    const drawnEnds = Object.fromEntries(
      diagram.relationships.map((relationship) => {
        const ends = relationshipEnds(
          relationship.kind,
          relationship.fromOptional,
          relationship.toOptional,
        );
        const labels = [endLabel(ends.from), endLabel(ends.to)];
        return [
          relationship.constraintName,
          relationship.fromTableId === left!.id ? labels : labels.reverse(),
        ];
      }),
    );
    expect(drawnEnds).toEqual(
      Object.fromEntries(relationshipForms.map(({ name, ends }) => [name, ends])),
    );
  }, 60_000);

  test("CM-12.2 CM-12.3 a Ref's name and color are the preview's, and its color goes back", async () => {
    const { diagram, source, sync, type } = await shownCode();
    const refLine = "Ref tagged: tags.id <> posts.id [color: #ff00aa]\n";
    await type(
      sync.text().length,
      `\nTable tags {\n  id int [pk]\n}\nTable posts {\n  id int [pk]\n}\n${refLine}`,
    );
    const tagged = () =>
      diagram.relationships.find(({ constraintName }) => constraintName === "tagged")!;
    expect(tagged()).toMatchObject({ kind: "many_to_many", color: "#ff00aa" });
    diagram.renameTable(tableNamed(diagram, "posts")!.id, "articles");
    source.followDiagram();
    await vi.waitFor(
      () => expect(sync.text()).toContain("Ref tagged: tags.id <> articles.id [color: #ff00aa]"),
      20_000,
    );
    diagram.setRelationshipColor(tagged().id, "teal");
    source.followDiagram();
    await vi.waitFor(
      () => expect(sync.text()).toContain("Ref tagged: tags.id <> articles.id [color: #0d9488]"),
      20_000,
    );
    diagram.setRelationshipColor(tagged().id, null);
    source.followDiagram();
    await vi.waitFor(
      () => expect(sync.text()).toMatch(/^Ref tagged: tags\.id <> articles\.id *$/m),
      20_000,
    );
  }, 60_000);

  test("CM-10.1 the DBML file is the code with its comments, and a part of it when asked", async () => {
    const { diagram, source, sync, type } = await shownCode();
    await type(0, "// The whole shop\n");
    const fileText = async (choice: Parameters<PreviewCodeSource["dbmlFile"]>[0]) =>
      new TextDecoder().decode(await source.dbmlFile(choice));
    const nothingChosen = { selectedTableIds: [], groupId: null };
    expect(await fileText({ ...nothingChosen, scope: "diagram" })).toBe(sync.text());
    expect(await source.wholeText()).toBe(sync.text());
    const users = tableNamed(diagram, "users")!;
    const selection = await fileText({
      scope: "selection",
      selectedTableIds: [users.id],
      groupId: null,
    });
    expect(selection.match(/^Table /gm)).toHaveLength(1);
    expect(selection).not.toContain("The whole shop");
    const group = diagram.groups[0]!;
    const members = diagram.tables.filter((table) => table.groupId === group.id);
    const ofGroup = await fileText({ ...nothingChosen, scope: "group", groupId: group.id });
    expect(ofGroup.match(/^Table /gm)).toHaveLength(members.length);
  }, 60_000);

  test("CM-08.2 the formatting of a code leaves the preview's diagram as it is", async () => {
    const { diagram, source, sync, type } = await shownCode();
    const before = JSON.stringify(diagram.tables);
    const text = sync.text();
    const place = text.indexOf("\n  ") + 1;
    await type(place, "      ");
    const { changes } = await source.format(2);
    expect(changes.length).toBeGreaterThan(0);
    sync.type(ChangeSet.of([...changes], sync.text().length, "\n"));
    await sync.whenSent();
    expect(sync.text()).toBe(text);
    expect(JSON.stringify(diagram.tables)).toBe(before);
  }, 60_000);

  test("CM-09.3 imported SQL is in the code, and an undo takes it out again", async () => {
    const { diagram, source, sync, type } = await shownCode();
    await type(sync.text().length, "\n// The end\n");
    const before = sync.text();
    const imports = createPreviewImportSource(diagram, startSession, {
      gridStep: null,
      areCommentsShown: true,
    });
    const sql = "CREATE TABLE gift_cards (id bigint PRIMARY KEY);";
    const bytes = new TextEncoder().encode(sql).buffer as ArrayBuffer;
    const reading = await imports.parse(bytes, "sql", "postgresql");
    await imports.apply(reading.import_id, "keep_both");
    source.followDiagram();
    await vi.waitFor(() => expect(sync.text()).toMatch(/^Table gift_cards /m), 20_000);
    diagram.undo();
    source.followDiagram();
    await vi.waitFor(() => expect(sync.text()).not.toContain("gift_cards"), 20_000);
    // An undo on the preview is a change of its diagram, which can leave a blank line (D51).
    const withoutBlankLines = (text: string) => text.replace(/\n{2,}/g, "\n");
    expect(withoutBlankLines(sync.text())).toBe(withoutBlankLines(before));
  }, 60_000);
});

describe("a DBML link to the preview's diagram", () => {
  test("CM-11.1 it opens as the same code and the same schema", async () => {
    const { source, sync, type } = await shownCode();
    await type(0, "// The shop, 100% & more\n");
    const text = await source.wholeText();
    expect(text).toBe(sync.text());
    const link = readDiagramLink(new URL(dbmlLinkOf(text, "postgresql", "http://localhost/")!))!;
    if (link === "wrong_link") {
      throw new Error("The link cannot be read");
    }
    const session = await startSession();
    try {
      await importTextIntoNewDiagram(
        session,
        {
          diagramName: "Linked",
          bytes: new TextEncoder().encode(link.text).buffer as ArrayBuffer,
          format: "dbml",
        },
        link.dialect,
      );
      const rewritten = vi.fn();
      const linked = new CodeSync(sessionCodeSource(session), { onRewritten: rewritten });
      await linked.start();
      expect(linked.text()).toBe(text);
      expect(rewritten).not.toHaveBeenCalled();
      expect(session.counts.tables).toBe(17);
    } finally {
      session.close();
    }
  }, 60_000);
});
