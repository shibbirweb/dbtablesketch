//! `dialect.change` to and from SQL Server (DB-15.9): every conversion of the shared file the
//! TypeScript core writes (`conversion-fixtures.test.ts`), and the changes to a diagram driven
//! through `Core`; `change-dialect-sqlserver.test.ts` holds the same cases for the TypeScript core.

use std::collections::HashMap;
use std::fs;
use std::path::Path;

use serde::Deserialize;
use serde_json::{Value, json};

use super::conversions::{DIALECT_CONVERSIONS, find_dialect_conversion};
use super::sqlite_tests::{DialectSession, named};
use super::{convert_named_type, converted_default};
use crate::column_type_text::column_type_text;
use crate::model::{ColumnDefault, ColumnType, Dialect, TypeParameter};
use crate::type_catalog::{CatalogType, TypeFamily, catalog_types, find_catalog_type};

const OTHER_DIALECTS: [Dialect; 4] = [
    Dialect::Mysql,
    Dialect::Mariadb,
    Dialect::Postgresql,
    Dialect::Sqlite,
];

/// One pair of the shared file.
#[derive(Deserialize)]
struct SharedConversion {
    from: Dialect,
    to: Dialect,
    /// The type name, its parameters, the converted type's text and whether it is exact.
    types: Vec<(String, Vec<TypeParameter>, String, bool)>,
    /// The new type's name, the default as written and what it becomes.
    defaults: Vec<(String, String, String)>,
}

fn shared_conversions() -> Vec<SharedConversion> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/dialect-conversion/sqlserver.json");
    let text = fs::read_to_string(&path).expect("the shared conversions can be read");
    serde_json::from_str(&text).expect("the shared conversions are JSON")
}

// AC: DB-15.9
#[test]
fn every_pair_with_sql_server_converts_as_the_typescript_core_does() {
    let shared_conversions = shared_conversions();
    assert_eq!(shared_conversions.len(), 8);
    for shared in shared_conversions {
        let pair = format!("{:?} to {:?}", shared.from, shared.to);
        let conversion = find_dialect_conversion(shared.from, shared.to).expect("a conversion");
        for (name, params, new_text, is_exact) in &shared.types {
            let converted = convert_named_type(name, params, 0, None, conversion);
            let converted_text = column_type_text(&converted.column_type, &HashMap::new());
            assert_eq!(
                (&converted_text, converted.is_exact),
                (new_text, *is_exact),
                "{pair}: {name} {params:?}"
            );
        }
        for mapping in conversion.types.iter().copied().flatten() {
            assert!(
                shared.types.iter().any(|(name, ..)| name == mapping.from),
                "{pair}: {} is not in the shared file",
                mapping.from
            );
        }
        for (new_type_name, written, rewritten) in &shared.defaults {
            let new_type = ColumnType::Named {
                name: new_type_name.clone(),
                params: Vec::new(),
                array_dims: 0,
                values: None,
            };
            let default = ColumnDefault::Expression {
                value: written.clone(),
            };
            assert_eq!(
                converted_default(Some(&default), &new_type, conversion),
                Some(ColumnDefault::Expression {
                    value: rewritten.clone()
                }),
                "{pair}: {written} on {new_type_name}"
            );
        }
        let rewritten_count = conversion
            .default_functions
            .iter()
            .copied()
            .flatten()
            .count();
        let shared_count = shared
            .defaults
            .iter()
            .filter(|(new_type_name, ..)| new_type_name == "datetime2")
            .count();
        assert_eq!(rewritten_count, shared_count, "{pair}: default functions");
    }
}

// AC: DB-14.1
#[test]
fn every_pair_of_dialects_has_one_conversion() {
    for from in Dialect::ALL {
        for to in Dialect::ALL {
            let conversion_count = DIALECT_CONVERSIONS
                .iter()
                .filter(|conversion| conversion.from == from && conversion.to == to)
                .count();
            assert_eq!(
                conversion_count,
                usize::from(from != to),
                "{from:?} to {to:?}"
            );
        }
    }
}

/// The SQL Server types that hold a type's values.
fn suitable_types(catalog_type: &CatalogType) -> &'static [&'static str] {
    match (catalog_type.name, catalog_type.family) {
        ("bit", _) | (_, TypeFamily::Boolean) => &["bit"],
        ("year", _) => &["smallint"],
        ("interval" | "varbit", _) => &["nvarchar"],
        (_, TypeFamily::Integer) => &["smallint", "int", "bigint"],
        (_, TypeFamily::Decimal) => &["decimal", "money"],
        (_, TypeFamily::Float) => &["real", "float"],
        (_, TypeFamily::String) => &["nvarchar", "nchar"],
        (_, TypeFamily::Uuid) => &["uniqueidentifier"],
        (_, TypeFamily::Binary) => &["binary", "varbinary"],
        (_, TypeFamily::Spatial) => &["geometry", "geography"],
        (_, TypeFamily::DateTime) => &["date", "time", "datetime2", "datetimeoffset"],
        (_, TypeFamily::Other) => &["nvarchar", "xml"],
        _ => &["nvarchar"],
    }
}

// AC: DB-15.9
#[test]
fn every_type_and_alias_becomes_a_sql_server_type_of_a_fitting_family() {
    for dialect in OTHER_DIALECTS {
        let conversion =
            find_dialect_conversion(dialect, Dialect::Sqlserver).expect("a conversion");
        for catalog_type in catalog_types(dialect) {
            for type_name in std::iter::once(&catalog_type.name).chain(catalog_type.aliases) {
                let converted = convert_named_type(type_name, &[], 0, None, conversion);
                let ColumnType::Named { name, .. } = converted.column_type else {
                    panic!("a named type");
                };
                assert!(
                    suitable_types(catalog_type).contains(&name.as_str())
                        && find_catalog_type(Dialect::Sqlserver, &name).is_some(),
                    "{dialect:?} {type_name} became {name}"
                );
            }
        }
    }
}

fn expression(value: &str) -> Value {
    json!({ "kind": "expression", "value": value })
}

fn with_params(name: &str, params: Value) -> Value {
    json!({ "name": name, "params": params, "array_dims": 0 })
}

// AC: DB-15.9
#[test]
fn an_enum_becomes_nvarchar_with_a_check_and_one_undo_gives_it_back() {
    let enum_of = |name: &str, values: Value| json!({ "name": name, "params": [], "array_dims": 0, "values": values });
    let mut session = DialectSession::new(
        "mysql",
        json!([
            { "id": "c-status", "name": "status", "type": enum_of("enum", json!(["draft", "it's"])) },
            // A word SQL Server reserves and SQLite does not.
            { "id": "c-plan", "name": "plan", "type": enum_of("enum", json!(["free"])) },
            { "id": "c-channels", "name": "channels", "type": enum_of("set", json!(["sms"])) },
            { "id": "c-total", "name": "total", "type": named("int"), "unsigned": true,
              "auto_increment": true },
        ]),
    );
    let before = session.document();
    assert_eq!(
        session.change_dialect("sqlserver"),
        json!([
            ["enum", "nvarchar(255)"],
            ["enum", "nvarchar(255)"],
            ["set", "nvarchar(max)"],
            ["int unsigned", "int"],
        ])
    );
    assert_eq!(
        session.column(0)["type"],
        with_params("nvarchar", json!([255.0]))
    );
    assert_eq!(
        session.column(0)["checks"][0]["expression"],
        json!("status IN ('draft', 'it''s')")
    );
    assert_eq!(
        session.column(1)["checks"][0]["expression"],
        json!("\"plan\" IN ('free')")
    );
    assert_eq!(session.column(2)["checks"], json!([]));
    assert_eq!(
        session.column(2)["type"],
        with_params("nvarchar", json!(["max"]))
    );
    assert_eq!(session.column(3)["unsigned"], json!(false));
    assert_eq!(session.column(3)["auto_increment"], json!(true));
    session.send("undo", json!({}));
    assert_eq!(session.document()["schema"], before["schema"]);
}

// AC: DB-15.9
#[test]
fn postgresql_to_sql_server_and_back_keeps_its_types_and_defaults() {
    let columns = json!([
        { "id": "c-id", "name": "id", "type": named("uuid"),
          "default": expression("gen_random_uuid()") },
        { "id": "c-created", "name": "created_at", "type": named("timestamptz"),
          "default": expression("now()") },
        { "id": "c-updated", "name": "updated_at", "type": named("timestamp"),
          "default": expression("now()") },
        { "id": "c-active", "name": "is_active", "type": named("boolean") },
        { "id": "c-body", "name": "body", "type": named("text") },
    ]);
    let mut session = DialectSession::new("postgresql", columns);
    let before = session.document();
    assert_eq!(session.change_dialect("sqlserver"), json!([]));
    for (position, new_type, new_default) in [
        (0, named("uniqueidentifier"), json!("newid()")),
        (1, named("datetimeoffset"), json!("sysdatetimeoffset()")),
        (2, named("datetime2"), json!("sysdatetime()")),
        (3, named("bit"), Value::Null),
        (4, with_params("nvarchar", json!(["max"])), Value::Null),
    ] {
        let column = session.column(position);
        assert_eq!(column["type"], new_type);
        assert_eq!(column["default"]["value"], new_default);
    }
    assert_eq!(session.change_dialect("postgresql"), json!([]));
    assert_eq!(session.document()["schema"], before["schema"]);
}

// AC: DB-15.9
#[test]
fn an_array_becomes_text_of_any_length_and_is_listed() {
    let mut session = DialectSession::new(
        "postgresql",
        json!([{ "id": "c-tags", "name": "tags",
            "type": { "name": "text", "params": [], "array_dims": 1 } }]),
    );
    assert_eq!(
        session.change_dialect("sqlserver"),
        json!([["text[]", "nvarchar(max)"]])
    );
}
