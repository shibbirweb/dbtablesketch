//! The rule registry and the `issues` event as the session sends it; what each rule reports is
//! checked against the TypeScript core on the shared fixtures
//! (`tests/validation_issue_fixtures.rs`).

use serde_json::{Value, json};

use super::{Severity, VALIDATION_RULES};
use crate::Core;
use crate::core::tests::FixedEnvironment;

/// A core and the requests sent to it.
struct ValidationSession {
    core: Core,
    environment: FixedEnvironment,
    next_request_id: u64,
}

impl ValidationSession {
    fn new() -> Self {
        Self {
            core: Core::new("9.9.9"),
            environment: FixedEnvironment::new(),
            next_request_id: 1,
        }
    }

    /// Sends a request and returns every message it caused, the response last.
    fn send(&mut self, request_type: &str, payload: Value) -> Vec<Value> {
        let request = json!({
            "v": 1, "id": self.next_request_id, "type": request_type, "payload": payload,
        });
        self.next_request_id += 1;
        self.core.handle_message(&request, &mut self.environment)
    }

    fn apply(&mut self, ops: Value) -> Vec<Value> {
        self.send(
            "apply",
            json!({ "label": "Edit", "merge_key": null, "ops": ops }),
        )
    }
}

fn event_names(messages: &[Value]) -> Vec<&Value> {
    messages.iter().map(|message| &message["event"]).collect()
}

fn response(messages: &[Value]) -> &Value {
    messages.last().expect("a response")
}

#[test]
fn every_rule_is_registered_once_errors_first() {
    let first_warning = VALIDATION_RULES
        .iter()
        .position(|rule| rule.severity() == Severity::Warning)
        .expect("a warning rule");
    assert_eq!(first_warning, 5);
    assert!(
        VALIDATION_RULES[first_warning..]
            .iter()
            .all(|rule| rule.severity() == Severity::Warning)
    );
    for (position, rule) in VALIDATION_RULES.iter().enumerate() {
        assert!(
            VALIDATION_RULES[..position]
                .iter()
                .all(|earlier| earlier.code() != rule.code()),
            "{} is registered twice",
            rule.code()
        );
    }
    assert_eq!(VALIDATION_RULES.len(), 15);
}

#[test]
fn validate_needs_a_document() {
    let mut session = ValidationSession::new();
    let messages = session.send("validate", json!({}));
    assert_eq!(response(&messages)["error"]["code"], json!("no_document"));
}

#[test]
fn issues_go_out_after_new_and_after_each_change_that_alters_them() {
    let mut session = ValidationSession::new();
    let created = session.send("new", json!({ "name": "Shop", "dialect": "postgresql" }));
    assert_eq!(
        created[2],
        json!({ "v": 1, "event": "issues", "revision": 0, "payload": { "errors": [], "warnings": [] } })
    );

    let added = session.apply(json!([
        { "op": "table.add", "table": { "id": "t-orders", "name": "orders", "columns": [
            { "id": "c-orders-number", "name": "number" },
        ] } },
    ]));
    assert_eq!(
        event_names(&added),
        [
            &json!("changed"),
            &json!("history"),
            &json!("dirty"),
            &json!("issues"),
            &Value::Null
        ]
    );
    let warning = json!({
        "code": "table_without_primary_key",
        "message": "orders has no primary key",
        "object_ids": ["t-orders"],
    });
    assert_eq!(added[3]["payload"]["warnings"], json!([warning]));
    assert_eq!(response(&added)["result"]["issues_changed"], json!(true));

    let unchanged = session.apply(json!([
        { "op": "table.update", "id": "t-orders", "set": { "comment": "Placed orders" } },
    ]));
    assert!(!event_names(&unchanged).contains(&&json!("issues")));
    assert_eq!(
        response(&unchanged)["result"]["issues_changed"],
        json!(false)
    );
    let validated = session.send("validate", json!({}));
    assert_eq!(
        response(&validated)["result"],
        json!({ "errors": [], "warnings": [warning] })
    );

    let undone = session.send("undo", json!({}));
    assert!(!event_names(&undone).contains(&&json!("issues")));
    let undone = session.send("undo", json!({}));
    assert_eq!(
        undone[undone.len() - 2]["payload"],
        json!({ "errors": [], "warnings": [] })
    );
    let redone = session.send("redo", json!({}));
    assert_eq!(
        redone[redone.len() - 2]["payload"]["warnings"],
        json!([warning])
    );

    let closed = session.send("close", json!({}));
    assert_eq!(
        closed[closed.len() - 2]["payload"],
        json!({ "errors": [], "warnings": [] })
    );
}
