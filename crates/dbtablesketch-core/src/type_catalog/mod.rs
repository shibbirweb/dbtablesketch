//! The type catalog registry (06-data-model.md, Type catalog; `type-catalog/index.ts` in the
//! TypeScript core): one list of types and one of default functions per dialect, read with
//! `catalog.get`. A new dialect's catalog is a new entry in `CATALOGS`. Dialects without one (SQL
//! Server and SQLite until Phase 2) have empty lists.

mod catalog_type;
mod mariadb_types;
mod mysql_types;
mod postgresql_types;

pub use catalog_type::{CatalogType, TypeAttribute, TypeFamily, TypeParam};
pub use mariadb_types::{MARIADB_FUNCTIONS, MARIADB_TYPES};
pub use mysql_types::{MYSQL_FUNCTIONS, MYSQL_TYPES};
pub use postgresql_types::{POSTGRESQL_FUNCTIONS, POSTGRESQL_TYPES};

use serde::Serialize;

use crate::model::Dialect;

/// One dialect's catalog: its types and the functions its default values may call.
struct DialectCatalog {
    dialect: Dialect,
    types: &'static [CatalogType],
    functions: &'static [&'static str],
}

/// Each dialect with a catalog.
static CATALOGS: &[DialectCatalog] = &[
    DialectCatalog {
        dialect: Dialect::Mysql,
        types: MYSQL_TYPES,
        functions: MYSQL_FUNCTIONS,
    },
    DialectCatalog {
        dialect: Dialect::Mariadb,
        types: MARIADB_TYPES,
        functions: MARIADB_FUNCTIONS,
    },
    DialectCatalog {
        dialect: Dialect::Postgresql,
        types: POSTGRESQL_TYPES,
        functions: POSTGRESQL_FUNCTIONS,
    },
];

/// A dialect's whole catalog as `catalog.get` answers it (`TypeCatalog`), in the TypeScript
/// field order.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct TypeCatalog {
    /// The dialect the catalog is for.
    pub dialect: Dialect,
    /// Its types, in the picker's order.
    pub types: &'static [CatalogType],
    /// Functions a default value may call, lowercase and without parentheses (CO-05.1).
    pub functions: &'static [&'static str],
}

fn dialect_catalog(dialect: Dialect) -> Option<&'static DialectCatalog> {
    CATALOGS.iter().find(|catalog| catalog.dialect == dialect)
}

/// The dialect's catalog (`typeCatalog`); empty lists for a dialect without one.
pub fn type_catalog(dialect: Dialect) -> TypeCatalog {
    TypeCatalog {
        dialect,
        types: catalog_types(dialect),
        functions: catalog_functions(dialect),
    }
}

/// The dialect's catalog types; empty for a dialect without a catalog.
pub fn catalog_types(dialect: Dialect) -> &'static [CatalogType] {
    dialect_catalog(dialect).map_or(&[], |catalog| catalog.types)
}

/// The functions the dialect's default values may call; empty for a dialect without a catalog.
pub fn catalog_functions(dialect: Dialect) -> &'static [&'static str] {
    dialect_catalog(dialect).map_or(&[], |catalog| catalog.functions)
}

/// Whether the dialect has a catalog (`hasTypeCatalog`).
pub fn has_type_catalog(dialect: Dialect) -> bool {
    dialect_catalog(dialect).is_some()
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
        for dialect in [Dialect::Mysql, Dialect::Mariadb, Dialect::Postgresql] {
            for catalog_type in catalog_types(dialect) {
                for name in std::iter::once(&catalog_type.name).chain(catalog_type.aliases) {
                    assert_eq!(normalized_type_name(name), *name);
                }
            }
        }
    }
}
