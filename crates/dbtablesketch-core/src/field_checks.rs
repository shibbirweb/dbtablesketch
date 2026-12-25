//! Checks for the fields a request or operation sets (`field-checks.ts` in the TypeScript core):
//! one check per field name, and the same `invalid_op` failures and messages.

use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};

use crate::protocol::{CoreFailure, ErrorCode};

/// Whether a value is allowed for one field.
pub type FieldCheck = fn(&Value) -> bool;

/// The fields of `Settings` and what each one accepts (`settingsFieldChecks`).
pub const SETTINGS_FIELD_CHECKS: [(&str, FieldCheck); 6] = [
    ("default_table_color", is_table_color_setting),
    ("default_column_type", is_column_type),
    ("comments_collapsed", Value::is_boolean),
    ("autosave_seconds", is_whole_number_or_null),
    ("relationship_style", is_relationship_style),
    ("code_relationships", is_code_relationships),
];

/// The fields `diagram.update` can set (`diagramFieldChecks`).
pub const DIAGRAM_FIELD_CHECKS: [(&str, FieldCheck); 2] = [
    ("name", is_non_blank_text),
    ("description", Value::is_string),
];

/// The fields of a schema (`schemaFieldChecks`), for `schema.add` and `schema.update`.
pub const SCHEMA_FIELD_CHECKS: [(&str, FieldCheck); 2] =
    [("name", is_non_empty_text), ("comment", Value::is_string)];

/// The fields of an enum (`enumFieldChecks`), for `enum.add` and `enum.update`.
pub const ENUM_FIELD_CHECKS: [(&str, FieldCheck); 4] = [
    ("name", is_non_empty_text),
    ("schema_id", is_non_empty_text_or_null),
    ("values", is_enum_value_list),
    ("comment", Value::is_string),
];

/// The fields `index.update` can set (`indexFieldChecks`).
pub const INDEX_FIELD_CHECKS: [(&str, FieldCheck); 5] = [
    ("name", is_text_or_null),
    ("kind", is_index_kind),
    ("method", is_text_or_null),
    ("parts", is_index_part_list),
    ("comment", Value::is_string),
];

/// The fields `check.update` can set (`checkFieldChecks`). A file with an empty expression does not
/// open, so there is none in a diagram; one of blanks is an issue (CO-20.7).
pub const CHECK_FIELD_CHECKS: [(&str, FieldCheck); 2] =
    [("name", is_text_or_null), ("expression", is_non_empty_text)];

/// The fields `relationship.update` can set (`relationshipFieldChecks`).
pub const RELATIONSHIP_FIELD_CHECKS: [(&str, FieldCheck); 8] = [
    ("kind", is_relationship_kind),
    ("from_optional", Value::is_boolean),
    ("to_optional", Value::is_boolean),
    ("on_delete", is_referential_action_or_null),
    ("on_update", is_referential_action_or_null),
    ("name", is_text_or_null),
    ("color", is_color_or_null),
    ("comment", Value::is_string),
];

/// The fields of a new relationship (`buildRelationship` in `defaults.ts`): the editable ones,
/// its id and its two ends.
pub const NEW_RELATIONSHIP_FIELD_CHECKS: [(&str, FieldCheck); 11] = [
    ("id", is_non_empty_text),
    ("kind", is_relationship_kind),
    ("from_optional", Value::is_boolean),
    ("to_optional", Value::is_boolean),
    ("on_delete", is_referential_action_or_null),
    ("on_update", is_referential_action_or_null),
    ("name", is_text_or_null),
    ("color", is_color_or_null),
    ("comment", Value::is_string),
    ("from", is_relationship_end),
    ("to", is_relationship_end),
];

/// The fields of a group (`groupFieldChecks`), for `group.add` and `group.update`.
pub const GROUP_FIELD_CHECKS: [(&str, FieldCheck); 3] = [
    ("name", Value::is_string),
    ("color", is_color_or_null),
    ("comment", Value::is_string),
];

/// The fields of a note (`noteFieldChecks`), for `note.add` and `note.update`.
pub const NOTE_FIELD_CHECKS: [(&str, FieldCheck); 5] = [
    ("name", is_text_or_null),
    ("content", Value::is_string),
    ("color", is_non_empty_text),
    ("font_size", is_font_size),
    ("group_id", is_non_empty_text_or_null),
];

/// The fields `table.update` can set (`tableFieldChecks`).
pub const TABLE_FIELD_CHECKS: [(&str, FieldCheck); 5] = [
    ("name", Value::is_string),
    ("comment", Value::is_string),
    ("color", is_color_or_null),
    ("alias", is_text_or_null),
    ("schema_id", is_non_empty_text_or_null),
];

/// The fields of a new table (`newTableFieldChecks` in `defaults.ts`): the editable ones, its
/// id, group and contents.
pub const NEW_TABLE_FIELD_CHECKS: [(&str, FieldCheck); 11] = [
    ("id", is_non_empty_text),
    ("name", Value::is_string),
    ("comment", Value::is_string),
    ("color", is_color_or_null),
    ("alias", is_text_or_null),
    ("schema_id", is_non_empty_text_or_null),
    ("group_id", is_non_empty_text_or_null),
    ("columns", Value::is_array),
    ("indexes", is_index_list),
    ("checks", is_check_list),
    ("records", is_records_or_null),
];

/// The fields `column.update` can set (`columnFieldChecks`).
pub const COLUMN_FIELD_CHECKS: [(&str, FieldCheck); 11] = [
    ("name", Value::is_string),
    ("type", is_column_type),
    ("nullable", Value::is_boolean),
    ("primary_key", Value::is_boolean),
    ("unique", Value::is_boolean),
    ("auto_increment", Value::is_boolean),
    ("identity", is_identity_or_null),
    ("unsigned", Value::is_boolean),
    ("default", is_default_or_null),
    ("checks", is_check_list),
    ("comment", Value::is_string),
];

/// The fields of a new column: the editable ones and its id.
pub const NEW_COLUMN_FIELD_CHECKS: [(&str, FieldCheck); 12] = [
    ("id", is_non_empty_text),
    ("name", Value::is_string),
    ("type", is_column_type),
    ("nullable", Value::is_boolean),
    ("primary_key", Value::is_boolean),
    ("unique", Value::is_boolean),
    ("auto_increment", Value::is_boolean),
    ("identity", is_identity_or_null),
    ("unsigned", Value::is_boolean),
    ("default", is_default_or_null),
    ("checks", is_check_list),
    ("comment", Value::is_string),
];

/// Checks every given field against its check; a field without one, or a value its check
/// refuses, fails with `invalid_op`. `place` starts the message, such as `new`.
pub fn check_fields<'value>(
    fields: &'value Value,
    checks: &[(&str, FieldCheck)],
    place: &str,
) -> Result<&'value Map<String, Value>, CoreFailure> {
    let Some(given) = fields.as_object() else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            format!("{place}: expected an object of fields"),
        ));
    };
    for (key, value) in given {
        let field_details = || Map::from_iter([("field".to_string(), json!(key))]);
        let Some((_, check)) = checks.iter().find(|(name, _)| name == key) else {
            return Err(CoreFailure::with_details(
                ErrorCode::InvalidOp,
                format!("{place}: {key} is not a field that can be set"),
                field_details(),
            ));
        };
        if !check(value) {
            return Err(CoreFailure::with_details(
                ErrorCode::InvalidOp,
                format!("{place}: {key} has an invalid value"),
                field_details(),
            ));
        }
    }
    Ok(given)
}

/// A string with at least one character.
pub fn is_non_empty_text(value: &Value) -> bool {
    value.as_str().is_some_and(|text| !text.is_empty())
}

/// A string that is not empty after trimming spaces (DM-08.3: a diagram needs a name). Trims the
/// same characters as JavaScript's `String.prototype.trim`, which also counts the byte order mark.
pub fn is_non_blank_text(value: &Value) -> bool {
    value.as_str().is_some_and(|text| {
        !text
            .trim_matches(|character: char| character.is_whitespace() || character == '\u{feff}')
            .is_empty()
    })
}

/// A finite number.
pub fn is_finite_number(value: &Value) -> bool {
    value.as_f64().is_some_and(f64::is_finite)
}

/// A whole number of 0 or more.
pub fn is_whole_number(value: &Value) -> bool {
    value
        .as_f64()
        .is_some_and(|number| number.fract() == 0.0 && number >= 0.0)
}

fn is_whole_number_or_null(value: &Value) -> bool {
    value.is_null() || is_whole_number(value)
}

/// A CSS hex color of three or six digits, such as `#3b82f6`.
pub fn is_color(value: &Value) -> bool {
    let Some(digits) = value.as_str().and_then(|text| text.strip_prefix('#')) else {
        return false;
    };
    (digits.len() == 3 || digits.len() == 6)
        && digits
            .chars()
            .all(|character| character.is_ascii_hexdigit())
}

fn is_table_color_setting(value: &Value) -> bool {
    value.as_str() == Some("auto") || is_color(value)
}

fn is_relationship_style(value: &Value) -> bool {
    matches!(value.as_str(), Some("labels" | "crows_foot"))
}

fn is_code_relationships(value: &Value) -> bool {
    matches!(value.as_str(), Some("separate" | "in_column"))
}

fn is_text_or_null(value: &Value) -> bool {
    value.is_null() || value.is_string()
}

fn is_non_empty_text_or_null(value: &Value) -> bool {
    value.is_null() || is_non_empty_text(value)
}

fn is_color_or_null(value: &Value) -> bool {
    value.is_null() || is_color(value)
}

/// The number of keys of an object, or `None` for anything else.
fn key_count(value: &Value) -> Option<usize> {
    value.as_object().map(Map::len)
}

/// One value of an enum: a non-empty `name` and a `comment` (`isEnumValue`).
fn is_enum_value(value: &Value) -> bool {
    key_count(value) == Some(2) && is_non_empty_text(&value["name"]) && value["comment"].is_string()
}

fn is_enum_value_list(value: &Value) -> bool {
    value
        .as_array()
        .is_some_and(|values| values.iter().all(is_enum_value))
}

fn is_relationship_kind(value: &Value) -> bool {
    matches!(
        value.as_str(),
        Some("many_to_one" | "one_to_one" | "many_to_many")
    )
}

fn is_referential_action_or_null(value: &Value) -> bool {
    value.is_null()
        || matches!(
            value.as_str(),
            Some("cascade" | "restrict" | "set_null" | "set_default" | "no_action")
        )
}

/// One end of a new relationship: a table id and at least one column id
/// (`relationshipEndCheck` in `defaults.ts`).
fn is_relationship_end(value: &Value) -> bool {
    key_count(value) == Some(2)
        && is_non_empty_text(&value["table_id"])
        && value["column_ids"].as_array().is_some_and(|column_ids| {
            !column_ids.is_empty() && column_ids.iter().all(is_non_empty_text)
        })
}

fn is_font_size(value: &Value) -> bool {
    matches!(value.as_str(), Some("s" | "m" | "l" | "xl"))
}

fn is_index_kind(value: &Value) -> bool {
    matches!(value.as_str(), Some("index" | "unique" | "primary"))
}

/// At least one index part, each one valid.
fn is_index_part_list(value: &Value) -> bool {
    value
        .as_array()
        .is_some_and(|parts| !parts.is_empty() && parts.iter().all(is_index_part))
}

/// A column default: `null`, or a string, expression, number or boolean literal (`isDefault`).
pub fn is_default(value: &Value) -> bool {
    let Some(fields) = value.as_object() else {
        return false;
    };
    let given = fields.get("value");
    match fields.get("kind").and_then(Value::as_str) {
        Some("null") => fields.len() == 1,
        Some("string" | "expression") => fields.len() == 2 && given.is_some_and(Value::is_string),
        Some("number") => fields.len() == 2 && given.is_some_and(is_finite_number),
        Some("boolean") => fields.len() == 2 && given.is_some_and(Value::is_boolean),
        _ => false,
    }
}

fn is_default_or_null(value: &Value) -> bool {
    value.is_null() || is_default(value)
}

/// A check constraint: `id`, `name` (text or null) a non-empty
/// `expression` (`isCheck`).
pub fn is_check(value: &Value) -> bool {
    key_count(value) == Some(3)
        && is_non_empty_text(&value["id"])
        && value.get("name").is_some_and(is_text_or_null)
        && is_non_empty_text(&value["expression"])
}

fn is_check_list(value: &Value) -> bool {
    value
        .as_array()
        .is_some_and(|checks| checks.iter().all(is_check))
}

/// An identity's finite `seed` and `increment` (`isIdentity`).
pub fn is_identity(value: &Value) -> bool {
    key_count(value) == Some(2)
        && is_finite_number(&value["seed"])
        && is_finite_number(&value["increment"])
}

fn is_identity_or_null(value: &Value) -> bool {
    value.is_null() || is_identity(value)
}

/// A column part (with an optional MySQL prefix length of 1 or more) or an expression part
/// (`isIndexPart`).
pub fn is_index_part(value: &Value) -> bool {
    let Some(fields) = value.as_object() else {
        return false;
    };
    if !matches!(
        fields.get("order").and_then(Value::as_str),
        Some("asc" | "desc")
    ) {
        return false;
    }
    if fields.get("expression").is_some_and(Value::is_string) {
        return fields.len() == 2;
    }
    if !fields.get("column_id").is_some_and(is_non_empty_text) {
        return false;
    }
    match fields.get("length") {
        None => fields.len() == 2,
        Some(length) => {
            fields.len() == 3
                && is_whole_number(length)
                && length.as_f64().is_some_and(|length| length >= 1.0)
        }
    }
}

/// An index with its six fields and at least one part (`isIndex`).
pub fn is_index(value: &Value) -> bool {
    key_count(value) == Some(6)
        && is_non_empty_text(&value["id"])
        && value.get("name").is_some_and(is_text_or_null)
        && is_index_kind(&value["kind"])
        && value.get("method").is_some_and(is_text_or_null)
        && is_index_part_list(&value["parts"])
        && value["comment"].is_string()
}

fn is_index_list(value: &Value) -> bool {
    value
        .as_array()
        .is_some_and(|indexes| indexes.iter().all(is_index))
}

/// One cell of a sample record: null, text, a finite number, a boolean or `{ expression }`.
pub fn is_record_value(value: &Value) -> bool {
    value.is_null()
        || value.is_string()
        || is_finite_number(value)
        || value.is_boolean()
        || (key_count(value) == Some(1) && value["expression"].is_string())
}

/// Sample rows: `columns` (ids) and `rows` (lists of cells) (`isRecords`).
pub fn is_records(value: &Value) -> bool {
    key_count(value) == Some(2)
        && value["columns"]
            .as_array()
            .is_some_and(|columns| columns.iter().all(is_non_empty_text))
        && value["rows"].as_array().is_some_and(|rows| {
            rows.iter().all(|row| {
                row.as_array()
                    .is_some_and(|cells| cells.iter().all(is_record_value))
            })
        })
}

fn is_records_or_null(value: &Value) -> bool {
    value.is_null() || is_records(value)
}

/// The object `base` is, with `fields` written over it (`{ ...base, ...fields }`), read back as
/// the model type. `fields` are checked first, so they make a valid object; a value the model
/// still refuses fails with `invalid_op` naming `place`.
pub fn with_fields<Target: Serialize + DeserializeOwned>(
    base: &Target,
    fields: &Map<String, Value>,
    place: &str,
) -> Result<Target, CoreFailure> {
    let invalid = || {
        CoreFailure::new(
            ErrorCode::InvalidOp,
            format!("{place}: the fields do not make a valid object"),
        )
    };
    let mut combined = serde_json::to_value(base).map_err(|_| invalid())?;
    let Value::Object(combined_fields) = &mut combined else {
        return Err(invalid());
    };
    for (key, value) in fields {
        combined_fields.insert(key.clone(), value.clone());
    }
    serde_json::from_value(combined).map_err(|_| invalid())
}

/// Checks the fields of an update operation and returns `target` with them applied
/// (`applyFieldChanges`); the caller puts the result in the document through the recorder.
pub fn with_field_changes<Target: Serialize + DeserializeOwned>(
    target: &Target,
    fields: Option<&Value>,
    checks: &[(&str, FieldCheck)],
    place: &str,
) -> Result<Target, CoreFailure> {
    let checked = check_fields(fields.unwrap_or(&Value::Null), checks, place)?;
    with_fields(target, checked, place)
}

/// A column type: a named enum (`enum_id`, `array_dims`) or a named type with params.
pub fn is_column_type(value: &Value) -> bool {
    let Some(fields) = value.as_object() else {
        return false;
    };
    if !fields.get("array_dims").is_some_and(is_whole_number) {
        return false;
    }
    if fields.contains_key("enum_id") {
        return fields.len() == 2 && fields.get("enum_id").is_some_and(is_non_empty_text);
    }
    let allowed_keys = ["name", "params", "array_dims", "values"];
    let has_only_allowed_keys = fields
        .keys()
        .all(|key| allowed_keys.contains(&key.as_str()));
    let has_name = fields.get("name").is_some_and(is_non_empty_text);
    let has_params = fields
        .get("params")
        .and_then(Value::as_array)
        .is_some_and(|params| {
            params
                .iter()
                .all(|param| is_finite_number(param) || param.is_string())
        });
    let has_valid_values = match fields.get("values") {
        None => true,
        Some(values) => values
            .as_array()
            .is_some_and(|values| values.iter().all(Value::is_string)),
    };
    has_only_allowed_keys && has_name && has_params && has_valid_values
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_settings_as_the_typescript_core_does() {
        let good = json!({ "relationship_style": "labels", "default_table_color": "#abc" });
        assert!(check_fields(&good, &SETTINGS_FIELD_CHECKS, "new").is_ok());
        let unknown_field = json!({ "zoom": 1 });
        let unknown = check_fields(&unknown_field, &SETTINGS_FIELD_CHECKS, "new");
        assert_eq!(
            unknown.unwrap_err().message,
            "new: zoom is not a field that can be set"
        );
        let invalid_value = json!({ "autosave_seconds": 1.5 });
        let invalid = check_fields(&invalid_value, &SETTINGS_FIELD_CHECKS, "new");
        assert_eq!(
            invalid.unwrap_err().message,
            "new: autosave_seconds has an invalid value"
        );
    }

    #[test]
    fn column_types() {
        assert!(is_column_type(
            &json!({ "name": "varchar", "params": [120], "array_dims": 0 })
        ));
        assert!(is_column_type(
            &json!({ "enum_id": "e-1", "array_dims": 1 })
        ));
        assert!(!is_column_type(
            &json!({ "name": "", "params": [], "array_dims": 0 })
        ));
        assert!(!is_column_type(
            &json!({ "name": "int", "params": [], "array_dims": 0, "size": 4 })
        ));
    }

    #[test]
    fn colors() {
        assert!(is_color(&json!("#3b82f6")));
        assert!(is_color(&json!("#FFF")));
        assert!(!is_color(&json!("#3b82f")));
        assert!(!is_color(&json!("3b82f6")));
    }
}
