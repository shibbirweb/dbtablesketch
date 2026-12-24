// A table's name as text with its schema before it (DB-09.3), where a name stands for a table:
// labels, tooltips, the relationship popup and the command palette.

/** `core.users`, or the name alone for a table without a schema to show. */
export function nameWithSchema(tableName: string, schemaName: string | null | undefined): string {
  return schemaName ? `${schemaName}.${tableName}` : tableName;
}

/** The same for an entry of the light index or a table's render data, empty for none. */
export function shownNameOf(
  table: { name: string; schema_name: string | null } | undefined,
): string {
  return table ? nameWithSchema(table.name, table.schema_name) : "";
}
