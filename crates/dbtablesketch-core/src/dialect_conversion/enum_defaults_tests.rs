//! `dialect.change` from `PostgreSQL` takes the cast to a named enum off a default when the enum
//! becomes values or a check (DB-14.1); `change-dialect-enum-defaults.test.ts` holds the same cases
//! for the TypeScript core.

use serde_json::{Value, json};

use super::sqlite_tests::DialectSession;
use crate::protocol::Bytes;

/// Each other dialect with an enum column's type after the switch and whether that is listed.
const OTHER_DIALECTS: [(&str, &str, bool); 4] = [
    ("mysql", "enum", false),
    ("mariadb", "enum", false),
    ("sqlite", "text", true),
    ("sqlserver", "nvarchar(255)", true),
];

/// A `PostgreSQL` diagram with `core.order_status` and a column of it for each default.
fn shop_with_defaults(defaults: &[&str], array_dims: u32) -> DialectSession {
    let mut session = DialectSession::new("postgresql", json!([]));
    session.apply(json!([
        { "op": "schema.add", "schema": { "id": "s-core", "name": "core" } },
        { "op": "enum.add", "enum": {
            "id": "e-status", "schema_id": "s-core", "name": "order_status",
            "values": [{ "name": "pending", "comment": "" }, { "name": "it's paid", "comment": "" }],
        } },
    ]));
    for (position, value) in defaults.iter().enumerate() {
        session.apply(json!([
            { "op": "column.add", "table_id": "t-things", "column": {
                "id": format!("c-{position}"), "name": format!("column_{position}"),
                "type": { "enum_id": "e-status", "array_dims": array_dims },
                "default": expression(value),
            } },
        ]));
    }
    session
}

fn expression(value: &str) -> Value {
    json!({ "kind": "expression", "value": value })
}

// AC: DB-14.1
#[test]
fn a_text_with_only_the_enums_cast_becomes_a_plain_text() {
    for (dialect, new_type, is_listed) in OTHER_DIALECTS {
        let mut session = shop_with_defaults(
            &["'pending'::core.order_status", "'it''s paid'::order_status"],
            0,
        );
        let before = session.document();
        let listed = if is_listed {
            json!([["order_status", new_type], ["order_status", new_type]])
        } else {
            json!([])
        };
        assert_eq!(session.change_dialect(dialect), listed, "{dialect}");
        for (position, text) in ["pending", "it's paid"].iter().enumerate() {
            assert_eq!(
                session.column(position)["default"],
                json!({ "kind": "string", "value": text }),
                "{dialect}"
            );
        }
        if cfg!(feature = "file-exports") {
            let exported = session.send(
                "export",
                json!({ "format": "sql", "scope": "all", "options": {} }),
            );
            let bytes = Bytes::from_json(&exported["result"]["bytes"]).expect("the file's bytes");
            let sql = String::from_utf8(bytes.0).expect("text");
            assert!(sql.contains("'pending'"), "{dialect}: {sql}");
            assert!(!sql.contains("::"), "{dialect}: {sql}");
        }
        session.send("undo", json!({}));
        assert_eq!(session.document()["schema"], before["schema"], "{dialect}");
    }
}

// AC: DB-14.1
#[test]
fn a_longer_default_that_casts_to_the_enum_is_kept_and_listed() {
    let longer = "lower('PENDING')::core.order_status";
    let other_type = "'pending'::billing.order_status";
    for (dialect, new_type, _) in OTHER_DIALECTS {
        let mut session = shop_with_defaults(&[longer, other_type], 0);
        let listed = session.change_dialect(dialect);
        assert_eq!(
            listed[0],
            json!([
                format!("order_status default {longer}"),
                format!("{new_type} default {longer}")
            ])
        );
        assert_eq!(session.column(0)["default"], expression(longer));
        assert_eq!(session.column(1)["default"], expression(other_type));
    }
}

// AC: DB-14.1
#[test]
fn an_array_of_enums_keeps_its_default_and_is_listed_once_with_it() {
    let array = "'{pending}'::core.order_status[]";
    let mut session = shop_with_defaults(&[array], 1);
    assert_eq!(
        session.change_dialect("sqlite"),
        json!([[
            format!("order_status[] default {array}"),
            format!("text default {array}")
        ]])
    );
    assert_eq!(session.column(0)["default"], expression(array));
}
