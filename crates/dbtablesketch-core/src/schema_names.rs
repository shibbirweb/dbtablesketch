//! How each dialect names its schemas (DB-09; `schema-names.ts` in the TypeScript core): the
//! default schema, which a diagram writes as no schema, and which two names are the same schema.

use std::borrow::Cow;
use std::collections::HashMap;

use crate::defaults::name_key;
use crate::model::{Diagram, Dialect, Schema, Table};

/// The schema a table without one is in, or `None` in a dialect without schemas.
pub fn default_schema_name(dialect: Dialect) -> Option<&'static str> {
    match dialect {
        Dialect::Postgresql => Some("public"),
        Dialect::Sqlserver => Some("dbo"),
        Dialect::Mysql | Dialect::Mariadb | Dialect::Sqlite => None,
    }
}

/// Whether tables of the dialect live in schemas.
pub fn has_schemas(dialect: Dialect) -> bool {
    default_schema_name(dialect).is_some()
}

/// Two names with the same key are one schema: `"Core"` and `core` are two in PostgreSQL, the
/// other dialects compare them without case.
pub fn schema_name_key(dialect: Dialect, name: &str) -> String {
    if dialect == Dialect::Postgresql {
        name.trim().to_string()
    } else {
        name_key(name)
    }
}

/// Whether the name is the dialect's default schema.
pub fn is_default_schema_name(dialect: Dialect, name: &str) -> bool {
    default_schema_name(dialect) == Some(schema_name_key(dialect, name).as_str())
}

/// The name key of each schema by its id, empty for one named as the default schema (another
/// dialect's diagram can have it).
pub fn schema_keys_by_id(dialect: Dialect, schemas: &[Schema]) -> HashMap<&str, String> {
    schemas
        .iter()
        .map(|namespace| {
            let key = if is_default_schema_name(dialect, &namespace.name) {
                String::new()
            } else {
                schema_name_key(dialect, &namespace.name)
            };
            (namespace.id.as_str(), key)
        })
        .collect()
}

/// A table's name as messages write it, with its schema when people see one: `core.users`.
pub fn shown_table_name<'document>(
    document: &'document Diagram,
    table: &'document Table,
) -> Cow<'document, str> {
    match shown_schema_name(document, table.schema_id.as_deref()) {
        Some(schema_name) => Cow::Owned(format!("{schema_name}.{}", table.name)),
        None => Cow::Borrowed(&table.name),
    }
}

/// The schema people see before the name of a table in it: none in the default schema and in a
/// dialect without schemas (DB-09.3, DB-09.7).
pub fn shown_schema_name<'document>(
    document: &'document Diagram,
    schema_id: Option<&str>,
) -> Option<&'document str> {
    let dialect = document.dialect;
    let schema_id = schema_id.filter(|_| has_schemas(dialect))?;
    let mut schemas = document.schema.schemas.iter();
    let namespace = schemas.find(|namespace| namespace.id == schema_id)?;
    (!is_default_schema_name(dialect, &namespace.name)).then_some(namespace.name.as_str())
}

/// The names of the schemas outside the default one by id, none in a dialect without schemas:
/// what people see before a table's name.
pub fn shown_schema_names(document: &Diagram) -> HashMap<&str, &str> {
    let dialect = document.dialect;
    let schemas = document.schema.schemas.iter();
    schemas
        .filter(|namespace| {
            has_schemas(dialect) && !is_default_schema_name(dialect, &namespace.name)
        })
        .map(|namespace| (namespace.id.as_str(), namespace.name.as_str()))
        .collect()
}
