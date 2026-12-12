//! Names for indexes without one (`06-data-model.md`, Index: null means generated on export;
//! `index-names.ts` in the TypeScript core). The canvas and the Tables list show
//! `<table>_<columns>_<index|unique|pkey>`.

use crate::model::{Index, IndexKind, IndexPart, Table};

/// The suffix a generated name ends with for each kind of index.
fn kind_suffix(kind: IndexKind) -> &'static str {
    match kind {
        IndexKind::Index => "index",
        IndexKind::Unique => "unique",
        IndexKind::Primary => "pkey",
    }
}

/// The generated name of an index: its table, its column names (or `expression`) and its kind.
pub fn generated_index_name(table: &Table, index: &Index) -> String {
    let column_names = index.parts.iter().map(|part| match part {
        IndexPart::Column { column_id, .. } => table
            .columns
            .iter()
            .find(|column| column.id == *column_id)
            .map_or("column", |column| column.name.as_str()),
        IndexPart::Expression { .. } => "expression",
    });
    std::iter::once(table.name.as_str())
        .chain(column_names)
        .chain(std::iter::once(kind_suffix(index.kind)))
        .collect::<Vec<&str>>()
        .join("_")
}

/// The index's own name, or the generated one.
pub fn index_display_name(table: &Table, index: &Index) -> String {
    index
        .name
        .clone()
        .unwrap_or_else(|| generated_index_name(table, index))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::SortOrder;

    fn users_table() -> Table {
        serde_json::from_value(serde_json::json!({
            "id": "t-users", "schema_id": null, "name": "users", "alias": null, "comment": "",
            "color": null, "group_id": null, "indexes": [], "checks": [], "records": null,
            "columns": [{
                "id": "c-users-email", "name": "email",
                "type": { "name": "text", "params": [], "array_dims": 0 },
                "nullable": false, "primary_key": false, "unique": false, "auto_increment": false,
                "identity": null, "unsigned": false, "default": null, "checks": [], "comment": ""
            }]
        }))
        .expect("a table")
    }

    #[test]
    fn names_an_unnamed_index_after_its_table_columns_and_kind() {
        let table = users_table();
        let index = Index {
            id: "i-1".to_string(),
            name: None,
            kind: IndexKind::Primary,
            method: None,
            parts: vec![
                IndexPart::Column {
                    column_id: "c-users-email".to_string(),
                    order: SortOrder::Asc,
                    length: None,
                },
                IndexPart::Column {
                    column_id: "c-gone".to_string(),
                    order: SortOrder::Asc,
                    length: None,
                },
                IndexPart::Expression {
                    expression: "lower(email)".to_string(),
                    order: SortOrder::Desc,
                },
            ],
            comment: String::new(),
        };
        assert_eq!(
            index_display_name(&table, &index),
            "users_email_column_expression_pkey"
        );
        let named = Index {
            name: Some("by_email".to_string()),
            ..index
        };
        assert_eq!(index_display_name(&table, &named), "by_email");
    }
}
