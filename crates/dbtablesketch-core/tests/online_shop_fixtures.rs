//! The online shop in each dialect (`packages/core-protocol/fixtures/online-shop/`), written by
//! the TypeScript core's test `ts-core/online-shop-fixtures.test.ts` and shared by the export
//! golden files: the Rust core must read every file as the same shop, with no type it does not
//! know.

use std::fs;
use std::path::Path;

use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::model::{Diagram, Dialect};
use dbtablesketch_core::validation::validate_document;

/// Each file with its dialect, its named enums and the checks on its columns. SQLite and SQL Server have no enum
/// type, so each of the three enum columns whose enum has values gets a check instead; the
/// `coupon_kind` enum has no values.
const ONLINE_SHOPS: [(&str, Dialect, usize, usize); 5] = [
    ("postgresql", Dialect::Postgresql, 3, 0),
    ("mysql", Dialect::Mysql, 0, 0),
    ("mariadb", Dialect::Mariadb, 0, 0),
    ("sqlite", Dialect::Sqlite, 0, 3),
    ("sqlserver", Dialect::Sqlserver, 0, 3),
];

fn read_online_shop(file_name: &str) -> Diagram {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/online-shop")
        .join(format!("{file_name}.dbts.json"));
    let bytes =
        fs::read(&path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    read_document(&bytes)
        .unwrap_or_else(|problem| panic!("{file_name} can be read: {problem:?}"))
        .diagram
}

// AC: CR-06.1
#[test]
fn every_online_shop_file_is_the_same_shop_in_its_dialect() {
    for (file_name, dialect, enum_count, column_check_count) in ONLINE_SHOPS {
        let diagram = read_online_shop(file_name);
        assert_eq!(diagram.dialect, dialect, "{file_name}");

        let schema = &diagram.schema;
        assert_eq!(schema.tables.len(), 17, "{file_name} tables");
        assert_eq!(schema.relationships.len(), 14, "{file_name} relationships");
        assert_eq!(schema.groups.len(), 6, "{file_name} groups");
        assert_eq!(schema.notes.len(), 3, "{file_name} notes");
        assert_eq!(schema.schemas.len(), 0, "{file_name} schemas");
        assert_eq!(schema.enums.len(), enum_count, "{file_name} enums");

        let found_check_count: usize = schema
            .tables
            .iter()
            .flat_map(|table| &table.columns)
            .map(|column| column.checks.len())
            .sum();
        assert_eq!(found_check_count, column_check_count, "{file_name} checks");
        assert!(
            schema.tables.iter().all(|table| table.checks.is_empty()),
            "{file_name} table checks"
        );
    }
}

// AC: CR-06.1
#[test]
fn every_online_shop_file_has_types_its_dialect_knows() {
    for (file_name, ..) in ONLINE_SHOPS {
        let issues = validate_document(&read_online_shop(file_name));
        let type_issues: Vec<_> = issues
            .errors
            .iter()
            .chain(&issues.warnings)
            .filter(|issue| {
                ["unknown_type", "foreign_key_type_mismatch"].contains(&issue.code.as_str())
            })
            .collect();
        assert!(type_issues.is_empty(), "{file_name}: {type_issues:?}");
    }
}
