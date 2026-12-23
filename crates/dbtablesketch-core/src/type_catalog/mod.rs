//! The type catalog registry (06-data-model.md, Type catalog; `type-catalog/index.ts` in the
//! TypeScript core): one list of types and one of default functions per dialect, read with
//! `catalog.get`. A new dialect's catalog is a new entry in `CATALOGS`.

mod catalog_type;
mod mariadb_types;
mod mysql_types;
mod postgresql_types;
mod sqlite_affinity;
mod sqlite_types;
mod sqlserver_types;

pub use catalog_type::{CatalogType, TypeAttribute, TypeFamily, TypeParam};
pub use mariadb_types::{MARIADB_FUNCTIONS, MARIADB_TYPES};
pub use mysql_types::{MYSQL_FUNCTIONS, MYSQL_TYPES};
pub use postgresql_types::{POSTGRESQL_FUNCTIONS, POSTGRESQL_TYPES};
pub use sqlite_affinity::{SqliteAffinity, sqlite_affinity};
pub use sqlite_types::{SQLITE_FUNCTIONS, SQLITE_TYPES};
pub use sqlserver_types::{SQLSERVER_FUNCTIONS, SQLSERVER_TYPES};

use serde::Serialize;

use crate::model::Dialect;

/// One dialect's catalog: its types and the functions its default values may call.
struct DialectCatalog {
    dialect: Dialect,
    types: &'static [CatalogType],
    functions: &'static [&'static str],
}

/// Each dialect's catalog.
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
    DialectCatalog {
        dialect: Dialect::Sqlserver,
        types: SQLSERVER_TYPES,
        functions: SQLSERVER_FUNCTIONS,
    },
    DialectCatalog {
        dialect: Dialect::Sqlite,
        types: SQLITE_TYPES,
        functions: SQLITE_FUNCTIONS,
    },
];

/// Dialects that take any type name and read it by its affinity (DB-10.3).
const DIALECTS_WITH_ANY_TYPE_NAME: &[Dialect] = &[Dialect::Sqlite];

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

/// The dialect's catalog (`typeCatalog`).
pub fn type_catalog(dialect: Dialect) -> TypeCatalog {
    TypeCatalog {
        dialect,
        types: catalog_types(dialect),
        functions: catalog_functions(dialect),
    }
}

/// The dialect's catalog types.
pub fn catalog_types(dialect: Dialect) -> &'static [CatalogType] {
    dialect_catalog(dialect).map_or(&[], |catalog| catalog.types)
}

/// The functions the dialect's default values may call.
pub fn catalog_functions(dialect: Dialect) -> &'static [&'static str] {
    dialect_catalog(dialect).map_or(&[], |catalog| catalog.functions)
}

/// Whether the dialect takes any type name, reading only its affinity (`takesAnyTypeName`).
pub fn takes_any_type_name(dialect: Dialect) -> bool {
    DIALECTS_WITH_ANY_TYPE_NAME.contains(&dialect)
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

/// Whether a type name is known: a catalog type by name or alias, or any name in a dialect that
/// takes any (`isKnownType`).
pub fn is_known_type_name(dialect: Dialect, type_name: &str) -> bool {
    takes_any_type_name(dialect) || find_catalog_type(dialect, type_name).is_some()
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
        let boolean = find_catalog_type(Dialect::Sqlite, "BOOL");
        assert_eq!(boolean.map(|found| found.name), Some("boolean"));
        let row_counter = find_catalog_type(Dialect::Sqlserver, "TIMESTAMP");
        assert_eq!(row_counter.map(|found| found.name), Some("rowversion"));
        assert!(find_catalog_type(Dialect::Sqlserver, "timestamptz").is_none());
    }

    // AC: DB-15.2
    #[test]
    fn sql_server_has_every_type_microsoft_documents_for_columns() {
        for type_name in [
            "tinyint",
            "smallint",
            "int",
            "bigint",
            "bit",
            "decimal",
            "numeric",
            "money",
            "smallmoney",
            "float",
            "real",
            "date",
            "time",
            "datetime2",
            "datetimeoffset",
            "datetime",
            "smalldatetime",
            "char",
            "varchar",
            "text",
            "nchar",
            "nvarchar",
            "ntext",
            "binary",
            "varbinary",
            "image",
            "geography",
            "geometry",
            "hierarchyid",
            "json",
            "vector",
            "rowversion",
            "sql_variant",
            "uniqueidentifier",
            "xml",
            "binary varying",
            "char varying",
            "character",
            "character varying",
            "dec",
            "double precision",
            "integer",
            "national character",
            "national char",
            "national character varying",
            "national char varying",
            "national text",
            "timestamp",
        ] {
            assert!(
                find_catalog_type(Dialect::Sqlserver, type_name).is_some(),
                "{type_name}"
            );
        }
        for type_name in ["cursor", "table"] {
            assert!(find_catalog_type(Dialect::Sqlserver, type_name).is_none());
        }
    }

    #[test]
    fn every_name_and_alias_is_written_as_the_lookup_compares_it() {
        for DialectCatalog { dialect, .. } in CATALOGS {
            for catalog_type in catalog_types(*dialect) {
                for name in std::iter::once(&catalog_type.name).chain(catalog_type.aliases) {
                    assert_eq!(normalized_type_name(name), *name);
                }
            }
        }
    }
}
