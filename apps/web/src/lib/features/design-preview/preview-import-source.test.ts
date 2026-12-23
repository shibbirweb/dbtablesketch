import type { Diagram } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import everyFieldFileText from "../../../../../../packages/file-format/fixtures/valid/every-field.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { createPreviewImportSource } from "./preview-import-source.ts";
import { onlineShopSample } from "./sample-schema.ts";

const importedSql = `CREATE TABLE orders (
  id bigint PRIMARY KEY,
  note text
);
CREATE TABLE gift_cards (
  id serial PRIMARY KEY,
  code varchar(40) NOT NULL UNIQUE
);
CREATE VIEW recent_orders AS SELECT * FROM orders;
`;

const previewLayout = { gridStep: 12, areCommentsShown: false };

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

async function startSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  await session.start("0.1.0");
  return session;
}

describe("design preview import source", () => {
  test("IM-03.1 a reading is made on the preview's current diagram, so its name clashes are real", async () => {
    const startedSessions: CoreSession[] = [];
    const startRecordedSession = async () => {
      const session = await startSession();
      startedSessions.push(session);
      return session;
    };
    const diagram = new PreviewDiagram(onlineShopSample());
    const source = createPreviewImportSource(diagram, startRecordedSession, previewLayout);

    const reading = await source.parse(bytesOf(importedSql));

    expect(reading.format).toBe("sql");
    expect(reading.dialect).toBe("postgresql");
    expect(reading.stats.tables).toBe(2);
    expect(reading.skipped).toEqual([
      { line: 9, statement: "CREATE VIEW recent_orders AS SELECT * FROM orders" },
    ]);
    expect(reading.conflicts).toEqual(["orders"]);
    expect(startedSessions[0]?.diagramName).toBe("Design preview");

    await source.discard(reading.import_id);
  });

  test("IM-03.1 Keep both adds the tables under new names, as one undo step", async () => {
    const diagram = new PreviewDiagram(onlineShopSample());
    const tablesBefore = JSON.parse(JSON.stringify(diagram.tables)) as typeof diagram.tables;
    const source = createPreviewImportSource(diagram, startSession, previewLayout);

    const reading = await source.parse(bytesOf(importedSql));
    await source.apply(reading.import_id, "keep_both");

    const names = diagram.tables.map((table) => table.name);
    expect(names.filter((name) => name.startsWith("orders"))).toHaveLength(2);
    expect(names).toContain("gift_cards");
    expect(diagram.tables).toHaveLength(tablesBefore.length + 2);
    const giftCards = diagram.tables.find((table) => table.name === "gift_cards");
    expect(giftCards?.columns.map((column) => [column.name, column.type, column.keyType])).toEqual([
      ["id", "integer", "primary"],
      ["code", "varchar(40)", "unique"],
    ]);

    diagram.undo();
    expect(diagram.tables).toEqual(tablesBefore);
  });

  test("an imported enum column keeps its named enum and values", async () => {
    const diagram = new PreviewDiagram(onlineShopSample());
    const source = createPreviewImportSource(diagram, startSession, previewLayout);

    const reading = await source.parse(
      bytesOf(
        "CREATE TYPE gift_card_state AS ENUM ('active', 'spent'); CREATE TABLE gift_cards (id serial PRIMARY KEY, state gift_card_state);",
      ),
    );
    await source.apply(reading.import_id, "keep_both");

    const giftCardState = diagram.enums.find((namedEnum) => namedEnum.name === "gift_card_state");
    expect(giftCardState?.values).toEqual(["active", "spent"]);
    const state = diagram.tables
      .find((table) => table.name === "gift_cards")
      ?.columns.find((column) => column.name === "state");
    expect(state).toMatchObject({ type: "gift_card_state", enumId: giftCardState?.id });
  });

  test("IM-03.1 Override replaces a clashing table and drops its lines", async () => {
    const diagram = new PreviewDiagram(onlineShopSample());
    const oldOrders = diagram.tables.find((table) => table.name === "orders");
    const source = createPreviewImportSource(diagram, startSession, previewLayout);

    const reading = await source.parse(bytesOf(importedSql));
    await source.apply(reading.import_id, "override");

    const orders = diagram.tables.filter((table) => table.name === "orders");
    expect(orders).toHaveLength(1);
    expect(orders[0]?.id).not.toBe(oldOrders?.id);
    expect(orders[0]?.columns.map((column) => column.name)).toEqual(["id", "note"]);
    expect(
      diagram.relationships.some(
        (relationship) =>
          relationship.fromTableId === oldOrders?.id || relationship.toTableId === oldOrders?.id,
      ),
    ).toBe(false);
  });

  test("IM-11.2 Override of a diagram file replaces a clashing group and gives a clashing enum the file's values", async () => {
    const diagram = new PreviewDiagram(onlineShopSample());
    const group = diagram.groups[0]!;
    const memberIds = diagram.tables
      .filter((table) => table.groupId === group.id)
      .map((table) => table.id);
    const existingEnum = diagram.enums[0]!;
    const groupsBefore = JSON.stringify(diagram.groups);
    const enumsBefore = JSON.stringify(diagram.enums);
    const file = JSON.parse(everyFieldFileText) as Diagram;
    file.schema.groups[0]!.name = group.name;
    file.schema.enums[0]!.name = existingEnum.name;
    file.schema.enums[0]!.schema_id = null;
    file.schema.tables.forEach((table, position) => (table.name = `imported_${position}`));
    const source = createPreviewImportSource(diagram, startSession, previewLayout);

    const reading = await source.parse(bytesOf(JSON.stringify(file)));
    expect(reading.conflicting_groups).toEqual([group.name]);
    expect(reading.conflicting_enums).toEqual([existingEnum.name]);
    await source.apply(reading.import_id, "override");

    const sameName = diagram.groups.filter((candidate) => candidate.name === group.name);
    expect(sameName).toHaveLength(1);
    expect(sameName[0]?.id).not.toBe(group.id);
    expect(memberIds.length).toBeGreaterThan(0);
    for (const memberId of memberIds) {
      expect(diagram.table(memberId)?.groupId).toBeUndefined();
    }
    expect(diagram.enums.find((candidate) => candidate.id === existingEnum.id)?.values).toEqual([
      "pending",
      "shipped",
    ]);

    diagram.undo();
    expect(JSON.stringify(diagram.groups)).toBe(groupsBefore);
    expect(JSON.stringify(diagram.enums)).toBe(enumsBefore);
  });
});
