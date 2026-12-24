// The words of the Schema field in the table's settings (DB-09.1, DB-09.2), apart from `en.ts`
// since the field loads when it is first shown.
const counted = (tableCount: number) => (tableCount === 1 ? "1 table" : `${tableCount} tables`);

export const schemaMessages = {
  field: "Schema",
  several: "Several schemas",
  add: "New schema",
  nameOfNew: "Name of the new schema",
  nameOf: (schemaName: string) => `New name of schema ${schemaName}`,
  namePlaceholder: "e.g. accounts",
  rename: "Rename",
  renameSchema: (schemaName: string) => `Rename schema ${schemaName}`,
  delete: "Delete",
  deleteSchema: (schemaName: string) => `Delete schema ${schemaName}`,
  deleteTitle: (schemaName: string) => `Delete schema ${schemaName}?`,
  deleteQuestion: (tableCount: number, defaultName: string) =>
    `${counted(tableCount)} will move to ${defaultName}, the default schema.`,
  confirmDelete: "Delete schema",
  cancel: "Cancel",
  // Undo labels, the same on both pages.
  labels: {
    moved: (tableNames: readonly string[], schemaName: string) =>
      tableNames.length === 1
        ? `Table ${tableNames[0]} moved to schema ${schemaName}`
        : `${counted(tableNames.length)} moved to schema ${schemaName}`,
    added: (schemaName: string) => `Schema ${schemaName} added`,
    renamed: (before: string, after: string) => `Schema ${before} renamed to ${after}`,
    deleted: (schemaName: string) => `Schema ${schemaName} deleted`,
  },
};
