// The check that stands in for an enum's values in a dialect without enums (DB-10.8):
// `status IN ('draft', 'it''s')`.

/**
 * Words `sqlite3` 3.51.0 refuses as a bare column name in a check, of the keywords at
 * https://www.sqlite.org/lang_keywords.html, and the three it reads there as today's date or time.
 */
const wordsNeedingQuotes: ReadonlySet<string> = new Set(
  (
    "add all alter and as autoincrement between case cast check collate commit constraint create " +
    "current_date current_time current_timestamp default deferrable delete distinct drop else " +
    "escape except exists foreign from group having in index insert intersect into is isnull join " +
    "limit not nothing notnull null on or order primary raise references returning select set " +
    "table then to transaction union unique update using values when where"
  ).split(" "),
);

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
