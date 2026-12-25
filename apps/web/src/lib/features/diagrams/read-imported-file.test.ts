// Reading an SQL or schema.rb file into a new diagram with the real core in a worker.
import { readDiagramFile } from "@dbtablesketch/file-format";
import type { Diagram } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { readImportedFile } from "./read-imported-file.ts";

const shopSql = [
  "CREATE TABLE `customers` (`id` int NOT NULL AUTO_INCREMENT, PRIMARY KEY (`id`)) ENGINE=InnoDB;",
  "CREATE VIEW `customer_ids` AS SELECT `id` FROM `customers`;",
].join("\n");

const shopSchemaRb = `ActiveRecord::Schema[8.1].define(version: 1) do
  create_table "customers", force: :cascade do |t|
    t.string "email", null: false
  end
end
`;

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function diagramOf(bytes: ArrayBuffer): Diagram {
  const read = readDiagramFile(bytes);
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  return read.diagram;
}

/** Starts a real core session and records whether it was closed. */
function sessionStarter() {
  const started: { isClosed: boolean }[] = [];
  return {
    started,
    async startSession(): Promise<CoreSession> {
      const session = new CoreSession(startCoreWorker());
      await session.start("test");
      const record = { isClosed: false };
      started.push(record);
      const close = session.close.bind(session);
      session.close = () => {
        record.isClosed = true;
        close();
      };
      return session;
    },
  };
}

describe("readImportedFile", () => {
  test("PG-09.1 an SQL file becomes a diagram file named after it, with a new id and no handle", async () => {
    const starter = sessionStarter();
    const read = await readImportedFile(
      { name: "shop.sql", bytes: bytesOf(shopSql), handle: null, stamp: null },
      () => starter.startSession(),
    );
    expect(read.file.name).toBe("shop.dbts.json");
    expect(read.file.handle).toBeNull();
    const diagram = diagramOf(read.file.bytes);
    expect(diagram.id).toBe(read.diagramId);
    expect(diagram.name).toBe("shop");
    expect(diagram.schema.tables.map((table) => table.name)).toEqual(["customers"]);
    expect(starter.started).toEqual([{ isClosed: true }]);

    const readAgain = await readImportedFile(
      { name: "shop.sql", bytes: bytesOf(shopSql), handle: null, stamp: null },
      () => starter.startSession(),
    );
    expect(readAgain.diagramId).not.toBe(read.diagramId);
  });

  test("PG-09.1 an SQL file's skipped statements come back as warnings", async () => {
    const starter = sessionStarter();
    const read = await readImportedFile(
      { name: "shop.sql", bytes: bytesOf(shopSql), handle: null, stamp: null },
      () => starter.startSession(),
    );
    expect(read.warnings).toHaveLength(1);
    expect(read.warnings[0]).toMatch(/^Line 2: skipped CREATE VIEW/);
  });

  test("PG-09.1 a schema.rb becomes a diagram named after it", async () => {
    const starter = sessionStarter();
    const read = await readImportedFile(
      { name: "schema.rb", bytes: bytesOf(shopSchemaRb), handle: null, stamp: null },
      () => starter.startSession(),
    );
    expect(read.file.name).toBe("schema.dbts.json");
    expect(diagramOf(read.file.bytes).schema.tables.map((table) => table.name)).toEqual([
      "customers",
    ]);
  });

  test("PG-09.1 a .rb file that is no schema.rb is refused with what can be opened, and the session closes", async () => {
    const starter = sessionStarter();
    await expect(
      readImportedFile(
        { name: "customer.rb", bytes: bytesOf("class Customer\nend\n"), handle: null, stamp: null },
        () => starter.startSession(),
      ),
    ).rejects.toThrow(
      "Nothing in customer.rb was recognized. Open a .dbts.json diagram, SQL with CREATE TABLE statements, DBML or a Rails schema.rb.",
    );
    expect(starter.started).toEqual([{ isClosed: true }]);
  });
});
