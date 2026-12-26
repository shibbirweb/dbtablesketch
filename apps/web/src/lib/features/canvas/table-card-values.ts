// The core's table render data as the shared table card's values (11-ui-architecture.md, Design
// preview parity), so the real canvas draws the same card as the design preview.
import type { ColumnRender, Default, TableRender } from "@dbtablesketch/core-protocol";

import type {
  KeyIcon,
  TableCardColumn,
  TableCardTable,
} from "#lib/features/canvas-ui/table-card/table-card-model.ts";
import type { WidthTable } from "#lib/features/canvas-ui/table-card/table-width.ts";

import { tableColorStyle } from "./table-colors.ts";

function keyIconOf(column: ColumnRender): KeyIcon {
  if (column.primary_key) {
    return "primary";
  }
  if (column.foreign_key) {
    return "foreign";
  }
  if (column.unique) {
    return "unique";
  }
  return column.indexed ? "index" : null;
}

/** `color` is the CSS color to draw it in: its own, unless compare mode marks it (VH-05.2). */
export function cardTableOf(
  table: TableRender,
  width: number,
  color: string = tableColorStyle(table.color),
): TableCardTable {
  return {
    id: table.id,
    name: table.name,
    schemaName: table.schema_name,
    color,
    comment: table.comment,
    hasComment: table.has_comment,
    width,
    columnCount: table.column_count,
    isCollapsed: table.collapsed,
    isLocked: table.locked,
  };
}

/** A default as the `=` badge's tooltip writes it: the value, or the expression. */
export function defaultShownText(value: Default): string {
  switch (value.kind) {
    case "null":
      return "NULL";
    case "string":
      return `'${value.value}'`;
    default:
      return String(value.value);
  }
}

/** An enum's type without its values (`enum`, `set`, a PostgreSQL enum's name). */
function enumTypeNameOf(column: ColumnRender): string {
  return column.type.replace(/\(.*\)$/, "");
}

export function cardColumnOf(column: ColumnRender): TableCardColumn {
  return {
    id: column.id,
    name: column.name,
    typeText: column.type,
    isNullable: column.nullable,
    keyIcon: keyIconOf(column),
    comment: column.comment,
    hasComment: column.has_comment,
    ...(column.enum_values
      ? { enumValues: column.enum_values, enumTypeName: enumTypeNameOf(column) }
      : {}),
    // The AI and `=` badges (CO-04.3), as the design preview shows them.
    isAutoIncrement: column.auto_increment,
    ...(column.identity ? { identity: column.identity } : {}),
    ...(column.default ? { defaultValue: defaultShownText(column.default) } : {}),
    // The CK badge (CO-20.3).
    checks: column.checks,
  };
}

/**
 * The table as the shared width rules read it (TB-11.3, TB-11.4). An enum counts its type name
 * only, as the design preview does: the card cuts its values short anyway (CO-09.4). The AI, `=`
 * and CK badges count too.
 */
export function widthTableOf(table: TableRender): WidthTable {
  return {
    name: table.name,
    schemaName: table.schema_name,
    comment: table.comment,
    columns: table.columns.map((column) => ({
      name: column.name,
      type: column.enum_values ? enumTypeNameOf(column) : column.type,
      isNullable: column.nullable,
      comment: column.comment,
      isAutoIncrement: column.auto_increment,
      hasDefault: column.default !== null,
      hasCheck: column.checks.length > 0,
    })),
  };
}
