//! Defaults that cast to an enum follow its new name (IM-11.2). The TypeScript core has the same
//! cases (`operations/enum-casts.test.ts`).

use serde_json::{Value, json};

use super::enum_casts::{
    DefaultWithoutEnum, EnumTypeName, column_default_with_renamed_enum, default_without_enum,
};
use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::model::ColumnDefault;
use crate::protocol::Bytes;

fn in_schema(schema_name: &str, name: &str) -> EnumTypeName {
    EnumTypeName {
        schema_name: Some(schema_name.to_string()),
        name: name.to_string(),
    }
}

fn in_core(name: &str) -> EnumTypeName {
    in_schema("core", name)
}

fn without_schema(name: &str) -> EnumTypeName {
    EnumTypeName {
        schema_name: None,
        name: name.to_string(),
    }
}

/// The new text of an expression default, or none when it is kept.
fn renamed(expression: &str, before: &EnumTypeName, after: &EnumTypeName) -> Option<String> {
    let column_default = ColumnDefault::Expression {
        value: expression.to_string(),
    };
    match column_default_with_renamed_enum(Some(&column_default), before, after)? {
        ColumnDefault::Expression { value } => Some(value),
        other => panic!("{expression} became {other:?}"),
    }
}

// AC: IM-11.2
#[test]
fn a_cast_at_the_end_takes_the_enums_new_name() {
    let status = in_core("order_status");
    let state = in_core("order_state");
    let same_name = "order_status";
    let cases = [
        ("'new'::order_status", &status, &state, "'new'::order_state"),
        (
            "'new'::core.order_status",
            &status,
            &state,
            "'new'::core.order_state",
        ),
        (
            r#"'new'::"core"."order_status""#,
            &status,
            &state,
            "'new'::core.order_state",
        ),
        (
            "'new'::Core.ORDER_Status",
            &status,
            &state,
            "'new'::core.order_state",
        ),
        (
            "'new' :: order_status",
            &status,
            &state,
            "'new' :: order_state",
        ),
        (
            "'{new}'::core.order_status[]",
            &status,
            &state,
            "'{new}'::core.order_state[]",
        ),
        (
            "'{new}'::order_status[3] []",
            &status,
            &state,
            "'{new}'::order_state[3] []",
        ),
        (
            "'new'::text::order_status",
            &status,
            &state,
            "'new'::text::order_state",
        ),
        (
            "'new'::order_status",
            &status,
            &in_core("Order State"),
            r#"'new'::"Order State""#,
        ),
        (
            "'new'::order_status",
            &status,
            &in_core("user"),
            r#"'new'::"user""#,
        ),
        (
            r#"'new'::"a::""b""#,
            &in_core(r#"a::"b"#),
            &in_core(r#"c"d"#),
            r#"'new'::"c""d""#,
        ),
        (
            "'new'::état",
            &in_core("état"),
            &state,
            "'new'::order_state",
        ),
        // Another schema.
        (
            "'new'::core.order_status",
            &status,
            &in_schema("Sales", same_name),
            r#"'new'::"Sales".order_status"#,
        ),
        (
            "'new'::core.order_status",
            &status,
            &without_schema(same_name),
            "'new'::order_status",
        ),
        (
            "'new'::order_status",
            &without_schema(same_name),
            &status,
            "'new'::core.order_status",
        ),
        (
            "'new'::public.order_status",
            &without_schema(same_name),
            &without_schema("order_state"),
            "'new'::public.order_state",
        ),
    ];
    for (expression, before, after, expected) in cases {
        assert_eq!(
            renamed(expression, before, after).as_deref(),
            Some(expected),
            "{expression}"
        );
    }
}

// AC: IM-11.2
#[test]
fn any_other_text_is_kept() {
    let status = in_core("order_status");
    let state = in_core("order_state");
    let cases = [
        // A name that only starts or ends like the enum's.
        ("'new'::order_status_old", &status, &state),
        ("'new'::old_order_status", &status, &state),
        // Another type, also one with the same name in another schema.
        ("'new'::text", &status, &state),
        ("'new'::billing.order_status", &status, &state),
        (r#"'new'::"ORDER_STATUS""#, &status, &state),
        ("'new'::Order_Status", &in_core("Order_Status"), &state),
        // A cast in the middle, or in a text.
        ("coalesce('new'::order_status, 'old')", &status, &state),
        ("'new'::order_status::text", &status, &state),
        ("'::order_status'", &status, &state),
        ("order_status", &status, &state),
        ("'new'::", &status, &state),
        // The enum keeps its name.
        (r#"'new' :: "order_status""#, &status, &status),
    ];
    for (expression, before, after) in cases {
        assert_eq!(renamed(expression, before, after), None, "{expression}");
    }
}

struct Session {
    core: Core,
    environment: FixedEnvironment,
}

impl Session {
    fn call(&mut self, request_type: &str, payload: &Value) -> Value {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        let messages = self.core.handle_message(&request, &mut self.environment);
        let response = messages.last().expect("a response");
        assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
        response["result"].clone()
    }

    fn apply(&mut self, operations: &Value) {
        self.call(
            "apply",
            &json!({ "label": "Edit", "merge_key": null, "ops": operations }),
        );
    }

    fn defaults(&mut self) -> Vec<Value> {
        let open = self.core.state_for_tests().open.as_ref().expect("open");
        open.diagram.schema.tables[0]
            .columns
            .iter()
            .map(|column| json!(column.default)["value"].clone())
            .collect()
    }
}

// AC: IM-11.2
#[test]
fn enum_update_renames_the_casts_in_the_columns_that_use_the_enum_in_one_undo_step() {
    let mut session = Session {
        core: Core::new("9.9.9"),
        environment: FixedEnvironment::new(),
    };
    session.call("new", &json!({ "name": "Shop", "dialect": "postgresql" }));
    let enum_type = json!({ "enum_id": "e-status", "array_dims": 0 });
    let text = json!({ "name": "text", "params": [], "array_dims": 0 });
    let cast = "'new'::order_status";
    session.apply(&json!([
        { "op": "schema.add", "schema": { "id": "s-core", "name": "core" } },
        { "op": "enum.add", "enum": {
            "id": "e-status", "name": "order_status", "values": [{ "name": "new", "comment": "" }],
        } },
        { "op": "table.add", "table": { "id": "t-orders", "name": "orders", "columns": [
            { "id": "c-status", "name": "status", "type": enum_type,
              "default": { "kind": "expression", "value": cast } },
            { "id": "c-words", "name": "words", "type": enum_type,
              "default": { "kind": "string", "value": cast } },
            { "id": "c-label", "name": "label", "type": text,
              "default": { "kind": "expression", "value": cast } },
        ] } },
    ]));
    session.apply(&json!([
        { "op": "enum.update", "id": "e-status",
          "set": { "name": "order_state", "schema_id": "s-core" } },
    ]));
    let renamed = vec![json!("'new'::core.order_state"), json!(cast), json!(cast)];
    assert_eq!(session.defaults(), renamed);
    if cfg!(feature = "file-exports") {
        let sql = exported_sql(&mut session);
        assert!(
            sql.contains("status core.order_state NOT NULL DEFAULT 'new'::core.order_state"),
            "{sql}"
        );
    }
    session.call("undo", &json!({}));
    assert_eq!(session.defaults(), vec![json!(cast); 3]);
    session.call("redo", &json!({}));
    assert_eq!(session.defaults(), renamed);
}

/// The open diagram as SQL, in a build that writes it.
fn exported_sql(session: &mut Session) -> String {
    let exported = session.call(
        "export",
        &json!({ "format": "sql", "scope": "all", "options": {} }),
    );
    let bytes = Bytes::from_json(&exported["bytes"]).expect("the file's bytes");
    String::from_utf8(bytes.0).expect("text")
}

/// A shop whose `core.order_status` enum the first two columns of `orders` use.
fn open_shop() -> Session {
    let mut session = Session {
        core: Core::new("9.9.9"),
        environment: FixedEnvironment::new(),
    };
    session.call("new", &json!({ "name": "Shop", "dialect": "postgresql" }));
    let enum_type = json!({ "enum_id": "e-status", "array_dims": 0 });
    let text = json!({ "name": "text", "params": [], "array_dims": 0 });
    let column_with = |name: &str, column_type: &Value, value: &str| {
        json!({ "id": format!("c-{name}"), "name": name, "type": column_type,
                "default": { "kind": "expression", "value": value } })
    };
    session.apply(&json!([
        { "op": "schema.add", "schema": { "id": "s-core", "name": "core" } },
        { "op": "enum.add", "enum": {
            "id": "e-status", "schema_id": "s-core", "name": "order_status",
            "values": [{ "name": "new", "comment": "" }],
        } },
        { "op": "table.add", "table": { "id": "t-orders", "name": "orders", "columns": [
            column_with("status", &enum_type, "'new'::core.order_status"),
            column_with("bare", &enum_type, "'new'::order_status"),
            column_with("label", &text, "'new'::core.order_status"),
        ] } },
    ]));
    session
}

// AC: IM-11.2
#[test]
fn a_schemas_change_follows_in_the_casts_to_its_enums_in_one_undo_step() {
    let cases = [
        (
            json!({ "op": "schema.update", "id": "s-core", "set": { "name": "Sales" } }),
            r#"'new'::"Sales".order_status"#,
            r#"status "Sales".order_status NOT NULL DEFAULT 'new'::"Sales".order_status"#,
        ),
        (
            json!({ "op": "schema.delete", "id": "s-core" }),
            "'new'::order_status",
            "status order_status NOT NULL DEFAULT 'new'::order_status",
        ),
        (
            json!({ "op": "objects.delete", "ids": ["s-core"] }),
            "'new'::order_status",
            "status order_status NOT NULL DEFAULT 'new'::order_status",
        ),
    ];
    for (operation, new_default, exported_column) in cases {
        let mut session = open_shop();
        let before = session.defaults();
        session.apply(&json!([operation]));
        // Only the columns that use the enum change.
        let after = vec![json!(new_default), before[1].clone(), before[2].clone()];
        assert_eq!(session.defaults(), after, "{operation}");
        if cfg!(feature = "file-exports") {
            let sql = exported_sql(&mut session);
            assert!(sql.contains(exported_column), "{sql}");
        }
        session.call("undo", &json!({}));
        assert_eq!(session.defaults(), before, "{operation}");
        session.call("redo", &json!({}));
        assert_eq!(session.defaults(), after, "{operation}");
    }
}

// AC: IM-11.2
#[test]
fn a_schemas_new_comment_changes_no_default() {
    let mut session = open_shop();
    let before = session.defaults();
    session.apply(&json!([
        { "op": "schema.update", "id": "s-core", "set": { "comment": "Main" } },
    ]));
    assert_eq!(session.defaults(), before);
}

fn without_status(column_default: &ColumnDefault) -> DefaultWithoutEnum {
    default_without_enum(Some(column_default), &in_core("order_status"))
}

fn expression(value: &str) -> ColumnDefault {
    ColumnDefault::Expression {
        value: value.to_string(),
    }
}

fn string(value: &str) -> ColumnDefault {
    ColumnDefault::String {
        value: value.to_string(),
    }
}

// AC: DB-14.1
#[test]
fn a_text_with_only_the_cast_to_an_enum_that_goes_becomes_the_plain_text() {
    for (value, text) in [
        ("'new'::core.order_status", "new"),
        (r#" 'it''s new' :: "core"."order_status" "#, "it's new"),
        ("''::order_status", ""),
        ("'a::b'::order_status", "a::b"),
    ] {
        assert_eq!(
            without_status(&expression(value)),
            DefaultWithoutEnum::Text(string(text)),
            "{value}"
        );
    }
}

// AC: DB-14.1
#[test]
fn any_other_default_is_kept_when_its_enum_goes() {
    for value in [
        "'{new}'::core.order_status[]",
        "lower('NEW')::order_status",
        "'n' || 'ew'::order_status",
        "'new'::text::order_status",
        "E'new'::order_status",
        "NULL::order_status",
    ] {
        assert_eq!(
            without_status(&expression(value)),
            DefaultWithoutEnum::KeepsCast,
            "{value}"
        );
    }
    for column_default in [
        expression("'new'::billing.order_status"),
        expression("'new'::text"),
        expression("now()"),
        string("'new'::order_status"),
    ] {
        assert_eq!(
            without_status(&column_default),
            DefaultWithoutEnum::Unchanged,
            "{column_default:?}"
        );
    }
}
