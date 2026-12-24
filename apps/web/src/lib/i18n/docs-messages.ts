// The strings of the docs view (DC-01 to DC-07). They are a file of their own because only the docs'
// pages need them, and the start page's first load has a budget (PF-03.1).
function counted(count: number, one: string, many: string): string {
  return `${count.toLocaleString("en")} ${count === 1 ? one : many}`;
}

export const docsMessages = {
  pageTitle: (diagramName: string) => `${diagramName} docs`,
  bar: "Docs",
  backToDiagram: "Back to diagram",
  /** In an embed (DC-06.3): the same page in the app, in a new tab. */
  openInApp: "Open in DBTableSketch",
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
  /** A table's page (DC-02). */
  schema: "Schema",
  group: "Group",
  columns: "Columns",
  noColumns: "This table has no columns yet.",
  columnFields: {
    name: "Name",
    link: "Link",
    type: "Type",
    nullable: "Nullable",
    default: "Default",
    key: "Key",
    attributes: "Attributes",
    comment: "Comment",
  },
  yes: "Yes",
  no: "No",
  keys: { primary: "PK", unique: "UK", foreign: "FK" },
  /** Read out after `FK`, and its tooltip. */
  keyTo: (columnName: string) => `to ${columnName}`,
  indexes: "Indexes",
  indexFields: { name: "Name", columns: "Columns", kind: "Kind", method: "Method" },
  checks: "Checks",
  checkFields: { name: "Name", expression: "Expression", column: "Column" },
  references: "References",
  referencedBy: "Referenced by",
  onDelete: (action: string) => `on delete ${action}`,
  onUpdate: (action: string) => `on update ${action}`,
  noTableNamed: (tableName: string) => `No table named \`${tableName}\` in this diagram.`,
  noTableNamedText: "It may have been renamed or deleted since the link was made.",
  toOverview: "All tables",
  noColumnNamed: (columnName: string, tableName: string) =>
    `No column named \`${columnName}\` in \`${tableName}\`.`,
  /** The docs' own search (DC-03). */
  search: {
    open: "Search",
    title: "Search the docs",
    description: "Search tables and columns by name. Enter opens the chosen one.",
    field: "Search tables and columns",
    placeholder: "Find a table or a column...",
    results: "Results",
    hint: "Type a part of a name.",
    nothing: "Nothing matches.",
    found: (tables: number, columns: number) =>
      `${counted(tables, "table", "tables")}, ${counted(columns, "column", "columns")}`,
    firstOf: (shown: number, count: number) =>
      `first ${shown.toLocaleString("en")} of ${count.toLocaleString("en")}`,
  },
  /** Copying a link (DC-04.1). */
  copyLinkTo: (name: string) => `Copy link to ${name}`,
  copyLink: "Copy link",
  /** Back to the table or the column in the editor (DC-07.3, CO-16.2). */
  showOnCanvas: "Show on canvas",
  showNameOnCanvas: (name: string) => `Show ${name} on canvas`,
  /** A SQL Server identity column that does not count 1, 2, 3. */
  identityFrom: (seed: number, increment: number) => `Identity (from ${seed}, step ${increment})`,
  /** A diagram this browser does not hold (DC-01.5). */
  notInThisBrowser: "This diagram is not in this browser.",
  notInThisBrowserText:
    "Docs of a diagram kept in a browser open only in that browser. If you have the diagram's file, open it here.",
};
