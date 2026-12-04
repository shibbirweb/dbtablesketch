// The Issues panel's entries for a dialect switch (DB-14.2), shared by both editors: one warning
// per column without an exact match, with its old and new type, while the diagram stays in the
// dialect switched to.
import { describe, expect, test } from "vitest";

import { dialectChangeIssues, type DialectSwitchReport } from "./dialect-change-issues.ts";

const report: DialectSwitchReport = {
  toDialect: "mysql",
  columns: [
    {
      tableId: "users",
      columnId: "users.id",
      tableName: "users",
      columnName: "id",
      oldType: "uuid",
      newType: "char(36)",
    },
    {
      tableId: "places",
      columnId: "places.area",
      tableName: "places",
      columnName: "area",
      oldType: "geography",
      newType: "geography",
    },
  ],
};

const everyTable = () => true;

describe("dialect switch issues", () => {
  test("DB-14.2 each column without an exact match is a warning with its old and new type, pointed at its table", () => {
    expect(dialectChangeIssues(report, "mysql", "MySQL", everyTable)).toEqual([
      {
        id: "users.id:dialect-change",
        severity: "warning",
        tableId: "users",
        tableName: "users",
        message: "users.id changed from uuid to char(36), the nearest MySQL type",
      },
      {
        id: "places.area:dialect-change",
        severity: "warning",
        tableId: "places",
        tableName: "places",
        message: "places.area keeps geography, which has no exact match in MySQL",
      },
    ]);
  });

  test("DB-14.2 nothing is listed once the dialect is another one (the switch undone) or before a switch", () => {
    expect(dialectChangeIssues(report, "postgresql", "PostgreSQL", everyTable)).toEqual([]);
    expect(dialectChangeIssues(null, "mysql", "MySQL", everyTable)).toEqual([]);
  });

  test("DB-14.2 a deleted table's columns are left out", () => {
    const issues = dialectChangeIssues(report, "mysql", "MySQL", (tableId) => tableId !== "users");
    expect(issues.map((issue) => issue.id)).toEqual(["places.area:dialect-change"]);
  });
});
