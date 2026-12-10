// The Issues panel's order (EX-12.2): the dialect switch's rows first, then the core's issues
// table by table in the diagram's order, issues without a table last.
import { describe, expect, test } from "vitest";

import { orderPanelIssues } from "./order-panel-issues.ts";
import type { PanelIssue } from "./panel-issue.ts";

function panelIssue(id: string, severity: PanelIssue["severity"], tableId?: string): PanelIssue {
  return { id, severity, message: id, tableId, tableName: tableId };
}

describe("Issues panel order", () => {
  test("EX-12.2 core issues are ordered by their table, as the design preview lists them", () => {
    const switchIssues = [panelIssue("orders.total:dialect-change", "warning", "orders")];
    const coreIssues = [
      panelIssue("duplicate_column_name-0", "error", "orders"),
      panelIssue("missing_reference-1", "error"),
      panelIssue("multiple_primary_keys-2", "error", "users"),
      panelIssue("table_without_primary_key-3", "warning", "orders"),
      panelIssue("unknown_type-4", "warning", "users"),
      panelIssue("unknown_type-5", "warning", "removed"),
    ];

    const ordered = orderPanelIssues(switchIssues, coreIssues, ["users", "orders"]);

    expect(ordered.map((issue) => issue.id)).toEqual([
      "orders.total:dialect-change",
      "multiple_primary_keys-2",
      "unknown_type-4",
      "duplicate_column_name-0",
      "table_without_primary_key-3",
      "missing_reference-1",
      "unknown_type-5",
    ]);
  });

  test("EX-12.2 the dialect switch's rows stay first and as they are", () => {
    const switchIssues = [
      panelIssue("users.id:dialect-change", "warning", "users"),
      panelIssue("orders.id:dialect-change", "warning", "orders"),
    ];

    const ordered = orderPanelIssues(switchIssues, [], ["orders", "users"]);

    expect(ordered).toEqual(switchIssues);
  });
});
