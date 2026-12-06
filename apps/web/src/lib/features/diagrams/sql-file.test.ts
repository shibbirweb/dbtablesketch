// Reading an SQL file into a new diagram with the real core in a worker.
import { readDiagramFile } from "@dbtablesketch/file-format";
import type { Diagram } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { readSqlFile } from "./sql-file.ts";

const shopSql = [
  "CREATE TABLE `customers` (`id` int NOT NULL AUTO_INCREMENT, PRIMARY KEY (`id`)) ENGINE=InnoDB;",
  "CREATE VIEW `customer_ids` AS SELECT `id` FROM `customers`;",
].join("\n");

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

describe("readSqlFile", () => {
  test("PG-09.1 an SQL file becomes a diagram file named after it, with a new id and no handle", async () => {
    const starter = sessionStarter();
    const read = await readSqlFile(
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

    const readAgain = await readSqlFile(
      { name: "shop.sql", bytes: bytesOf(shopSql), handle: null, stamp: null },
      () => starter.startSession(),
    );
    expect(readAgain.diagramId).not.toBe(read.diagramId);
  });

  test("PG-09.1 an SQL file's skipped statements come back as warnings", async () => {
    const starter = sessionStarter();
    const read = await readSqlFile(
      { name: "shop.sql", bytes: bytesOf(shopSql), handle: null, stamp: null },
      () => starter.startSession(),
    );
    expect(read.warnings).toHaveLength(1);
    expect(read.warnings[0]).toMatch(/^Line 2: skipped CREATE VIEW/);
  });
});
