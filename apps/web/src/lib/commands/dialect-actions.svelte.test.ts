// Switching the dialect from the status bar (DB-14.1, DB-14.2), against the temporary TypeScript
// core in a real Web Worker: one `dialect.change`, one undo step, and the core's report of the
// columns without an exact match kept for the Issues panel.
import type { Table } from "@dbtablesketch/core-protocol";
import { afterEach, describe, expect, test } from "vitest";

import onlineShopFileText from "../../../tests/design-parity/fixtures/online-shop.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { DialectActions } from "./dialect-actions.svelte.ts";

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

/** The online shop (PostgreSQL) in a real core, with its dialect actions. */
async function openOnlineShop(isEditable = true) {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.open(new TextEncoder().encode(onlineShopFileText).buffer as ArrayBuffer);
  const actions = new DialectActions({ session, isEditable: () => isEditable });
  const table = async (tableName: string): Promise<Table> => {
    const entry = (await session.objectIndex()).find((candidate) => candidate.name === tableName)!;
    const detail = await session.objectDetail(entry.id);
    if (detail.kind !== "table") {
      throw new Error(`${tableName} is not a table`);
    }
    return detail.table;
  };
  return { session, actions, table };
}

describe("dialect actions", () => {
  test("DB-14.1 switching to MySQL converts the types as one undo step, and undo brings PostgreSQL back", async () => {
    const { session, actions, table } = await openOnlineShop();
    expect(actions.canChangeDialect).toBe(true);
    const typesBefore = (await table("users")).columns.map((column) => column.type);

    expect(await actions.changeDialect("mysql")).toBe(true);
    expect(session.dialect).toBe("mysql");
    expect(session.history.undoLabel).toBe("Dialect changed to MySQL");
    const typesAfter = (await table("users")).columns.map((column) => column.type);
    expect(typesAfter).not.toEqual(typesBefore);

    await session.undo();
    expect(session.dialect).toBe("postgresql");
    expect((await table("users")).columns.map((column) => column.type)).toEqual(typesBefore);
    await session.redo();
    expect(session.dialect).toBe("mysql");
  });

  test("DB-14.2 the core's report of columns without an exact match is kept with old and new types", async () => {
    const { actions } = await openOnlineShop();
    await actions.changeDialect("mysql");
    const report = actions.switchReport;
    expect(report?.toDialect).toBe("mysql");
    expect(report?.columns).toContainEqual({
      tableId: "users",
      columnId: "users.id",
      tableName: "users",
      columnName: "id",
      oldType: "uuid",
      newType: "char(36)",
    });
    expect(report?.columns).toContainEqual(
      expect.objectContaining({ columnId: "users.created_at", newType: "datetime" }),
    );
  });

  test("DB-14.1 picking the dialect the diagram has, or a read-only diagram, changes nothing", async () => {
    const same = await openOnlineShop();
    expect(await same.actions.changeDialect("postgresql")).toBe(false);
    expect(same.session.history.canUndo).toBe(false);

    const readOnly = await openOnlineShop(false);
    expect(await readOnly.actions.changeDialect("mysql")).toBe(false);
    expect(readOnly.session.dialect).toBe("postgresql");
  });
});
