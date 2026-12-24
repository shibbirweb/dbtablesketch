//! How `PostgreSQL` writes a name, for the SQL export, for the casts to an enum in defaults
//! (`operations/enum_casts.rs`), which every build has, and for the type names the SQL import
//! reads (`postgresql-names.ts` in the TypeScript core).

/// Words PostgreSQL reserves; a name spelled like one is quoted.
const RESERVED_WORDS: [&str; 101] = [
    "all",
    "analyse",
    "analyze",
    "and",
    "any",
    "array",
    "as",
    "asc",
    "asymmetric",
    "authorization",
    "binary",
    "both",
    "case",
    "cast",
    "check",
    "collate",
    "collation",
    "column",
    "concurrently",
    "constraint",
    "create",
    "cross",
    "current_catalog",
    "current_date",
    "current_role",
    "current_schema",
    "current_time",
    "current_timestamp",
    "current_user",
    "default",
    "deferrable",
    "desc",
    "distinct",
    "do",
    "else",
    "end",
    "except",
    "false",
    "fetch",
    "for",
    "foreign",
    "freeze",
    "from",
    "full",
    "grant",
    "group",
    "having",
    "ilike",
    "in",
    "initially",
    "inner",
    "intersect",
    "into",
    "is",
    "isnull",
    "join",
    "lateral",
    "leading",
    "left",
    "like",
    "limit",
    "localtime",
    "localtimestamp",
    "natural",
    "not",
    "notnull",
    "null",
    "offset",
    "on",
    "only",
    "or",
    "order",
    "outer",
    "overlaps",
    "placing",
    "primary",
    "references",
    "returning",
    "right",
    "select",
    "session_user",
    "similar",
    "some",
    "symmetric",
    "system_user",
    "table",
    "tablesample",
    "then",
    "to",
    "trailing",
    "true",
    "union",
    "unique",
    "user",
    "using",
    "variadic",
    "verbose",
    "when",
    "where",
    "window",
    "with",
];

/// Words `PostgreSQL`'s grammar has a meaning of its own for where a type stands, so that only
/// quotes make them the name of a type: `"char"` is another type than `char`, and `position` is
/// none.
#[cfg(feature = "import")]
const WORDS_OF_TYPES: [&str; 35] = [
    "between",
    "bigint",
    "bit",
    "boolean",
    "char",
    "character",
    "coalesce",
    "dec",
    "decimal",
    "exists",
    "extract",
    "float",
    "greatest",
    "grouping",
    "inout",
    "int",
    "integer",
    "least",
    "national",
    "nchar",
    "none",
    "normalize",
    "nullif",
    "out",
    "overlay",
    "position",
    "precision",
    "real",
    "row",
    "setof",
    "smallint",
    "substring",
    "treat",
    "trim",
    "values",
];

/// Whether a name is written bare: `[a-z_][a-z0-9_$]*`.
fn is_plain_name(name: &str) -> bool {
    let mut bytes = name.bytes();
    bytes
        .next()
        .is_some_and(|first| first.is_ascii_lowercase() || first == b'_')
        && bytes.all(|byte| {
            byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_' || byte == b'$'
        })
}

/// The name as `PostgreSQL` reads it back: bare, or in double quotes where it needs them.
pub fn quote_postgresql_name(name: &str) -> String {
    if is_plain_name(name) && !RESERVED_WORDS.contains(&name) {
        name.to_string()
    } else {
        format!("\"{}\"", name.replace('"', "\"\""))
    }
}

/// Whether `PostgreSQL` reserves the word, in any letter case.
pub(crate) fn is_postgresql_reserved_word(word: &str) -> bool {
    RESERVED_WORDS.contains(&word.to_ascii_lowercase().as_str())
}

/// A type's name that was written in quotes: it keeps them where it is another type without.
#[cfg(feature = "import")]
pub fn quote_postgresql_type_name(name: &str) -> String {
    if WORDS_OF_TYPES.contains(&name) {
        format!("\"{name}\"")
    } else {
        quote_postgresql_name(name)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_reserved_word_or_a_name_that_is_not_plain_is_quoted() {
        for (name, quoted) in [
            ("order_status", "order_status"),
            ("order", "\"order\""),
            ("Sales", "\"Sales\""),
            ("with\"quote", "\"with\"\"quote\""),
            ("", "\"\""),
        ] {
            assert_eq!(quote_postgresql_name(name), quoted);
        }
    }

    #[cfg(feature = "import")]
    #[test]
    fn a_type_name_keeps_the_quotes_that_make_it_another_type() {
        for (name, kept) in [
            ("text", "text"),
            ("citext", "citext"),
            ("Name", "\"Name\""),
            ("char", "\"char\""),
            ("position", "\"position\""),
            ("order", "\"order\""),
        ] {
            assert_eq!(quote_postgresql_type_name(name), kept);
        }
    }
}
