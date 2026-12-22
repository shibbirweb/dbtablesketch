//! The check that stands in for an enum's values in a dialect without enums (DB-10.8;
//! `values-check.ts` in the TypeScript core): `status IN ('draft', 'it''s')`.

use crate::sqlite_reserved_words::needs_quotes_as_name;

fn needs_quotes(column_name: &str) -> bool {
    let has_plain_characters = column_name
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || character == '_');
    let starts_as_a_name = column_name
        .starts_with(|character: char| character.is_ascii_alphabetic() || character == '_');
    !has_plain_characters || !starts_as_a_name || needs_quotes_as_name(column_name)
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
