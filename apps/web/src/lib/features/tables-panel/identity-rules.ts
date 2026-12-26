// SQL Server's identity columns in the Tables list (CO-07), shared by the editor and the design
// preview: which types take one, whether a table has one already, and what the seed and increment
// fields accept. The cores have the same rule for the types, which the app cannot import; the
// shared catalog fixture keeps them alike.
import type { Column, Dialect, Table } from "@dbtablesketch/core-protocol";

import { identityMessages } from "#lib/i18n/identity-messages.ts";

import { typeText } from "./column-type-text.ts";

export type Identity = NonNullable<Column["identity"]>;

/** The identity of a column that was given none. */
export const defaultIdentity: Readonly<Identity> = { seed: 1, increment: 1 };

/** Dialects that call a counting column an identity column. */
const identityDialects: readonly string[] = ["postgresql", "sqlserver"];

export function callsItIdentity(dialect: Dialect | undefined): boolean {
  return dialect !== undefined && identityDialects.includes(dialect);
}

/** A whole number type, with parameters only when they leave it without decimals. */
const identityTypePattern =
  /^(tinyint|smallint|int|integer|bigint|decimal|numeric|dec)\s*(\(\s*\d+\s*(,\s*0\s*)?\))?$/i;

/** Whether a SQL Server column of this type, as its field writes it, takes an identity (CO-07.1). */
export function canBeIdentity(columnTypeText: string): boolean {
  return identityTypePattern.test(columnTypeText.trim());
}

/** A SQL Server column's seed and increment, or null when it does not count. */
export function identityOf(column: Pick<Column, "auto_increment" | "identity">): Identity | null {
  return column.identity ?? (column.auto_increment ? { ...defaultIdentity } : null);
}

/** Whether a SQL Server table has an identity column, so a new column cannot be one (CO-07.4). */
export function hasIdentityColumn(table: Table): boolean {
  return table.columns.some(
    (column) => identityOf(column) !== null && canBeIdentity(typeText(column.type)),
  );
}

/** What the two fields say: the identity, or which field is refused and why (CO-07.2). */
export type EnteredIdentity =
  { identity: Identity } | { refusedField: keyof Identity; reason: string };

function wholeNumber(text: string): number | null {
  const trimmedText = text.trim();
  const number = Number(trimmedText);
  return /^[+-]?\d+$/.test(trimmedText) && Number.isSafeInteger(number) ? number || 0 : null;
}

export function enteredIdentity(seedText: string, incrementText: string): EnteredIdentity {
  const seed = wholeNumber(seedText);
  if (seed === null) {
    return { refusedField: "seed", reason: identityMessages.seedNotWhole };
  }
  const increment = wholeNumber(incrementText);
  if (increment === null) {
    return { refusedField: "increment", reason: identityMessages.incrementNotWhole };
  }
  if (increment === 0) {
    return { refusedField: "increment", reason: identityMessages.incrementIsZero };
  }
  return { identity: { seed, increment } };
}

export function isSameIdentity(first: Identity, second: Identity): boolean {
  return first.seed === second.seed && first.increment === second.increment;
}
