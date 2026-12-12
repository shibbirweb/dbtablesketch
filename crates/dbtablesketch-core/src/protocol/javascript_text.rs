//! A JSON value as JavaScript's `String(value)` writes it, so error messages that name a given
//! value read the same as the TypeScript core's.

use serde_json::Value;

/// `String(value)` for a value from a request; `None` (a missing field) is `undefined`.
pub fn javascript_text(value: Option<&Value>) -> String {
    match value {
        None => "undefined".to_string(),
        Some(Value::Null) => "null".to_string(),
        Some(Value::Bool(flag)) => flag.to_string(),
        Some(Value::Number(number)) => javascript_number_text(number),
        Some(Value::String(text)) => text.clone(),
        Some(Value::Array(items)) => items
            .iter()
            .map(|item| match item {
                Value::Null => String::new(),
                other => javascript_text(Some(other)),
            })
            .collect::<Vec<_>>()
            .join(","),
        Some(Value::Object(_)) => "[object Object]".to_string(),
    }
}

/// Whole numbers without a fraction (`5`, not `5.0`), as JavaScript prints them.
fn javascript_number_text(number: &serde_json::Number) -> String {
    match number.as_f64() {
        Some(float) if float.fract() == 0.0 && float.abs() < 1e21 => format!("{float:.0}"),
        Some(float) => float.to_string(),
        None => number.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn writes_values_as_javascript_does() {
        assert_eq!(javascript_text(None), "undefined");
        assert_eq!(javascript_text(Some(&json!(null))), "null");
        assert_eq!(javascript_text(Some(&json!("oracle"))), "oracle");
        assert_eq!(javascript_text(Some(&json!(5.0))), "5");
        assert_eq!(javascript_text(Some(&json!(2.5))), "2.5");
        assert_eq!(javascript_text(Some(&json!([1, null, "a"]))), "1,,a");
        assert_eq!(javascript_text(Some(&json!({ "a": 1 }))), "[object Object]");
    }
}
