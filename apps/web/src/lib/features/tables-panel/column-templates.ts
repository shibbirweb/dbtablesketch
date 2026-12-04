// Column templates (CO-21.1, the design preview's feature 30): common column sets in the
// dialect's types, which the Templates menu beside Add column adds as one undo step. Both the
// real Tables list and the design preview read them from here, so they add the same columns.

export type ColumnTemplateName = "id" | "timestamps" | "softDelete";

export const columnTemplateNames: ColumnTemplateName[] = ["id", "timestamps", "softDelete"];

/** A column a template adds, in plain fields each page turns into its own column shape. */
export type TemplateColumn = {
  name: string;
  /** The type as typed, without parameters (`int`, `uuid`, `datetime`, `timestamptz`). */
  type: string;
  isPrimaryKey: boolean;
  isNullable: boolean;
  isUnsigned: boolean;
  isAutoIncrement: boolean;
  /** A function the dialect knows (`now()`), or null for no default. */
  defaultFunction: string | null;
};

function templateColumn(
  name: string,
  type: string,
  fields: Partial<Omit<TemplateColumn, "name" | "type">> = {},
): TemplateColumn {
  return {
    name,
    type,
    isPrimaryKey: false,
    isNullable: false,
    isUnsigned: false,
    isAutoIncrement: false,
    defaultFunction: null,
    ...fields,
  };
}

/** The columns a template adds on a MySQL or a PostgreSQL diagram, in order. */
export function templateColumns(template: ColumnTemplateName, isMysql: boolean): TemplateColumn[] {
  const timestampType = isMysql ? "datetime" : "timestamptz";
  const now = isMysql ? "CURRENT_TIMESTAMP" : "now()";
  switch (template) {
    case "id":
      return [
        isMysql
          ? templateColumn("id", "int", {
              isPrimaryKey: true,
              isUnsigned: true,
              isAutoIncrement: true,
            })
          : templateColumn("id", "uuid", {
              isPrimaryKey: true,
              defaultFunction: "gen_random_uuid()",
            }),
      ];
    case "timestamps":
      return [
        templateColumn("created_at", timestampType, { defaultFunction: now }),
        templateColumn("updated_at", timestampType, { defaultFunction: now }),
      ];
    case "softDelete":
      return [templateColumn("deleted_at", timestampType, { isNullable: true })];
  }
}

/**
 * The template's columns the table does not have yet (matched by name, ignoring case); an empty
 * list means the menu shows the "already there" message and changes nothing.
 */
export function missingTemplateColumns(
  template: ColumnTemplateName,
  isMysql: boolean,
  existingColumnNames: string[],
): TemplateColumn[] {
  const taken = new Set(existingColumnNames.map((name) => name.trim().toLowerCase()));
  return templateColumns(template, isMysql).filter((column) => !taken.has(column.name));
}

/** Whether the template's columns go first (the id key) rather than at the bottom. */
export function isAddedAtTop(template: ColumnTemplateName): boolean {
  return template === "id";
}

/** The undo label, in the preview's wording ("created_at, updated_at added to users"). */
export function templateUndoLabel(columns: { name: string }[], tableName: string): string {
  return `${columns.map((column) => column.name).join(", ")} added to ${tableName}`;
}
