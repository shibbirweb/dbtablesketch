// How PostgreSQL writes a name, for the SQL export and for the type names the SQL import reads
// (`postgresql_names.rs` in the Rust core).

/** Words PostgreSQL reserves; a name spelled like one is quoted. */
const reservedWords = new Set(
  (
    "all analyse analyze and any array as asc asymmetric authorization binary both case cast check " +
    "collate collation column concurrently constraint create cross current_catalog current_date " +
    "current_role current_schema current_time current_timestamp current_user default deferrable " +
    "desc distinct do else end except false fetch for foreign freeze from full grant group having " +
    "ilike in initially inner intersect into is isnull join lateral leading left like limit " +
    "localtime localtimestamp natural not notnull null offset on only or order outer overlaps " +
    "placing primary references returning right select session_user similar some symmetric " +
    "system_user table tablesample then to trailing true union unique user using variadic verbose " +
    "when where window with"
  ).split(" "),
);

const plainName = /^[a-z_][a-z0-9_$]*$/;

/**
 * Words PostgreSQL's grammar has a meaning of its own for where a type stands, so that only quotes
 * make them the name of a type: `"char"` is another type than `char`, and `position` is none.
 */
const wordsOfTypes = new Set(
  (
    "between bigint bit boolean char character coalesce dec decimal exists extract float greatest " +
    "grouping inout int integer least national nchar none normalize nullif out overlay position " +
    "precision real row setof smallint substring treat trim values"
  ).split(" "),
);

/** The name as PostgreSQL reads it back: bare, or in double quotes where it needs them. */
export function quotePostgresqlName(name: string): string {
  return plainName.test(name) && !reservedWords.has(name)
    ? name
    : `"${name.replaceAll('"', '""')}"`;
}

/** Whether PostgreSQL reserves the word, given in lower case. */
export function isPostgresqlReservedWord(word: string): boolean {
  return reservedWords.has(word);
}

/** A type's name that was written in quotes: it keeps them where it is another type without. */
export function quotePostgresqlTypeName(name: string): string {
  return wordsOfTypes.has(name) ? `"${name}"` : quotePostgresqlName(name);
}
