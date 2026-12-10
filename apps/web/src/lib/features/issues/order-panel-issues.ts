// The Issues panel's order (EX-12.2), as the design preview lists issues: the last dialect
// switch's rows first as they are, then the core's issues table by table in the diagram's order,
// issues without a table last. Inside one table the core's order stays (errors before warnings).
import type { PanelIssue } from "./panel-issue.ts";

export function orderPanelIssues(
  switchIssues: readonly PanelIssue[],
  coreIssues: readonly PanelIssue[],
  tableOrder: readonly string[],
): PanelIssue[] {
  const tablePositions = new Map(tableOrder.map((tableId, position) => [tableId, position]));
  const positionOf = (issue: PanelIssue): number =>
    tablePositions.get(issue.tableId ?? "") ?? Number.POSITIVE_INFINITY;
  // Array.prototype.sort is stable, so issues of one table keep the core's order.
  const orderedCoreIssues = [...coreIssues].sort((first, second) => {
    const firstPosition = positionOf(first);
    const secondPosition = positionOf(second);
    if (firstPosition === secondPosition) {
      return 0;
    }
    return firstPosition < secondPosition ? -1 : 1;
  });
  return [...switchIssues, ...orderedCoreIssues];
}
