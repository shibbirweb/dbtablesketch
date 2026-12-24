// The column templates' columns per dialect (CO-21.1), shared by the real Tables list and the
// design preview.
import { describe, expect, test } from "vitest";

import {
  isAddedAtTop,
  missingTemplateColumns,
  newKeyTypeFields,
  templateColumns,
  templateRulesOf,
  templateUndoLabel,
} from "./column-templates.ts";

const bigint = { name: "bigint", params: [], array_dims: 0 };

describe("a new table's id", () => {
  test("TB-02.1 is int unsigned on MySQL and MariaDB while the default column type is unchanged", () => {
    const unsignedInt = { type: { name: "int", params: [], array_dims: 0 }, unsigned: true };
    expect(newKeyTypeFields("mysql", bigint)).toEqual(unsignedInt);
    expect(newKeyTypeFields("mariadb", bigint)).toEqual(unsignedInt);
    for (const dialect of ["postgresql", "sqlserver", "sqlite", ""] as const) {
      expect(newKeyTypeFields(dialect, bigint), dialect).toEqual({});
    }
  });

  test("DM-05.4 takes a default column type chosen in Diagram settings", () => {
    expect(newKeyTypeFields("mysql", { ...bigint, name: "varchar", params: [100] })).toEqual({});
    expect(newKeyTypeFields("mysql", null)).toEqual({});
  });
});

describe("column templates", () => {
  test("CO-21.1 the id key is an unsigned auto-increment int on MySQL and a uuid with gen_random_uuid() on PostgreSQL", () => {
    expect(templateColumns("id", "mysql")).toEqual([
      {
        name: "id",
        type: "int",
        isPrimaryKey: true,
        isNullable: false,
        isUnsigned: true,
        isAutoIncrement: true,
        defaultFunction: null,
      },
    ]);
    expect(templateColumns("id", "postgresql")).toEqual([
      {
        name: "id",
        type: "uuid",
        isPrimaryKey: true,
        isNullable: false,
        isUnsigned: false,
        isAutoIncrement: false,
        defaultFunction: "gen_random_uuid()",
      },
    ]);
    expect(isAddedAtTop("id")).toBe(true);
  });

  test("CO-21.1 timestamps default to now and deleted_at is nullable, in the dialect's types", () => {
    expect(
      templateColumns("timestamps", "mysql").map((column) => [
        column.name,
        column.type,
        column.defaultFunction,
        column.isNullable,
      ]),
    ).toEqual([
      ["created_at", "datetime", "CURRENT_TIMESTAMP", false],
      ["updated_at", "datetime", "CURRENT_TIMESTAMP", false],
    ]);
    expect(
      templateColumns("timestamps", "postgresql").map((column) => [
        column.type,
        column.defaultFunction,
      ]),
    ).toEqual([
      ["timestamptz", "now()"],
      ["timestamptz", "now()"],
    ]);
    expect(templateColumns("softDelete", "mysql")).toMatchObject([
      { name: "deleted_at", type: "datetime", isNullable: true, defaultFunction: null },
    ]);
    expect(templateColumns("softDelete", "postgresql")).toMatchObject([
      { name: "deleted_at", type: "timestamptz", isNullable: true },
    ]);
    expect(isAddedAtTop("timestamps")).toBe(false);
    expect(isAddedAtTop("softDelete")).toBe(false);
  });

  test("CO-21.1 on SQLite the id key is an integer that counts up and times are datetime with CURRENT_TIMESTAMP", () => {
    expect(templateColumns("id", "sqlite")).toMatchObject([
      {
        name: "id",
        type: "integer",
        isPrimaryKey: true,
        isUnsigned: false,
        isAutoIncrement: true,
        defaultFunction: null,
      },
    ]);
    expect(
      templateColumns("timestamps", "sqlite").map((column) => [
        column.type,
        column.defaultFunction,
      ]),
    ).toEqual([
      ["datetime", "CURRENT_TIMESTAMP"],
      ["datetime", "CURRENT_TIMESTAMP"],
    ]);
    expect(templateColumns("softDelete", "sqlite")).toMatchObject([
      { name: "deleted_at", type: "datetime", isNullable: true, defaultFunction: null },
    ]);
  });

  test("DB-15.3 on SQL Server the id key is an int that counts up and times are datetime2 with sysdatetime()", () => {
    expect(templateColumns("id", "sqlserver")).toMatchObject([
      {
        name: "id",
        type: "int",
        isPrimaryKey: true,
        isUnsigned: false,
        isAutoIncrement: true,
        defaultFunction: null,
      },
    ]);
    expect(
      templateColumns("timestamps", "sqlserver").map((column) => [
        column.type,
        column.defaultFunction,
      ]),
    ).toEqual([
      ["datetime2", "sysdatetime()"],
      ["datetime2", "sysdatetime()"],
    ]);
    expect(templateColumns("softDelete", "sqlserver")).toMatchObject([
      { name: "deleted_at", type: "datetime2", isNullable: true, defaultFunction: null },
    ]);
  });

  test("CO-21.1 each dialect has its rules, MariaDB those of MySQL", () => {
    expect(
      (["mysql", "mariadb", "postgresql", "sqlite", "sqlserver"] as const).map((dialect) =>
        templateRulesOf(dialect),
      ),
    ).toEqual(["mysql", "mysql", "postgresql", "sqlite", "sqlserver"]);
    expect(templateRulesOf("")).toBe("postgresql");
  });

  test("CO-21.1 columns the table has already are skipped, ignoring case", () => {
    expect(
      missingTemplateColumns("timestamps", "postgresql", ["id", "Created_At"]).map(
        (column) => column.name,
      ),
    ).toEqual(["updated_at"]);
    expect(missingTemplateColumns("id", "mysql", ["id"])).toEqual([]);
    expect(templateUndoLabel(templateColumns("timestamps", "mysql"), "users")).toBe(
      "created_at, updated_at added to users",
    );
  });
});
