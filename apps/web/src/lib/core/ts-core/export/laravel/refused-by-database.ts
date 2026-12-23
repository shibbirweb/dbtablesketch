// What a diagram may hold and its database refuses (EX-03.5), which would stop every migration after
// it: the migrations are written from a copy without it, and the table's file says what is different.
import type {
  Column,
  ColumnType,
  Diagram,
  Enum,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";

import { primaryKeyColumnIds } from "../primary-key";
import type { LaravelDialect } from "./laravel-column-types";

/** What stands for an enum without values: a text of any value, which may have a key and a default. */
const enumStandIn: ColumnType = { name: "varchar", params: [255], array_dims: 0 };

/**
 * The actions of a foreign key the database refuses: MySQL takes no `SET NULL` on a column that is
 * never null. Without it the row of the other table cannot be deleted, which is what the action
 * comes to on such a column elsewhere.
 */
export function refusedActions(
  relationship: Relationship,
  from: Table,
  laravel: LaravelDialect,
): ("on_delete" | "on_update")[] {
  if (laravel.takesSetNullOnRequiredColumns) {
    return [];
  }
  const primaryKey = primaryKeyColumnIds(from);
  const isRequired = from.columns.some(
    (column) =>
      relationship.from.column_ids.includes(column.id) &&
      (!column.nullable || column.auto_increment || primaryKey.includes(column.id)),
  );
  return isRequired
    ? (["on_delete", "on_update"] as const).filter((action) => relationship[action] === "set_null")
    : [];
}

/** Whether the column's type is an enum or a set without values that the database refuses. */
export function isRefusedEnum(
  { type }: Column,
  enums: readonly Enum[],
  laravel: LaravelDialect,
): boolean {
  if (laravel.takesEnumsWithoutValues || type.array_dims > 0) {
    return false;
  }
  if ("enum_id" in type) {
    return !enums.find((namedEnum) => namedEnum.id === type.enum_id)?.values.length;
  }
  return /^(enum|set)$/i.test(type.name) && !type.values?.length;
}

/** The diagram as its database takes it. */
export function documentWithoutRefused(document: Diagram, laravel: LaravelDialect): Diagram {
  const { enums } = document.schema;
  const tablesById = new Map(document.schema.tables.map((table) => [table.id, table]));
  const tables = document.schema.tables.map((table) => ({
    ...table,
    columns: table.columns.map((column) =>
      isRefusedEnum(column, enums, laravel) ? { ...column, type: enumStandIn } : column,
    ),
  }));
  const relationships = document.schema.relationships.map((relationship) => {
    const from = tablesById.get(relationship.from.table_id);
    const refused = from ? refusedActions(relationship, from, laravel) : [];
    return refused.length === 0
      ? relationship
      : { ...relationship, ...Object.fromEntries(refused.map((action) => [action, null])) };
  });
  return { ...document, schema: { ...document.schema, tables, relationships } };
}
