//! The check that stands in for an enum's values in a dialect without enums (DB-10.8;
//! `values-check.ts` in the TypeScript core): `status IN ('draft', 'it''s')`.

/// Words `sqlite3` 3.51.0 refuses as a bare column name in a check, of the keywords at
/// <https://www.sqlite.org/lang_keywords.html>, and the three it reads there as today's date or
/// time.
const WORDS_NEEDING_QUOTES: &str = "add all alter and as autoincrement between case cast check \
    collate commit constraint create current_date current_time current_timestamp default \
    deferrable delete distinct drop else escape except exists foreign from group having in index \
    insert intersect into is isnull join limit not nothing notnull null on or order primary raise \
    references returning select set table then to transaction union unique update using values \
    when where";

fn needs_quotes(column_name: &str) -> bool {
    let has_plain_characters = column_name
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || character == '_');
    let starts_as_a_name = column_name
        .starts_with(|character: char| character.is_ascii_alphabetic() || character == '_');
    !has_plain_characters
        || !starts_as_a_name
        || WORDS_NEEDING_QUOTES
            .split_whitespace()
            .any(|word| word.eq_ignore_ascii_case(column_name))
}

/// The expression that lets the column hold only these values (`valuesCheckExpression`). The
/// name stays bare when it can, since MySQL reads a name in double quotes as text and the check
/// outlives a later switch to MySQL.
pub fn values_check_expression(column_name: &str, values: &[String]) -> String {
    let written_name = if needs_quotes(column_name) {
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
                values_check_expression(column_name, &["it's".to_string(), "b".to_string()]),
                format!("{written_name} IN ('it''s', 'b')")
            );
        }
    }
}
