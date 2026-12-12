//! Names for indexes without one (`06-data-model.md`, Index: null means generated on export;
//! `index-names.ts` in the TypeScript core). The canvas and the Tables list show
//! `<table>_<columns>_<index|unique|pkey>`, and an exported name longer than the dialect allows is
//! shortened with a stable hash (IX-05).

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

/// FNV-1a over the UTF-16 code units: 32 bits, the same on every run and in every core.
fn stable_hash(code_units: &[u16]) -> String {
    let mut hash: u32 = 0x811c_9dc5;
    for code_unit in code_units {
        hash ^= u32::from(*code_unit);
        hash = hash.wrapping_mul(0x0100_0193);
    }
    format!("{hash:08x}")
}

/// A name cut to `maximum_length` characters (UTF-16 code units, as JavaScript counts them): the
/// start of the name, `_` and an 8-character hash of the whole name, so two long names that start
/// alike still differ (IX-05.1).
pub fn shortened_name(name: &str, maximum_length: usize) -> String {
    let code_units: Vec<u16> = name.encode_utf16().collect();
    if code_units.len() <= maximum_length {
        return name.to_string();
    }
    let kept_length = maximum_length.saturating_sub(9);
    let start = String::from_utf16_lossy(&code_units[..kept_length]);
    format!("{start}_{}", stable_hash(&code_units))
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

    /// A generated name longer than both dialects' limits.
    const LONG_NAME: &str =
        "posts_customer_account_identifier_shipping_address_region_code_billing_reference_index";

    // AC: IX-05.1
    #[test]
    fn a_long_name_is_cut_with_the_typescript_hash_suffix() {
        // The TypeScript core's `shortenedName` gives these, captured with Bun.
        let for_mysql = shortened_name(LONG_NAME, 64);
        assert_eq!(
            for_mysql,
            "posts_customer_account_identifier_shipping_address_regi_22d78905"
        );
        assert_eq!(for_mysql.len(), 64);
        assert_eq!(
            shortened_name(LONG_NAME, 63),
            "posts_customer_account_identifier_shipping_address_reg_22d78905"
        );
        assert_eq!(
            shortened_name(&format!("{LONG_NAME}2"), 64),
            "posts_customer_account_identifier_shipping_address_regi_104d0195"
        );
    }

    // AC: IX-05.1
    #[test]
    fn a_name_within_the_limit_is_kept_and_lengths_count_utf16_code_units() {
        assert_eq!(
            shortened_name("users_email_unique", 63),
            "users_email_unique"
        );
        let exactly_the_limit = "x".repeat(63);
        assert_eq!(shortened_name(&exactly_the_limit, 63), exactly_the_limit);
        let with_wide_characters =
            format!("t\u{e2}ble_\u{fc}n\u{ef}code_\u{1f600}_{}", "a".repeat(60));
        assert_eq!(
            shortened_name(&with_wide_characters, 30),
            "t\u{e2}ble_\u{fc}n\u{ef}code_\u{1f600}_aaaa_90272360"
        );
    }
}
