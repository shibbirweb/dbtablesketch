// The strings of the docs view (DC-01 to DC-07). They are a file of their own because only the docs'
// pages need them, and the start page's first load has a budget (PF-03.1).
function counted(count: number, one: string, many: string): string {
  return `${count.toLocaleString("en")} ${count === 1 ? one : many}`;
}

export const docsMessages = {
  pageTitle: (diagramName: string) => `${diagramName} docs`,
  bar: "Docs",
  backToDiagram: "Back to diagram",
  tables: "Tables",
  tableList: "Tables in this diagram",
  tableCount: (count: number) => counted(count, "table", "tables"),
  columnCount: (count: number) => counted(count, "column", "columns"),
  relationshipCount: (count: number) => counted(count, "relationship", "relationships"),
  facts: "What the diagram has",
  noTables: "This diagram has no tables yet.",
  noGroup: "No group",
  enums: "Enums",
  valuesOf: (enumName: string) => `Values of ${enumName}`,
  noValues: "No values yet.",
  usedBy: "Used by",
  notUsed: "No column uses it.",
  /** A SQL Server identity column that does not count 1, 2, 3. */
  identityFrom: (seed: number, increment: number) => `Identity (from ${seed}, step ${increment})`,
  /** A diagram this browser does not hold (DC-01.5). */
  notInThisBrowser: "This diagram is not in this browser.",
  notInThisBrowserText:
    "Docs of a diagram kept in a browser open only in that browser. If you have the diagram's file, open it here.",
};
