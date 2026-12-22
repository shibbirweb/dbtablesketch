// The words SQLite does not read as a plain name, shared by the values check (DB-10.8) and the SQL
// writer (DB-10.5).

/**
 * Words `sqlite3` 3.51.0 refuses as a bare column name in a check, of the keywords at
 * https://www.sqlite.org/lang_keywords.html, and the three it reads there as today's date or time.
 */
export const wordsNeedingQuotes: ReadonlySet<string> = new Set(
  (
    "add all alter and as autoincrement between case cast check collate commit constraint create " +
    "current_date current_time current_timestamp default deferrable delete distinct drop else " +
    "escape except exists foreign from group having in index insert intersect into is isnull join " +
    "limit not nothing notnull null on or order primary raise references returning select set " +
    "table then to transaction union unique update using values when where"
  ).split(" "),
);

/**
 * Words `sqlite3` 3.51.0 refuses in a bare type name: the same ones and eight it takes as a column
 * name in a check.
 */
export const typeWordsNeedingQuotes: ReadonlySet<string> = new Set([
  ...wordsNeedingQuotes,
  ..."cross full indexed inner left natural outer right".split(" "),
]);
