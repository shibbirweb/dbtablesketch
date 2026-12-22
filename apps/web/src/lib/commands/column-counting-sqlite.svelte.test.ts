// A SQLite key that stops being the whole integer key stops counting in the same undo step
// (DB-10.4), against the temporary TypeScript core in a real Web Worker.
import type { Column, Dialect, Table } from "@dbtablesketch/core-protocol";
import { afterEach, describe, expect, test } from "vitest";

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

/** A new diagram with `accounts`: a counting key `id` of the given type, and `code`. */
async function openAccounts(dialect: Dialect, keyTypeName: string) {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.create("Shop", dialect);
  const integerType = { name: keyTypeName, params: [], array_dims: 0 };
  await session.apply("Add accounts", [
    {
      op: "table.add",
      table: {
        id: "accounts",
        name: "accounts",
        columns: [
          {
            id: "accounts.id",
            name: "id",
            type: integerType,
            primary_key: true,
            nullable: false,
            auto_increment: true,
          },
          { id: "accounts.code", name: "code", type: integerType },
        ],
      },
    },
  ]);
  const catalog = new TypeCatalogState();
  await catalog.load(session, dialect);
  const actions = new ColumnActions({
    session,
    index: new DiagramIndex(),
    selection: new SelectionState(),
    catalog,
    namedEnums: new DiagramEnums(session),
    isEditable: () => true,
  });
  const readTable = async (): Promise<Table> => {
    const detail = await session.objectDetail("accounts");
    if (detail.kind !== "table") {
      throw new Error("accounts is not a table");
    }
    return detail.table;
  };
  const readColumn = async (columnName: string): Promise<Column> =>
    (await readTable()).columns.find((column) => column.name === columnName)!;
  return { session, actions, readTable, readColumn };
}

describe("a SQLite key that stops counting", () => {
  test("DB-10.4 another integer type switches auto increment off, and one undo gives both back", async () => {
    const { session, actions, readTable, readColumn } = await openAccounts("sqlite", "integer");

    await actions.setColumnType(await readTable(), await readColumn("id"), "int");
    expect(await readColumn("id")).toMatchObject({
      type: { name: "int" },
      auto_increment: false,
    });

    await session.undo();
    expect(await readColumn("id")).toMatchObject({
      type: { name: "integer" },
      auto_increment: true,
    });
  });

  test("DB-10.4 losing the primary key switches auto increment off, and one undo gives both back", async () => {
    const { session, actions, readTable, readColumn } = await openAccounts("sqlite", "integer");

    await actions.setKeyType(await readTable(), await readColumn("id"), "none");
    expect(await readColumn("id")).toMatchObject({ primary_key: false, auto_increment: false });
    await session.undo();
    expect(await readColumn("id")).toMatchObject({ primary_key: true, auto_increment: true });

    // The key moved to another column.
    await actions.setKeyType(await readTable(), await readColumn("code"), "primary");
    expect(await readColumn("id")).toMatchObject({ primary_key: false, auto_increment: false });
    expect(await readColumn("code")).toMatchObject({ primary_key: true, auto_increment: false });
    await session.undo();
    expect(await readColumn("id")).toMatchObject({ primary_key: true, auto_increment: true });
  });

  test("DB-10.4 the id template takes the key and the counting from the old one", async () => {
    const { session, actions, readTable, readColumn } = await openAccounts("sqlite", "integer");
    await actions.renameColumn(await readTable(), await readColumn("id"), "account_key");

    expect(await actions.addTemplateColumns("accounts", "id")).toBe(1);
    expect(await readColumn("account_key")).toMatchObject({
      primary_key: false,
      auto_increment: false,
    });
    expect(await readColumn("id")).toMatchObject({ primary_key: true, auto_increment: true });

    await session.undo();
    expect(await readColumn("account_key")).toMatchObject({
      primary_key: true,
      auto_increment: true,
    });
  });

  test("DB-10.4 a MySQL key keeps counting when it is no longer the primary key", async () => {
    const { actions, readTable, readColumn } = await openAccounts("mysql", "int");

    await actions.setKeyType(await readTable(), await readColumn("id"), "unique");
    expect(await readColumn("id")).toMatchObject({ primary_key: false, auto_increment: true });
  });
});
