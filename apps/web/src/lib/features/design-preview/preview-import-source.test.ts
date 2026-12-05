import { describe, expect, test } from "vitest";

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

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

describe("design preview import source", () => {
  test("IM-03.1 a reading is made on the preview's current diagram, so its name clashes are real", async () => {
    const startedSessions: CoreSession[] = [];
    const source = createPreviewImportSource(new PreviewDiagram(onlineShopSample()), async () => {
      const session = new CoreSession(startCoreWorker());
      await session.start("0.1.0");
      startedSessions.push(session);
      return session;
    });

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
});
