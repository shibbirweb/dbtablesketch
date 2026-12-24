//! The check that stands in for an enum's values in a dialect without enums (DB-10.8, DB-15.9;
//! `values-check.ts` in the TypeScript core): `status IN ('draft', 'it''s')`.

use crate::sqlite_reserved_words::holds_word;

/// Whether a column's name must be quoted in a check, given the words its dialect reserves.
pub(crate) fn needs_quotes(column_name: &str, words_needing_quotes: &str) -> bool {
    let has_plain_characters = column_name
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || character == '_');
    let starts_as_a_name = column_name
        .starts_with(|character: char| character.is_ascii_alphabetic() || character == '_');
    !has_plain_characters || !starts_as_a_name || holds_word(words_needing_quotes, column_name)
}

/// The expression that lets the column hold only these values (`valuesCheckExpression`). The
/// name stays bare when it can, since MySQL reads a name in double quotes as text and the check
/// outlives a later switch to MySQL.
pub fn values_check_expression(
    column_name: &str,
    values: &[String],
    words_needing_quotes: &str,
) -> String {
    let written_name = if needs_quotes(column_name, words_needing_quotes) {
        format!("\"{}\"", column_name.replace('"', "\"\""))
    } else {
        column_name.to_string()
    };
    let written_values: Vec<String> = values
        .iter()
        .map(|value| format!("'{}'", value.replace('\'', "''")))
        .collect();
    format!("{written_name} IN ({})", written_values.join(", "))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sqlite_reserved_words::WORDS_NEEDING_QUOTES;
    use crate::sqlserver_reserved_words::SQLSERVER_RESERVED_WORDS;

    // AC: DB-10.8
    #[test]
    fn a_check_quotes_only_the_names_sqlite_cannot_read_bare() {
        for (column_name, written_name) in [
            ("Status_2", "Status_2"),
            ("current_date", "\"current_date\""),
            ("Order", "\"Order\""),
            ("2nd", "\"2nd\""),
            ("first name", "\"first name\""),
            ("a\"b", "\"a\"\"b\""),
            ("état", "\"état\""),
        ] {
            assert_eq!(
                values_check_expression(
                    column_name,
                    &["it's".to_string(), "b".to_string()],
                    WORDS_NEEDING_QUOTES
                ),
                format!("{written_name} IN ('it''s', 'b')")
            );
        }
    }

    // AC: DB-15.9
    #[test]
    fn a_check_quotes_the_names_sql_server_reserves() {
        for (column_name, written_name) in [("Plan", "\"Plan\""), ("status", "status")] {
            assert_eq!(
                values_check_expression(column_name, &["a".to_string()], SQLSERVER_RESERVED_WORDS),
                format!("{written_name} IN ('a')")
            );
        }
    }
}
