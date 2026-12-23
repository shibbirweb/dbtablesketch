// The words SQL Server does not read as a plain name, for the values check (DB-15.9).

/**
 * Transact-SQL's reserved keywords, from
 * https://learn.microsoft.com/en-us/sql/t-sql/language-elements/reserved-keywords-transact-sql
 * (read 2026-12-23), without `within group`, which is two words. Some are likely column names
 * (`plan`, `file`, `user`, `public`).
 */
export const sqlserverReservedWords: ReadonlySet<string> = new Set(
  (
    "add all alter and any as asc authorization backup begin between break browse bulk by " +
    "cascade case check checkpoint close clustered coalesce collate column commit compute " +
    "constraint contains containstable continue convert create cross current current_date " +
    "current_time current_timestamp current_user cursor database dbcc deallocate declare " +
    "default delete deny desc disk distinct distributed double drop dump else end errlvl " +
    "escape except exec execute exists exit external fetch file fillfactor for foreign " +
    "freetext freetexttable from full function goto grant group having holdlock identity " +
    "identity_insert identitycol if in index inner insert intersect into is join key kill " +
    "label left like lineno load merge national nocheck nonclustered not null nullif of off " +
    "offsets on open opendatasource openquery openrowset openxml option or order outer over " +
    "percent pivot plan precision primary print proc procedure public raiserror read " +
    "readtext reconfigure references replication restore restrict return revert revoke right " +
    "rollback rowcount rowguidcol rule save schema securityaudit select " +
    "semantickeyphrasetable semanticsimilaritydetailstable semanticsimilaritytable " +
    "session_user set setuser shutdown some statistics system_user table tablesample " +
    "textsize then to top tran transaction trigger truncate try_convert tsequal union unique " +
    "unpivot update updatetext use user values varying view waitfor when where while with " +
    "writetext"
  ).split(" "),
);
