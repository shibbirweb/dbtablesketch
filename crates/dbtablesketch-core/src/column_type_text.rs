//! A column type as people read it, in the design preview's form: `char(36)`, `decimal(19,2)`,
//! `text[]`, an enum's name (`column-type-text.ts` in the TypeScript core). The dialect switch's
//! report uses it, and later the `unknown_type` warning.

use std::collections::HashMap;

use serde_json::json;

use crate::model::{ColumnType, Id, TypeParameter};
use crate::protocol::javascript_text;

/// A type parameter as JavaScript writes it (`36`, not `36.0`).
pub fn type_parameter_text(parameter: &TypeParameter) -> String {
    match parameter {
        TypeParameter::Number(number) => javascript_text(Some(&json!(number))),
        TypeParameter::Text(text) => text.clone(),
    }
}

/// The type's text; a named enum reads as its name, looked up in `enum_names`.
pub fn column_type_text(column_type: &ColumnType, enum_names: &HashMap<Id, String>) -> String {
    match column_type {
        ColumnType::NamedEnum {
            enum_id,
            array_dims,
        } => {
            let name = enum_names.get(enum_id).map_or("enum", String::as_str);
            format!("{name}{}", "[]".repeat(*array_dims as usize))
        }
        ColumnType::Named {
            name,
            params,
            array_dims,
            ..
        } => {
            let params_text = if params.is_empty() {
                String::new()
            } else {
                let texts: Vec<String> = params.iter().map(type_parameter_text).collect();
                format!("({})", texts.join(","))
            };
            format!("{name}{params_text}{}", "[]".repeat(*array_dims as usize))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_types_as_the_design_preview_does() {
        let enum_names = HashMap::from([("e-1".to_string(), "status".to_string())]);
        let decimal = ColumnType::Named {
            name: "decimal".to_string(),
            params: vec![TypeParameter::Number(19.0), TypeParameter::Number(2.0)],
            array_dims: 0,
            values: None,
        };
        assert_eq!(column_type_text(&decimal, &enum_names), "decimal(19,2)");
        let statuses = ColumnType::NamedEnum {
            enum_id: "e-1".to_string(),
            array_dims: 1,
        };
        assert_eq!(column_type_text(&statuses, &enum_names), "status[]");
        let unknown_enum = ColumnType::NamedEnum {
            enum_id: "e-2".to_string(),
            array_dims: 0,
        };
        assert_eq!(column_type_text(&unknown_enum, &enum_names), "enum");
    }
}
