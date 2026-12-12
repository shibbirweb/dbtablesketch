//! Checks for the fields a request or operation sets (`field-checks.ts` in the TypeScript core):
//! one check per field name, and the same `invalid_op` failures and messages.

use serde_json::{Map, Value, json};

use crate::protocol::{CoreFailure, ErrorCode};

/// Whether a value is allowed for one field.
pub type FieldCheck = fn(&Value) -> bool;

/// The fields of `Settings` and what each one accepts (`settingsFieldChecks`).
pub const SETTINGS_FIELD_CHECKS: [(&str, FieldCheck); 5] = [
    ("default_table_color", is_table_color_setting),
    ("default_column_type", is_column_type),
    ("comments_collapsed", Value::is_boolean),
    ("autosave_seconds", is_whole_number_or_null),
    ("relationship_style", is_relationship_style),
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
