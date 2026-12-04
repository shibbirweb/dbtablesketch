// The column templates' columns per dialect (CO-21.1), shared by the real Tables list and the
// design preview.
import { describe, expect, test } from "vitest";

import {
  isAddedAtTop,
  missingTemplateColumns,
  templateColumns,
  templateUndoLabel,
} from "./column-templates.ts";

describe("column templates", () => {
  test("CO-21.1 the id key is an unsigned auto-increment int on MySQL and a uuid with gen_random_uuid() on PostgreSQL", () => {
    expect(templateColumns("id", true)).toEqual([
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
    expect(templateColumns("id", false)).toEqual([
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
      templateColumns("timestamps", true).map((column) => [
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
      templateColumns("timestamps", false).map((column) => [column.type, column.defaultFunction]),
    ).toEqual([
      ["timestamptz", "now()"],
      ["timestamptz", "now()"],
    ]);
    expect(templateColumns("softDelete", true)).toMatchObject([
      { name: "deleted_at", type: "datetime", isNullable: true, defaultFunction: null },
    ]);
    expect(templateColumns("softDelete", false)).toMatchObject([
      { name: "deleted_at", type: "timestamptz", isNullable: true },
    ]);
    expect(isAddedAtTop("timestamps")).toBe(false);
    expect(isAddedAtTop("softDelete")).toBe(false);
  });

  test("CO-21.1 columns the table has already are skipped, ignoring case", () => {
    expect(
      missingTemplateColumns("timestamps", false, ["id", "Created_At"]).map(
        (column) => column.name,
      ),
    ).toEqual(["updated_at"]);
    expect(missingTemplateColumns("id", true, ["id"])).toEqual([]);
    expect(templateUndoLabel(templateColumns("timestamps", true), "users")).toBe(
      "created_at, updated_at added to users",
    );
  });
});
