//! The type catalog registry (06-data-model.md, Type catalog; `type-catalog/index.ts` in the
//! TypeScript core): one list per dialect. A new dialect's catalog is a new entry in `CATALOGS`.
//! Dialects without one (SQL Server and SQLite until Phase 2) have no types. The functions lists
//! and the `catalog.get` request come with the task that needs them.

mod catalog_type;
mod mysql_types;
mod postgresql_types;

pub use catalog_type::{CatalogType, TypeAttribute, TypeFamily, TypeParam};
pub use mysql_types::MYSQL_TYPES;
pub use postgresql_types::POSTGRESQL_TYPES;

use crate::model::Dialect;

/// Each dialect with a catalog and its types. MariaDB reads MySQL's list until it gets its own.
static CATALOGS: &[(Dialect, &[CatalogType])] = &[
    (Dialect::Mysql, MYSQL_TYPES),
    (Dialect::Mariadb, MYSQL_TYPES),
    (Dialect::Postgresql, POSTGRESQL_TYPES),
];

/// The dialect's catalog types; empty for a dialect without a catalog.
pub fn catalog_types(dialect: Dialect) -> &'static [CatalogType] {
    CATALOGS
        .iter()
        .find(|(catalog_dialect, _)| *catalog_dialect == dialect)
        .map_or(&[], |(_, types)| types)
}

/// Whether the dialect has a catalog (`hasTypeCatalog`).
pub fn has_type_catalog(dialect: Dialect) -> bool {
    CATALOGS
        .iter()
        .any(|(catalog_dialect, _)| *catalog_dialect == dialect)
}

/// A type name as the catalog compares it: trimmed, lower case, inner spaces collapsed to one.
pub fn normalized_type_name(type_name: &str) -> String {
    type_name
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

/// The catalog type a name means, by its name or an alias, ignoring case and extra spaces
/// (`findCatalogType`).
pub fn find_catalog_type(dialect: Dialect, type_name: &str) -> Option<&'static CatalogType> {
    let wanted = normalized_type_name(type_name);
    catalog_types(dialect)
        .iter()
        .find(|candidate| candidate.name == wanted || candidate.aliases.contains(&wanted.as_str()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_types_by_name_or_alias_ignoring_case_and_spaces() {
        let found = find_catalog_type(Dialect::Postgresql, "  Timestamp   WITH time zone ");
        assert_eq!(found.map(|found| found.name), Some("timestamptz"));
        let integer = find_catalog_type(Dialect::Mariadb, "INTEGER");
        assert_eq!(integer.map(|found| found.name), Some("int"));
        assert!(find_catalog_type(Dialect::Sqlite, "integer").is_none());
        assert!(!has_type_catalog(Dialect::Sqlserver));
    }

    #[test]
    fn every_name_and_alias_is_written_as_the_lookup_compares_it() {
        for dialect in [Dialect::Mysql, Dialect::Postgresql] {
            for catalog_type in catalog_types(dialect) {
                for name in std::iter::once(&catalog_type.name).chain(catalog_type.aliases) {
                    assert_eq!(normalized_type_name(name), *name);
                }
            }
        }
    }
}
