// Column templates (CO-21.1, the design preview's feature 30): common column sets in the
// dialect's types, which the Templates menu beside Add column adds as one undo step. Both the
// real Tables list and the design preview read them from here, so they add the same columns.
import type { Column, ColumnType, Dialect } from "@dbtablesketch/core-protocol";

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

/** Whose types and functions a template uses. */
export type TemplateRules = "mysql" | "postgresql" | "sqlite" | "sqlserver";

const templateRulesByDialect: Record<Dialect, TemplateRules> = {
  mysql: "mysql",
  mariadb: "mysql",
  postgresql: "postgresql",
  sqlite: "sqlite",
  sqlserver: "sqlserver",
};

/** The rules of a diagram's dialect: MariaDB shares MySQL's. */
export function templateRulesOf(dialect: Dialect | ""): TemplateRules {
  return dialect === "" ? "postgresql" : templateRulesByDialect[dialect];
}

/** What the templates' columns are made of under each dialect's rules. */
const templateParts: Record<
  TemplateRules,
  { idColumn: TemplateColumn; timestampType: string; now: string }
> = {
  mysql: {
    idColumn: templateColumn("id", "int", {
      isPrimaryKey: true,
      isUnsigned: true,
      isAutoIncrement: true,
    }),
    timestampType: "datetime",
    now: "CURRENT_TIMESTAMP",
  },
  postgresql: {
    idColumn: templateColumn("id", "uuid", {
      isPrimaryKey: true,
      defaultFunction: "gen_random_uuid()",
    }),
    timestampType: "timestamptz",
    now: "now()",
  },
  sqlite: {
    idColumn: templateColumn("id", "integer", { isPrimaryKey: true, isAutoIncrement: true }),
    timestampType: "datetime",
    now: "CURRENT_TIMESTAMP",
  },
  sqlserver: {
    idColumn: templateColumn("id", "int", { isPrimaryKey: true, isAutoIncrement: true }),
    timestampType: "datetime2",
    now: "sysdatetime()",
  },
};

/** The columns a template adds under a dialect's rules, in order. */
export function templateColumns(
  template: ColumnTemplateName,
  rules: TemplateRules,
): TemplateColumn[] {
  const { idColumn, timestampType, now } = templateParts[rules];
  switch (template) {
    case "id":
      return [idColumn];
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
 * The type fields of a new table's `id` (TB-02.1): the id template's `int unsigned` on MySQL and
 * MariaDB while the diagram's default column type is still the one it started with; none
 * otherwise, so the core gives it the default (DM-05.4).
 */
export function newKeyTypeFields(
  dialect: Dialect | "",
  defaultColumnType: ColumnType | null,
): Pick<Partial<Column>, "type" | "unsigned"> {
  const isDefaultUnchanged =
    defaultColumnType !== null &&
    "name" in defaultColumnType &&
    defaultColumnType.name === "bigint" &&
    defaultColumnType.params.length === 0 &&
    defaultColumnType.array_dims === 0;
  if (!isDefaultUnchanged || templateRulesOf(dialect) !== "mysql") {
    return {};
  }
  const { idColumn } = templateParts.mysql;
  return {
    type: { name: idColumn.type, params: [], array_dims: 0 },
    unsigned: idColumn.isUnsigned,
  };
}

/**
 * The template's columns the table does not have yet (matched by name, ignoring case); an empty
 * list means the menu shows the "already there" message and changes nothing.
 */
export function missingTemplateColumns(
  template: ColumnTemplateName,
  rules: TemplateRules,
  existingColumnNames: string[],
): TemplateColumn[] {
  const taken = new Set(existingColumnNames.map((name) => name.trim().toLowerCase()));
  return templateColumns(template, rules).filter((column) => !taken.has(column.name));
}

/** Whether the template's columns go first (the id key) rather than at the bottom. */
export function isAddedAtTop(template: ColumnTemplateName): boolean {
  return template === "id";
}

/** The undo label, in the preview's wording ("created_at, updated_at added to users"). */
export function templateUndoLabel(columns: { name: string }[], tableName: string): string {
  return `${columns.map((column) => column.name).join(", ")} added to ${tableName}`;
}
