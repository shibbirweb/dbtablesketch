// The Issues panel's one-click fixes (EX-12.5): the design preview's labels, and the operations
// each fix sends as one change, read from a fake editor context.
import type { Column, Dialect, Id, Issue, Operation, Table } from "@dbtablesketch/core-protocol";
import { describe, expect, test, vi } from "vitest";

import type { LinkEnd } from "#lib/features/canvas/relationship-kinds.ts";

import { issueFix, type IssueFixContext } from "./issue-fixes.ts";

function column(id: string, extra: Partial<Column> = {}): Column {
  return {
    id,
    name: id,
    type: { name: "bigint", params: [], array_dims: 0 },
    nullable: false,
    primary_key: false,
    unique: false,
    auto_increment: false,
    identity: null,
    unsigned: false,
    default: null,
    checks: [],
    comment: "",
    ...extra,
  };
}

function table(id: string, columns: Column[], indexes: Table["indexes"] = []): Table {
  return {
    id,
    schema_id: null,
    name: id,
    alias: null,
    comment: "",
    color: null,
    group_id: null,
    columns,
    indexes,
    checks: [],
    records: null,
  };
}

type Applied = { label: string; operations: Operation[]; editedTableId: Id };
type Linked = { source: LinkEnd; target: LinkEnd; names: { source: string; target: string } };

/** A context over the given tables that records what the fixes send. */
function fakeContext(
  tables: Table[],
  loadedTableIds: Id[] = tables.map((found) => found.id),
  dialect: Dialect = "postgresql",
) {
  const applied: Applied[] = [];
  const linked: Linked[] = [];
  let nextId = 0;
  const context: IssueFixContext = {
    dialect: () => dialect,
    tableName: (tableId) => tables.find((found) => found.id === tableId)?.name,
    loadedTable: (tableId) =>
      loadedTableIds.includes(tableId) ? tables.find((found) => found.id === tableId) : undefined,
    tableDetail: async (tableId) => tables.find((found) => found.id === tableId) ?? null,
    applyOperations: async (label, operations, editedTableId) => {
      applied.push({ label, operations, editedTableId });
    },
    newId: () => `new-${++nextId}`,
    link: async (source, target, names) => {
      linked.push({ source, target, names });
    },
  };
  return { context, applied, linked };
}

function issue(code: string, objectIds: Id[], extra: Partial<Issue> = {}): Issue {
  return { code, message: code, object_ids: objectIds, ...extra };
}

const uuidColumn = (id: Id, name: string) => ({
  id,
  name,
  type: { name: "uuid", params: [], array_dims: 0 },
  primary_key: true,
  nullable: false,
});

const countingColumn = (id: Id, name: string) => ({
  ...uuidColumn(id, name),
  type: { name: "integer", params: [], array_dims: 0 },
  auto_increment: true,
});

describe("Issues panel fixes", () => {
  test("EX-12.5 Add an id primary key adds a first uuid column id as one change", async () => {
    const reviews = table("reviews", [column("rating"), column("body")]);
    const { context, applied } = fakeContext([reviews]);

    const fix = issueFix(issue("table_without_primary_key", ["reviews"]), context);
    expect(fix?.label).toBe("Add an id primary key");
    fix?.apply();

    await vi.waitFor(() => expect(applied).toHaveLength(1));
    expect(applied[0]).toEqual({
      label: "Primary key id added to reviews",
      operations: [
        { op: "column.add", table_id: "reviews", index: 0, column: uuidColumn("new-1", "id") },
      ],
      editedTableId: "reviews",
    });
  });

  test("EX-12.5 Add an id primary key names the column <table>_id when id exists and takes the key off other columns", async () => {
    const reviews = table("reviews", [column("id"), column("code", { primary_key: true })]);
    const { context, applied } = fakeContext([reviews]);

    issueFix(issue("table_without_primary_key", ["reviews"]), context)?.apply();

    await vi.waitFor(() => expect(applied).toHaveLength(1));
    expect(applied[0]).toEqual({
      label: "Primary key reviews_id added to reviews",
      operations: [
        { op: "column.update", id: "code", set: { primary_key: false } },
        {
          op: "column.add",
          table_id: "reviews",
          index: 0,
          column: uuidColumn("new-1", "reviews_id"),
        },
      ],
      editedTableId: "reviews",
    });
  });

  test("EX-12.5 Add an id primary key on SQLite adds an integer id that counts up", async () => {
    const reviews = table("reviews", [column("rating")]);
    const { context, applied } = fakeContext([reviews], ["reviews"], "sqlite");

    issueFix(issue("table_without_primary_key", ["reviews"]), context)?.apply();

    await vi.waitFor(() => expect(applied).toHaveLength(1));
    expect(applied[0]!.operations).toEqual([
      { op: "column.add", table_id: "reviews", index: 0, column: countingColumn("new-1", "id") },
    ]);
  });

  test("DB-15.3 Add an id primary key on SQL Server adds an int id that counts up", async () => {
    const reviews = table("reviews", [column("rating")]);
    const { context, applied } = fakeContext([reviews], ["reviews"], "sqlserver");

    issueFix(issue("table_without_primary_key", ["reviews"]), context)?.apply();

    await vi.waitFor(() => expect(applied).toHaveLength(1));
    expect(applied[0]!.operations).toEqual([
      {
        op: "column.add",
        table_id: "reviews",
        index: 0,
        column: {
          ...countingColumn("new-1", "id"),
          type: { name: "int", params: [], array_dims: 0 },
        },
      },
    ]);
  });

  test("CO-07.4 Add an id primary key on SQL Server leaves the table's identity and adds an id that does not count", async () => {
    const intType = { name: "int", params: [], array_dims: 0 };
    const identity = column("number", { type: intType, identity: { seed: 100, increment: 5 } });
    const reviews = table("reviews", [identity]);
    const { context, applied } = fakeContext([reviews], ["reviews"], "sqlserver");

    issueFix(issue("table_without_primary_key", ["reviews"]), context)?.apply();

    await vi.waitFor(() => expect(applied).toHaveLength(1));
    expect(applied[0]!.operations).toEqual([
      {
        op: "column.add",
        table_id: "reviews",
        index: 0,
        column: { ...uuidColumn("new-1", "id"), type: intType },
      },
    ]);
  });

  test("EX-12.5 Add an id primary key on SQLite stops the old key counting", async () => {
    const oldKey = column("code", {
      type: { name: "integer", params: [], array_dims: 0 },
      primary_key: true,
      auto_increment: true,
    });
    const reviews = table("reviews", [oldKey]);
    const { context, applied } = fakeContext([reviews], ["reviews"], "sqlite");

    issueFix(issue("table_without_primary_key", ["reviews"]), context)?.apply();

    await vi.waitFor(() => expect(applied).toHaveLength(1));
    expect(applied[0]!.operations).toEqual([
      { op: "column.update", id: "code", set: { primary_key: false } },
      { op: "column.update", id: "code", set: { auto_increment: false } },
      { op: "column.add", table_id: "reviews", index: 0, column: countingColumn("new-1", "id") },
    ]);
  });

  for (const dialect of ["mysql", "mariadb"] as const) {
    test(`EX-12.5 Add an id primary key on ${dialect} adds an int unsigned id that counts up`, async () => {
      const reviews = table("reviews", [column("rating")]);
      const { context, applied } = fakeContext([reviews], ["reviews"], dialect);

      issueFix(issue("table_without_primary_key", ["reviews"]), context)?.apply();

      await vi.waitFor(() => expect(applied).toHaveLength(1));
      const unsignedKey = {
        ...countingColumn("new-1", "id"),
        type: { name: "int", params: [], array_dims: 0 },
        unsigned: true,
      };
      expect(applied[0]!.operations).toEqual([
        { op: "column.add", table_id: "reviews", index: 0, column: unsignedKey },
      ]);
    });
  }

  test("EX-12.5 Link to names the suggested column and links the two columns", async () => {
    const users = table("users", [column("id", { primary_key: true })]);
    const reviews = table("reviews", [column("user_id", { nullable: true })]);
    const { context, linked } = fakeContext([users, reviews]);
    const unlinked = issue("id_column_without_relationship", ["reviews", "user_id"], {
      suggested_link: { table_id: "users", column_id: "id" },
    });

    const fix = issueFix(unlinked, context);
    expect(fix?.label).toBe("Link to users.id");
    fix?.apply();

    await vi.waitFor(() => expect(linked).toHaveLength(1));
    expect(linked[0]).toEqual({
      source: { tableId: "reviews", columnId: "user_id", isPrimaryKey: false, isNullable: true },
      target: { tableId: "users", columnId: "id", isPrimaryKey: true, isNullable: false },
      names: { source: "reviews.user_id", target: "users.id" },
    });
  });

  test("EX-12.5 Link to waits for the target table's detail and needs a suggested link", () => {
    const users = table("users", [column("id", { primary_key: true })]);
    const reviews = table("reviews", [column("user_id")]);
    const { context } = fakeContext([users, reviews], ["reviews"]);

    expect(
      issueFix(
        issue("id_column_without_relationship", ["reviews", "user_id"], {
          suggested_link: { table_id: "users", column_id: "id" },
        }),
        context,
      ),
    ).toBeUndefined();
    expect(
      issueFix(issue("id_column_without_relationship", ["reviews", "user_id"]), context),
    ).toBeUndefined();
  });

  test("EX-12.5 Add an index adds a one-column index on the foreign key", async () => {
    const orderItems = table("order_items", [
      column("id", { primary_key: true }),
      column("order_id"),
    ]);
    const { context, applied } = fakeContext([orderItems]);

    const fix = issueFix(issue("foreign_key_without_index", ["order_items", "order_id"]), context);
    expect(fix?.label).toBe("Add an index");
    fix?.apply();

    await vi.waitFor(() => expect(applied).toHaveLength(1));
    expect(applied[0]).toEqual({
      label: "Column order_items.order_id changed",
      operations: [
        {
          op: "index.add",
          table_id: "order_items",
          index: {
            id: "new-1",
            name: null,
            kind: "index",
            method: null,
            parts: [{ column_id: "order_id", order: "asc" }],
            comment: "",
          },
        },
      ],
      editedTableId: "order_items",
    });
  });

  test("EX-12.5 Make it unique sets the column unique and drops its own plain index", async () => {
    const profiles = table(
      "profiles",
      [column("id", { primary_key: true }), column("user_id")],
      [
        {
          id: "profiles-user",
          name: null,
          kind: "index",
          method: null,
          parts: [{ column_id: "user_id", order: "asc" }],
          comment: "",
        },
      ],
    );
    const { context, applied } = fakeContext([profiles]);

    const fix = issueFix(
      issue("one_to_one_not_unique", ["profiles", "user_id", "profiles-to-users"]),
      context,
    );
    expect(fix?.label).toBe("Make it unique");
    fix?.apply();

    await vi.waitFor(() => expect(applied).toHaveLength(1));
    expect(applied[0]).toEqual({
      label: "Column profiles.user_id changed",
      operations: [
        { op: "column.update", id: "user_id", set: { unique: true } },
        { op: "index.delete", id: "profiles-user" },
      ],
      editedTableId: "profiles",
    });
  });

  test("EX-12.5 issues without a fix in the design preview get none", () => {
    const { context } = fakeContext([table("users", [column("id")])]);

    expect(issueFix(issue("unknown_type", ["users", "id"]), context)).toBeUndefined();
    expect(issueFix(issue("enum_without_values", ["users", "id"]), context)).toBeUndefined();
    expect(issueFix(issue("missing_reference", ["users"]), context)).toBeUndefined();
  });

  test("EX-12.5 a fix on a table removed meanwhile sends nothing", async () => {
    const { context, applied } = fakeContext([]);

    issueFix(issue("foreign_key_without_index", ["gone", "order_id"]), context)?.apply();
    issueFix(issue("table_without_primary_key", ["gone"]), context)?.apply();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(applied).toEqual([]);
  });
});
