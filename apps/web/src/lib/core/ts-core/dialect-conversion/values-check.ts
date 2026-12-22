// The check that stands in for an enum's values in a dialect without enums (DB-10.8):
// `status IN ('draft', 'it''s')`.

import { wordsNeedingQuotes } from "../sqlite-reserved-words";

/**
 * A column's name in a check. It stays bare when it can, since MySQL reads a name in double quotes
 * as text and the check outlives a later switch to MySQL.
 */
function checkedColumnName(columnName: string): string {
  const isBare =
    /^[a-z_][a-z0-9_]*$/i.test(columnName) && !wordsNeedingQuotes.has(columnName.toLowerCase());
  return isBare ? columnName : `"${columnName.replaceAll('"', '""')}"`;
}

/** The expression that lets the column hold only these values. */
export function valuesCheckExpression(columnName: string, values: string[]): string {
  const writtenValues = values.map((value) => `'${value.replaceAll("'", "''")}'`);
  return `${checkedColumnName(columnName)} IN (${writtenValues.join(", ")})`;
}
