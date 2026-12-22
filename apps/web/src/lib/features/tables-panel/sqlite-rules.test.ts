// SQLite's rules in the Tables list (DB-10.3, DB-10.4): the affinity of a type name, checked
// against the fixture both cores' tests read, and which column can count by itself.
import type { Column, Index, Table } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import affinityOfTypeNames from "../../../../../../packages/core-protocol/fixtures/catalog/sqlite-affinity.json";

import { canCountInSqlite, sqliteAffinity, stopCountingOperations } from "./sqlite-rules.ts";

function columnNamed(name: string, fields: Partial<Column> = {}): Column {
  return {
    id: name,
    name,
    type: { name: "integer", params: [], array_dims: 0 },
    primary_key: false,
    auto_increment: false,
    ...fields,
  } as Column;
}

function tableOf(columns: Column[], indexes: Index[] = []): Table {
  return { id: "orders", name: "orders", columns, indexes } as unknown as Table;
}

const typeNamed = (name: string, params: number[] = []) => ({ name, params, array_dims: 0 });

const compositeKey = {
  id: "orders_key",
  name: null,
  kind: "primary",
  method: null,
  parts: [
    { column_id: "id", order: "asc" },
    { column_id: "shop_id", order: "asc" },
  ],
  comment: "",
} as Index;

describe("SQLite's rules", () => {
  test("DB-10.3 every type name gets the affinity SQLite's rules give it", () => {
    const pairs = Object.entries(affinityOfTypeNames);
    expect(pairs.length).toBeGreaterThan(20);
    expect(
      Object.fromEntries(pairs.map(([typeName]) => [typeName, sqliteAffinity(typeName)])),
    ).toEqual(affinityOfTypeNames);
  });

  test("DB-10.4 only an integer that is the whole primary key can count", () => {
    const integerKey = columnNamed("id", { primary_key: true });
    const intKey = columnNamed("id", { primary_key: true, type: typeNamed("int") });
    const sizedKey = columnNamed("id", { primary_key: true, type: typeNamed("integer", [8]) });
    const otherKey = columnNamed("shop_id", { primary_key: true });
    const plainColumn = columnNamed("shop_id");

    expect(canCountInSqlite(tableOf([integerKey, plainColumn]), integerKey)).toBe(true);
    expect(canCountInSqlite(tableOf([integerKey, plainColumn]), plainColumn)).toBe(false);
    expect(canCountInSqlite(tableOf([intKey]), intKey)).toBe(false);
    expect(canCountInSqlite(tableOf([sizedKey]), sizedKey)).toBe(false);
    expect(canCountInSqlite(tableOf([integerKey, otherKey]), integerKey)).toBe(false);
    const partOfKey = columnNamed("id");
    expect(canCountInSqlite(tableOf([partOfKey, plainColumn], [compositeKey]), partOfKey)).toBe(
      false,
    );
  });

  test("DB-10.4 a change that leaves the key counting switches nothing off", () => {
    const integerKey = columnNamed("id", { primary_key: true, auto_increment: true });
    const table = tableOf([integerKey, columnNamed("shop_id")]);

    expect(
      stopCountingOperations(table, [
        { op: "column.update", id: "shop_id", set: { type: typeNamed("text") } },
      ]),
    ).toEqual([]);
    expect(
      stopCountingOperations(table, [
        { op: "column.update", id: "id", set: { primary_key: false } },
      ]),
    ).toEqual([{ op: "column.update", id: "id", set: { auto_increment: false } }]);
  });
});
