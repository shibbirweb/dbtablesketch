//! `dialect.change` to and from SQLite (DB-10.8), driven through `Core` as the harness drives it;
//! `change-dialect-sqlite.test.ts` holds the same cases for the TypeScript core.

use serde_json::{Value, json};

use super::conversions::find_dialect_conversion;
use super::convert_named_type;
use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::model::{ColumnType, Dialect};
use crate::type_catalog::{
    CatalogType, SqliteAffinity, TypeFamily, catalog_types, sqlite_affinity,
};

const OTHER_DIALECTS: [Dialect; 3] = [Dialect::Mysql, Dialect::Mariadb, Dialect::Postgresql];

/// The affinities that hold a type's values as people write them.
fn suitable_affinities(catalog_type: &CatalogType) -> &'static [SqliteAffinity] {
    match (catalog_type.name, catalog_type.family) {
        ("interval", _) => &[SqliteAffinity::Text],
        ("year", _) | (_, TypeFamily::Integer) => &[SqliteAffinity::Integer],
        (_, TypeFamily::Boolean | TypeFamily::Decimal | TypeFamily::DateTime) => {
            &[SqliteAffinity::Numeric]
        }
        (_, TypeFamily::Float) => &[SqliteAffinity::Real],
        (_, TypeFamily::Binary | TypeFamily::Spatial | TypeFamily::Other) => {
            &[SqliteAffinity::Blob, SqliteAffinity::Text]
        }
        _ => &[SqliteAffinity::Text],
    }
}

/// A core with one open diagram, whose `things` table has the given columns.
pub(super) struct DialectSession {
    core: Core,
    environment: FixedEnvironment,
    next_request_id: u64,
}

impl DialectSession {
    pub(super) fn new(dialect: &str, columns: Value) -> Self {
        let mut session = Self {
            core: Core::new("9.9.9"),
            environment: FixedEnvironment::new(),
            next_request_id: 1,
        };
        session.send("new", json!({ "name": "Shop", "dialect": dialect }));
        session.apply(json!([
            { "op": "table.add", "table": { "id": "t-things", "name": "things", "columns": columns } },
        ]));
        session
    }

    pub(super) fn send(&mut self, request_type: &str, payload: Value) -> Value {
        let request = json!({
            "v": 1, "id": self.next_request_id, "type": request_type, "payload": payload,
        });
        self.next_request_id += 1;
        let messages = self.core.handle_message(&request, &mut self.environment);
        let response = messages.last().expect("a response").clone();
        assert_eq!(response["ok"], json!(true), "{response}");
        response
    }

    pub(super) fn apply(&mut self, ops: Value) -> Value {
        self.send(
            "apply",
            json!({ "label": "Edit", "merge_key": null, "ops": ops }),
        )
    }

    /// Switches the dialect and gives back the old and new type of each listed column.
    pub(super) fn change_dialect(&mut self, dialect: &str) -> Value {
        let response = self.apply(json!([{ "op": "dialect.change", "dialect": dialect }]));
        let listed = response["result"]["dialect_change"]["columns_without_exact_match"]
            .as_array()
            .expect("the listed columns");
        listed
            .iter()
            .map(|column| json!([column["old_type"], column["new_type"]]))
            .collect()
    }

    pub(super) fn document(&mut self) -> Value {
        let open = self.core.state_for_tests().open.as_ref();
        serde_json::to_value(&open.expect("a document").diagram).expect("a diagram serializes")
    }

    pub(super) fn column(&mut self, position: usize) -> Value {
        self.document()["schema"]["tables"][0]["columns"][position].clone()
    }
}

pub(super) fn named(name: &str) -> Value {
    json!({ "name": name, "params": [], "array_dims": 0 })
}

// AC: DB-10.8
#[test]
fn every_type_and_alias_becomes_a_name_whose_affinity_suits_its_family() {
    for dialect in OTHER_DIALECTS {
        let conversion = find_dialect_conversion(dialect, Dialect::Sqlite).expect("a conversion");
        assert!(catalog_types(dialect).len() > 20);
        for catalog_type in catalog_types(dialect) {
            for type_name in std::iter::once(&catalog_type.name).chain(catalog_type.aliases) {
                let converted = convert_named_type(type_name, &[], 0, None, conversion);
                let ColumnType::Named { name, .. } = converted.column_type else {
                    panic!("a named type");
                };
                assert!(
                    suitable_affinities(catalog_type).contains(&sqlite_affinity(&name)),
                    "{dialect:?} {type_name} became {name}"
                );
            }
        }
    }
}

// AC: DB-10.8
#[test]
fn json_and_uuid_become_text_and_names_read_by_affinity_stay() {
    let kept = json!({ "name": "varchar", "params": [255.0], "array_dims": 0 });
    let mut session = DialectSession::new(
        "postgresql",
        json!([
            { "id": "c-payload", "name": "payload", "type": named("jsonb") },
            { "id": "c-token", "name": "token", "type": named("uuid"),
              "default": { "kind": "expression", "value": "gen_random_uuid()" } },
            { "id": "c-title", "name": "title", "type": kept },
            { "id": "c-tags", "name": "tags",
              "type": { "name": "varchar", "params": [20], "array_dims": 1 } },
        ]),
    );
    assert_eq!(
        session.change_dialect("sqlite"),
        json!([
            ["jsonb", "text"],
            ["uuid", "text"],
            ["varchar(20)[]", "text"]
        ])
    );
    assert_eq!(session.column(0)["type"], named("text"));
    assert_eq!(session.column(1)["type"], named("text"));
    assert_eq!(
        session.column(1)["default"]["value"],
        json!("lower(hex(randomblob(16)))")
    );
    assert_eq!(session.column(2)["type"], kept);
    assert_eq!(session.column(3)["type"], named("text"));
}

// AC: DB-10.8
#[test]
fn an_enums_values_become_a_check_and_a_set_or_an_enum_array_gets_none() {
    let mut mysql = DialectSession::new(
        "mysql",
        json!([
            { "id": "c-order", "name": "order",
              "type": { "name": "enum", "params": [], "array_dims": 0, "values": ["asc", "it's"] },
              "checks": [{ "id": "k-own", "name": null, "expression": "1 = 1" }] },
            { "id": "c-channels", "name": "channels",
              "type": { "name": "set", "params": [], "array_dims": 0, "values": ["email"] } },
        ]),
    );
    assert_eq!(
        mysql.change_dialect("sqlite"),
        json!([["enum", "text"], ["set", "text"]])
    );
    let order = mysql.column(0);
    assert_eq!(order["type"], named("text"));
    assert_eq!(order["checks"].as_array().map(Vec::len), Some(2));
    assert_eq!(order["checks"][0]["id"], json!("k-own"));
    assert_eq!(order["checks"][1]["name"], Value::Null);
    assert_eq!(
        order["checks"][1]["expression"],
        json!("\"order\" IN ('asc', 'it''s')")
    );
    assert_eq!(mysql.column(1)["type"], named("text"));
    assert_eq!(mysql.column(1)["checks"], json!([]));

    let mut postgresql = DialectSession::new("postgresql", json!([]));
    postgresql.apply(json!([
        { "op": "enum.add", "enum": { "id": "e-status", "name": "order_status",
          "values": [{ "name": "draft", "comment": "" }, { "name": "paid", "comment": "" }] } },
        { "op": "column.add", "table_id": "t-things", "column": {
          "id": "c-status", "name": "status", "type": { "enum_id": "e-status", "array_dims": 0 } } },
        { "op": "column.add", "table_id": "t-things", "column": {
          "id": "c-past", "name": "past", "type": { "enum_id": "e-status", "array_dims": 1 } } },
    ]));
    assert_eq!(
        postgresql.change_dialect("sqlite"),
        json!([["order_status", "text"], ["order_status[]", "text"]])
    );
    assert_eq!(
        postgresql.column(0)["checks"][0]["expression"],
        json!("status IN ('draft', 'paid')")
    );
    assert_eq!(postgresql.column(1)["checks"], json!([]));
    assert_eq!(postgresql.document()["schema"]["enums"], json!([]));
}

// AC: DB-10.8
#[test]
fn unsigned_goes_and_is_listed() {
    let mut session = DialectSession::new(
        "mysql",
        json!([
            { "id": "c-total", "name": "total", "type": named("bigint"), "unsigned": true },
            { "id": "c-flags", "name": "flags", "type": named("bit"), "unsigned": true },
        ]),
    );
    assert_eq!(
        session.change_dialect("sqlite"),
        json!([["bigint unsigned", "bigint"], ["bit unsigned", "integer"]])
    );
    assert_eq!(session.column(0)["unsigned"], json!(false));
    assert_eq!(session.column(1)["unsigned"], json!(false));
}

// AC: DB-10.8
#[test]
fn only_a_whole_integer_primary_key_keeps_counting() {
    let counting = |has_second_key: bool| {
        json!([
            { "id": "c-id", "name": "id", "type": named("bigint"), "primary_key": true,
              "auto_increment": true },
            { "id": "c-region", "name": "region", "type": named("bigint"),
              "primary_key": has_second_key },
        ])
    };
    let mut whole_key = DialectSession::new("mysql", counting(false));
    assert_eq!(whole_key.change_dialect("sqlite"), json!([]));
    assert_eq!(whole_key.column(0)["type"], named("integer"));
    assert_eq!(whole_key.column(0)["auto_increment"], json!(true));

    let mut composite_key = DialectSession::new("mysql", counting(true));
    assert_eq!(
        composite_key.change_dialect("sqlite"),
        json!([["bigint auto_increment", "bigint"]])
    );
    assert_eq!(composite_key.column(0)["type"], named("bigint"));
    assert_eq!(composite_key.column(0)["auto_increment"], json!(false));

    for (part_ids, is_counting) in [(vec!["c-id"], true), (vec!["c-id", "c-region"], false)] {
        let mut indexed_key = DialectSession::new(
            "mysql",
            json!([
                { "id": "c-id", "name": "id", "type": named("bigint"), "auto_increment": true },
                { "id": "c-region", "name": "region", "type": named("bigint") },
            ]),
        );
        let parts: Vec<Value> = part_ids
            .iter()
            .map(|column_id| json!({ "column_id": column_id, "order": "asc" }))
            .collect();
        indexed_key.apply(
            json!([{ "op": "index.add", "table_id": "t-things", "index": {
            "id": "i-primary", "name": null, "kind": "primary", "method": null, "parts": parts,
            "comment": "",
        } }]),
        );
        indexed_key.change_dialect("sqlite");
        assert_eq!(
            indexed_key.column(0)["auto_increment"],
            json!(is_counting),
            "{part_ids:?}"
        );
    }
}

// AC: DB-10.8
#[test]
fn one_undo_gives_the_first_schema_back() {
    let mut session = DialectSession::new(
        "mysql",
        json!([
            { "id": "c-status", "name": "status",
              "type": { "name": "enum", "params": [], "array_dims": 0, "values": ["draft"] } },
            { "id": "c-total", "name": "total", "type": named("bigint"), "unsigned": true,
              "auto_increment": true },
        ]),
    );
    let before = session.document();
    session.change_dialect("sqlite");
    let after = session.document();
    assert_ne!(after["schema"], before["schema"]);
    session.send("undo", json!({}));
    let undone = session.document();
    assert_eq!(undone["schema"], before["schema"]);
    assert_eq!(undone["dialect"], json!("mysql"));
    assert_eq!(undone["settings"], before["settings"]);
    session.send("redo", json!({}));
    assert_eq!(session.document()["schema"], after["schema"]);
}

// AC: DB-10.8
#[test]
fn a_foreign_key_matches_its_key_after_mysql_to_sqlite_and_back() {
    for (type_name, is_unsigned) in [("int", false), ("smallint", true), ("bigint", false)] {
        let mut session = DialectSession::new(
            "mysql",
            json!([
                { "id": "c-id", "name": "id", "type": named(type_name), "primary_key": true,
                  "auto_increment": true, "unsigned": is_unsigned },
                { "id": "c-parent", "name": "parent_id", "type": named(type_name),
                  "unsigned": is_unsigned },
                { "id": "c-created", "name": "created_at", "type": named("datetime"),
                  "default": { "kind": "expression", "value": "current_timestamp(6)" } },
            ]),
        );
        session.change_dialect("sqlite");
        assert_eq!(session.column(0)["type"], named("integer"));
        assert_eq!(session.column(1)["type"], named(type_name));
        assert_eq!(
            session.column(2)["default"]["value"],
            json!("CURRENT_TIMESTAMP")
        );
        assert_eq!(session.change_dialect("mysql"), json!([]), "{type_name}");
        assert_eq!(session.column(0)["type"], named("bigint"), "{type_name}");
        assert_eq!(session.column(0)["auto_increment"], json!(true));
        assert_eq!(session.column(1)["type"], named("bigint"), "{type_name}");
        assert_eq!(session.column(1)["unsigned"], session.column(0)["unsigned"]);
    }
}

// AC: DB-10.8
#[test]
fn every_plain_integer_name_holds_8_bytes_and_tinyint_1_stays_a_boolean() {
    let tinyint_1 = json!({ "name": "tinyint", "params": [1.0], "array_dims": 0 });
    let integer_names = [
        "integer",
        "int",
        "smallint",
        "mediumint",
        "tinyint",
        "int2",
        "int4",
        "int8",
    ];
    for (dialect, boolean_type) in [
        ("mysql", tinyint_1.clone()),
        ("mariadb", tinyint_1.clone()),
        ("postgresql", named("boolean")),
    ] {
        let mut columns: Vec<Value> = integer_names
            .iter()
            .map(|type_name| json!({ "id": format!("c-{type_name}"), "name": type_name, "type": named(type_name) }))
            .collect();
        columns.push(json!({ "id": "c-width", "name": "width",
            "type": { "name": "int", "params": [11], "array_dims": 0 } }));
        columns.push(json!({ "id": "c-flag", "name": "flag", "type": tinyint_1 }));
        let boolean_position = columns.len() - 1;
        let mut session = DialectSession::new("sqlite", json!(columns));
        session.change_dialect(dialect);
        for position in 0..boolean_position {
            assert_eq!(
                session.column(position)["type"],
                named("bigint"),
                "{dialect} {position}"
            );
        }
        assert_eq!(session.column(boolean_position)["type"], boolean_type);
    }
}

// AC: DB-10.8
#[test]
fn from_sqlite_each_dialect_gets_types_and_functions_it_reads() {
    let columns = json!([
        { "id": "c-id", "name": "id", "type": named("integer") },
        { "id": "c-price", "name": "price", "type": named("real"),
          "default": { "kind": "expression", "value": "lower(hex(randomblob(16)))" } },
        { "id": "c-title", "name": "title", "type": named("varchar"),
          "default": { "kind": "expression", "value": "datetime('now')" } },
        { "id": "c-total", "name": "total", "type": named("numeric") },
        { "id": "c-flag", "name": "flag",
          "type": { "name": "tinyint", "params": [1], "array_dims": 0 } },
    ]);
    let types_of = |session: &mut DialectSession| -> Vec<Value> {
        (0..5)
            .map(|position| session.column(position)["type"].clone())
            .collect()
    };
    let with_params =
        |name: &str, params: Value| json!({ "name": name, "params": params, "array_dims": 0 });
    for dialect in ["mysql", "mariadb"] {
        let mut session = DialectSession::new("sqlite", columns.clone());
        assert_eq!(
            session.change_dialect(dialect),
            json!([["varchar", "varchar(255)"], ["numeric", "decimal(19,4)"]])
        );
        assert_eq!(
            types_of(&mut session),
            [
                named("bigint"),
                named("double"),
                with_params("varchar", json!([255.0])),
                with_params("decimal", json!([19.0, 4.0])),
                with_params("tinyint", json!([1.0])),
            ]
        );
        assert_eq!(session.column(1)["default"]["value"], json!("uuid()"));
        assert_eq!(
            session.column(2)["default"]["value"],
            json!("CURRENT_TIMESTAMP")
        );
    }
    let mut session = DialectSession::new("sqlite", columns);
    session.change_dialect("postgresql");
    assert_eq!(
        types_of(&mut session),
        [
            named("bigint"),
            named("double precision"),
            named("varchar"),
            named("numeric"),
            named("boolean"),
        ]
    );
    assert_eq!(
        session.column(1)["default"]["value"],
        json!("gen_random_uuid()")
    );
    assert_eq!(session.column(2)["default"]["value"], json!("now()"));
}
