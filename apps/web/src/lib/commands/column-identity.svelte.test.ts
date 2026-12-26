// SQL Server's identity column from the Tables list (CO-07.1, CO-07.2, CO-07.4), against the
// temporary TypeScript core in a real Web Worker: each change is one undo step, and a second
// identity is refused.
import type { Column, Table } from "@dbtablesketch/core-protocol";
import { afterEach, expect, test } from "vitest";

import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { DiagramEnums } from "#lib/state/diagram-enums.svelte.ts";
import { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import { SelectionState } from "#lib/state/selection-state.svelte.ts";
import { TypeCatalogState } from "#lib/state/type-catalog.svelte.ts";

import { ColumnActions } from "./column-actions.svelte.ts";

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

/** A SQL Server diagram with `orders`, whose `id` and `number` are whole numbers. */
async function openOrders() {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.create("Shop", "sqlserver");
  const type = { name: "int", params: [], array_dims: 0 };
  const columns = [
    { id: "orders.id", name: "id", type },
    { id: "orders.number", name: "number", type },
  ];
  await session.apply("Add orders", [
    { op: "table.add", table: { id: "orders", name: "orders", columns } },
  ]);
  const catalog = new TypeCatalogState();
  await catalog.load(session, "sqlserver");
  const actions = new ColumnActions({
    session,
    index: new DiagramIndex(),
    selection: new SelectionState(),
    catalog,
    namedEnums: new DiagramEnums(session),
    isEditable: () => true,
  });
  const read = async (columnName: string): Promise<[Table, Column]> => {
    const detail = await session.objectDetail("orders");
    if (detail.kind !== "table") {
      throw new Error("orders is not a table");
    }
    return [detail.table, detail.table.columns.find((column) => column.name === columnName)!];
  };
  const identityOfColumn = async (columnName: string) => (await read(columnName))[1].identity;
  return { session, actions, read, identityOfColumn };
}

test("CO-07.1 CO-07.2 turning identity on, its numbers and turning it off are one undo step each", async () => {
  const { session, actions, read, identityOfColumn } = await openOrders();
  expect(await actions.setAutoIncrement(...(await read("id")), true)).toBe(true);
  expect(await identityOfColumn("id")).toEqual({ seed: 1, increment: 1 });
  expect(await actions.setIdentity(...(await read("id")), { seed: 100, increment: 5 })).toBe(true);
  expect(await identityOfColumn("id")).toEqual({ seed: 100, increment: 5 });
  await actions.setAutoIncrement(...(await read("id")), false);
  expect(await identityOfColumn("id")).toBeNull();

  await session.undo();
  expect(await identityOfColumn("id")).toEqual({ seed: 100, increment: 5 });
  await session.undo();
  expect(await identityOfColumn("id")).toEqual({ seed: 1, increment: 1 });
  await session.undo();
  expect(await identityOfColumn("id")).toBeNull();
});

test("CO-07.4 a second identity is refused, which the checkbox is told", async () => {
  const { actions, read, identityOfColumn } = await openOrders();
  await actions.setAutoIncrement(...(await read("id")), true);
  expect(await actions.setAutoIncrement(...(await read("number")), true)).toBe(false);
  expect(await identityOfColumn("number")).toBeNull();
});
