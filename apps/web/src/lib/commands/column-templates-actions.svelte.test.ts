// Column templates from the Templates menu (CO-21.1), against the temporary TypeScript core in a
// real Web Worker: the columns come in the diagram's types as one undo step, the id key goes
// first and takes the primary key, and columns the table has are skipped.
import type { Column, Table } from "@dbtablesketch/core-protocol";
import { afterEach, describe, expect, test } from "vitest";

import blogFileText from "../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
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

/** The blog on PostgreSQL, or a new diagram of another dialect with one `accounts` table holding `name`. */
async function openDiagram(dialect: "postgresql" | "mysql" | "mariadb" | "sqlserver") {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  if (dialect === "postgresql") {
    await session.open(new TextEncoder().encode(blogFileText).buffer as ArrayBuffer);
  } else {
    await session.create("Shop", dialect);
    await session.apply("Add accounts", [
      {
        op: "table.add",
        table: {
          id: "accounts",
          name: "accounts",
          columns: [{ id: "accounts.name", name: "name" }],
        },
      },
    ]);
  }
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
  const table = async (tableName: string): Promise<Table> => {
    const entry = (await session.objectIndex()).find((candidate) => candidate.name === tableName)!;
    const detail = await session.objectDetail(entry.id);
    if (detail.kind !== "table") {
      throw new Error(`${tableName} is not a table`);
    }
    return detail.table;
  };
  const column = (fromTable: Table, columnName: string): Column =>
    fromTable.columns.find((candidate) => candidate.name === columnName)!;
  return { session, actions, table, column };
}

describe("column templates", () => {
  test("CO-21.1 on MySQL the id key is an unsigned auto-increment int at the top, timestamps default to CURRENT_TIMESTAMP, deleted_at is nullable", async () => {
    const { session, actions, table, column } = await openDiagram("mysql");
    const accountsId = (await table("accounts")).id;

    expect(await actions.addTemplateColumns(accountsId, "id")).toBe(1);
    expect(await actions.addTemplateColumns(accountsId, "timestamps")).toBe(2);
    expect(await actions.addTemplateColumns(accountsId, "softDelete")).toBe(1);

    const accounts = await table("accounts");
    expect(accounts.columns.map((candidate) => candidate.name)).toEqual([
      "id",
      "name",
      "created_at",
      "updated_at",
      "deleted_at",
    ]);
    expect(column(accounts, "id")).toMatchObject({
      type: { name: "int", params: [], array_dims: 0 },
      primary_key: true,
      nullable: false,
      unsigned: true,
      auto_increment: true,
      default: null,
    });
    expect(column(accounts, "created_at")).toMatchObject({
      type: { name: "datetime" },
      nullable: false,
      default: { kind: "expression", value: "CURRENT_TIMESTAMP" },
    });
    expect(column(accounts, "updated_at").default).toEqual({
      kind: "expression",
      value: "CURRENT_TIMESTAMP",
    });
    expect(column(accounts, "deleted_at")).toMatchObject({
      type: { name: "datetime" },
      nullable: true,
      default: null,
    });
    expect(session.history.undoLabel).toBe("deleted_at added to accounts");
  });

  test("CO-21.1 on MariaDB timestamps are datetime defaulting to CURRENT_TIMESTAMP, as on MySQL", async () => {
    const { actions, table, column } = await openDiagram("mariadb");

    expect(await actions.addTemplateColumns((await table("accounts")).id, "timestamps")).toBe(2);

    const accounts = await table("accounts");
    for (const columnName of ["created_at", "updated_at"]) {
      expect(column(accounts, columnName)).toMatchObject({
        type: { name: "datetime" },
        default: { kind: "expression", value: "CURRENT_TIMESTAMP" },
      });
    }
  });

  test("DB-15.3 on SQL Server the id key is an int that counts up and timestamps are datetime2 defaulting to sysdatetime()", async () => {
    const { actions, table, column } = await openDiagram("sqlserver");
    const accountsId = (await table("accounts")).id;

    expect(await actions.addTemplateColumns(accountsId, "id")).toBe(1);
    expect(await actions.addTemplateColumns(accountsId, "timestamps")).toBe(2);

    const accounts = await table("accounts");
    expect(column(accounts, "id")).toMatchObject({
      type: { name: "int", params: [], array_dims: 0 },
      primary_key: true,
      auto_increment: true,
      unsigned: false,
    });
    for (const columnName of ["created_at", "updated_at"]) {
      expect(column(accounts, columnName)).toMatchObject({
        type: { name: "datetime2", params: [] },
        default: { kind: "expression", value: "sysdatetime()" },
      });
    }
  });

  test("CO-07.4 on SQL Server a table with an identity column keeps it, and the id key does not count", async () => {
    const { session, actions, table, column } = await openDiagram("sqlserver");
    const accountsId = (await table("accounts")).id;
    const identity = { seed: 100, increment: 5 };
    const intType = { name: "int", params: [], array_dims: 0 };
    await session.apply("Add number", [
      {
        op: "column.add",
        table_id: accountsId,
        column: { id: "accounts.number", name: "number", type: intType, identity },
      },
    ]);

    expect(await actions.addTemplateColumns(accountsId, "id")).toBe(1);

    const accounts = await table("accounts");
    expect(column(accounts, "id")).toMatchObject({
      primary_key: true,
      auto_increment: false,
      identity: null,
    });
    expect(column(accounts, "number")).toMatchObject({ auto_increment: true, identity });
  });

  test("CO-21.1 on PostgreSQL the id key is a uuid with gen_random_uuid() and takes the primary key from the old one, as one undo step", async () => {
    const { session, actions, table, column } = await openDiagram("postgresql");
    const users = await table("users");
    await session.apply("Rename id", [
      { op: "column.update", id: column(users, "id").id, set: { name: "user_key" } },
    ]);

    expect(await actions.addTemplateColumns(users.id, "id")).toBe(1);
    const withId = await table("users");
    expect(withId.columns.map((candidate) => candidate.name)).toEqual(["id", "user_key", "email"]);
    expect(column(withId, "id")).toMatchObject({
      type: { name: "uuid" },
      primary_key: true,
      nullable: false,
      default: { kind: "expression", value: "gen_random_uuid()" },
    });
    expect(column(withId, "user_key").primary_key).toBe(false);
    expect(session.history.undoLabel).toBe("id added to users");

    await session.undo();
    const undone = await table("users");
    expect(undone.columns.map((candidate) => candidate.name)).toEqual(["user_key", "email"]);
    expect(column(undone, "user_key").primary_key).toBe(true);
  });

  test("CO-21.1 timestamps on PostgreSQL are timestamptz defaulting to now(), and columns the table has are skipped", async () => {
    const { session, actions, table, column } = await openDiagram("postgresql");
    const posts = await table("posts");
    await session.apply("Add created_at", [
      {
        op: "column.add",
        table_id: posts.id,
        column: { id: "posts.created_at", name: "Created_At" },
      },
    ]);

    expect(await actions.addTemplateColumns(posts.id, "timestamps")).toBe(1);
    const withTimestamps = await table("posts");
    expect(withTimestamps.columns.map((candidate) => candidate.name)).toEqual([
      "id",
      "user_id",
      "Created_At",
      "updated_at",
    ]);
    expect(column(withTimestamps, "updated_at")).toMatchObject({
      type: { name: "timestamptz" },
      default: { kind: "expression", value: "now()" },
    });
    expect(session.history.undoLabel).toBe("updated_at added to posts");

    // The table has them all now: nothing changes and no undo step is added.
    expect(await actions.addTemplateColumns(posts.id, "timestamps")).toBe(0);
    expect(await actions.addTemplateColumns(posts.id, "id")).toBe(0);
    expect(session.history.undoLabel).toBe("updated_at added to posts");
  });
});
