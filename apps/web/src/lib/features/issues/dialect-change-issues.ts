// The columns a dialect switch could not convert exactly (DB-14.2), as Issues panel entries on
// both editors: the real editor reads them from the core's `dialect.change` report, the design
// preview from its own switch. They are listed while the diagram stays in the dialect switched
// to, so undoing the switch hides them and redoing it shows them again.
import { messages } from "#lib/i18n/en.ts";

import type { PanelIssue } from "./panel-issue.ts";

/** One column whose type had no exact match: its old type and the nearest one it got. */
export type ColumnTypeChange = {
  tableId: string;
  columnId: string;
  tableName: string;
  columnName: string;
  oldType: string;
  newType: string;
};

/** The last dialect switch: the dialect it went to and the columns without an exact match. */
export type DialectSwitchReport = {
  toDialect: string;
  columns: ColumnTypeChange[];
};

/**
 * The report's columns as warnings, while the diagram is in the dialect switched to. Columns of
 * tables deleted since are left out; `dialectName` is the switched-to dialect as people read it.
 */
export function dialectChangeIssues(
  report: DialectSwitchReport | null,
  currentDialect: string,
  dialectName: string,
  hasTable: (tableId: string) => boolean,
): (PanelIssue & { tableId: string; tableName: string })[] {
  if (!report || report.toDialect !== currentDialect) {
    return [];
  }
  return report.columns
    .filter((column) => hasTable(column.tableId))
    .map((column) => ({
      id: `${column.columnId}:dialect-change`,
      severity: "warning" as const,
      tableId: column.tableId,
      tableName: column.tableName,
      message: messages.columnWithoutExactMatch(
        `${column.tableName}.${column.columnName}`,
        column.oldType,
        column.newType,
        dialectName,
      ),
    }));
}
