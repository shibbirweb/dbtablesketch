// Identity columns (CO-07): SQL Server's columns that count by themselves, from a seed and by an
// increment. Such a column has both `auto_increment` and `identity`; a file may have only one of
// them, which counts as `(1,1)`.
import type { Column, ColumnType, Dialect, Table } from "@dbtablesketch/core-protocol";

import type { ChangeRecorder } from "./change-recorder";
import { CoreFailure } from "./core-failure";
import { findCatalogType } from "./type-catalog";

/** The identity of a column that is given none. */
export const defaultIdentity: Readonly<NonNullable<Column["identity"]>> = { seed: 1, increment: 1 };

type IdentityFields = Pick<Column, "auto_increment" | "identity">;

/** Whether the dialect's counting columns are identity columns with a seed and an increment. */
export function hasIdentityColumns(dialect: Dialect): boolean {
  return dialect === "sqlserver";
}

/**
 * Whether a column of this SQL Server type can be an identity column: the types the catalog marks,
 * a decimal only without decimals (CO-07.1).
 */
export function canBeIdentity(type: ColumnType): boolean {
  return (
    "name" in type &&
    type.array_dims === 0 &&
    (type.params[1] ?? 0) === 0 &&
    findCatalogType("sqlserver", type.name)?.supports.includes("identity") === true
  );
}

/** Whether a SQL Server column is an identity column by either of its two fields. */
export function isIdentityColumn(column: IdentityFields): boolean {
  return column.auto_increment || column.identity !== null;
}

/** The seed and increment the canvas shows for a SQL Server identity column (CO-07.3). */
export function shownIdentity(column: IdentityFields, dialect: Dialect): Column["identity"] {
  return hasIdentityColumns(dialect) && isIdentityColumn(column)
    ? { ...(column.identity ?? defaultIdentity) }
    : null;
}

/** The table's identity columns that the database takes as such, by their types. */
export function identityColumns(table: Table): Column[] {
  return table.columns.filter((column) => isIdentityColumn(column) && canBeIdentity(column.type));
}

/** Both fields with the identity on, keeping the seed and increment there are, or off. */
export function identityFields({ identity }: IdentityFields, isOn: boolean): IdentityFields {
  return { auto_increment: isOn, identity: isOn ? (identity ?? { ...defaultIdentity }) : null };
}

/** The column with the field it was given without the other filled in. */
export function withCompleteIdentity(column: Column, dialect: Dialect): Column {
  return hasIdentityColumns(dialect) && isIdentityColumn(column)
    ? { ...column, ...identityFields(column, true) }
    : column;
}

/**
 * Fails with `conflict` when the column cannot be made its table's identity column: its type does
 * not count, or the table has one already (CO-07.4). Files opened with two keep them, and
 * validation reports it.
 */
function requireIdentityAllowed(table: Table, column: Column): void {
  if (!canBeIdentity(column.type)) {
    throw new CoreFailure(
      "conflict",
      `Column ${column.name} cannot be an identity column; its type must be a whole number`,
      { id: table.id, column_id: column.id },
    );
  }
  const existing = identityColumns(table).find((other) => other.id !== column.id);
  if (existing) {
    throw new CoreFailure(
      "conflict",
      `Table ${table.name} already has an identity column (${existing.name}); a table can have only one`,
      { id: table.id, column_id: existing.id },
    );
  }
}

/** The column of a `column.add` with its two fields in step; `table` does not have it yet. */
export function settledNewIdentity(table: Table, column: Column, dialect: Dialect): Column {
  if (hasIdentityColumns(dialect) && isIdentityColumn(column)) {
    requireIdentityAllowed(table, column);
  }
  return withCompleteIdentity(column, dialect);
}

/**
 * Keeps the two fields of a column in step after `column.update`, whichever of them `fields` sets;
 * `auto_increment` decides when it sets both. A new type that cannot count turns the identity off.
 */
export function settleUpdatedIdentity(
  table: Table,
  before: Column,
  updated: Column,
  fields: Partial<Column>,
  dialect: Dialect,
  recorder: ChangeRecorder,
): void {
  if (!hasIdentityColumns(dialect)) {
    return;
  }
  const requested =
    fields.auto_increment ?? (fields.identity === undefined ? undefined : fields.identity !== null);
  const hasNewType = JSON.stringify(updated.type) !== JSON.stringify(before.type);
  if (requested === undefined && !hasNewType) {
    return;
  }
  const wasIdentity = isIdentityColumn(before);
  let isOn = requested ?? wasIdentity;
  if (isOn && requested === undefined) {
    isOn = canBeIdentity(updated.type);
  } else if (isOn && (hasNewType || !wasIdentity)) {
    requireIdentityAllowed(table, updated);
  }
  const { auto_increment, identity } = identityFields(updated, isOn);
  recorder.setField(updated, "auto_increment", auto_increment);
  recorder.setField(updated, "identity", identity);
}
