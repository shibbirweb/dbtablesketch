//! The rule registry and the `issues` event as the session sends it; what each rule reports is
//! checked against the TypeScript core on the shared fixtures
//! (`tests/validation_issue_fixtures.rs`).

use serde_json::{Value, json};

use super::error_rules::MultipleCascadePaths;
use super::{Severity, VALIDATION_RULES, ValidationRule};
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
    assert_eq!(first_warning, 8);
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
    assert_eq!(VALIDATION_RULES.len(), 20);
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

/// How many issues of the code `validate` reports for a diagram of the dialect whose
/// `books.author_id` points to `authors.id`, each column with its type name.
fn issue_count_with_key_types(
    dialect: &str,
    key_type: &str,
    target_type: &str,
    code: &str,
) -> usize {
    let mut session = ValidationSession::new();
    session.send("new", json!({ "name": "Library", "dialect": dialect }));
    let column = |id: &str, name: &str, type_name: &str, is_primary_key: bool| {
        json!({
            "id": id,
            "name": name,
            "type": { "name": type_name, "params": [], "array_dims": 0 },
            "nullable": false,
            "primary_key": is_primary_key,
        })
    };
    let messages = session.apply(json!([
        { "op": "table.add", "table": { "id": "t-authors", "name": "authors", "columns": [
            column("c-authors-id", "id", target_type, true),
        ] } },
        { "op": "table.add", "table": { "id": "t-books", "name": "books", "columns": [
            column("c-books-id", "id", target_type, true),
            column("c-books-author", "author_id", key_type, false),
        ] } },
        { "op": "relationship.add", "relationship": {
            "id": "r-books-authors",
            "kind": "many_to_one",
            "from": { "table_id": "t-books", "column_ids": ["c-books-author"] },
            "to": { "table_id": "t-authors", "column_ids": ["c-authors-id"] },
            "from_optional": false,
        } },
    ]));
    assert_eq!(response(&messages)["ok"], json!(true), "{messages:?}");
    let answer = session.send("validate", json!({}));
    response(&answer)["result"]["warnings"]
        .as_array()
        .expect("a list of warnings")
        .iter()
        .filter(|issue| issue["code"] == json!(code))
        .count()
}

// AC: DB-10.3
#[test]
fn a_type_name_sqlite_does_not_list_is_not_an_unknown_type() {
    let unknown_type_count = |dialect: &str, type_name: &str| {
        issue_count_with_key_types(dialect, type_name, type_name, "unknown_type")
    };
    for type_name in ["citext", "UNSIGNED BIG INT", "point", "string"] {
        assert_eq!(unknown_type_count("sqlite", type_name), 0, "{type_name}");
    }
    assert_eq!(unknown_type_count("mysql", "citext"), 3);
}

// AC: DB-10.3
#[test]
fn a_sqlite_foreign_key_matches_its_target_by_affinity() {
    let mismatch_count = |key_type: &str| {
        issue_count_with_key_types("sqlite", key_type, "integer", "foreign_key_type_mismatch")
    };
    assert_eq!(mismatch_count("int"), 0);
    assert_eq!(mismatch_count("text"), 1);
}

// AC: DB-15.2
#[test]
fn a_type_name_sql_server_does_not_have_is_an_unknown_type() {
    let unknown_type_count = |type_name: &str| {
        issue_count_with_key_types("sqlserver", type_name, type_name, "unknown_type")
    };
    assert_eq!(unknown_type_count("citext"), 3);
    assert_eq!(unknown_type_count("NVARCHAR"), 0);
}

// AC: DB-15.2
#[test]
fn a_sql_server_foreign_key_matches_its_target_by_the_catalog_name() {
    let mismatch_count = |key_type: &str, target_type: &str| {
        issue_count_with_key_types(
            "sqlserver",
            key_type,
            target_type,
            "foreign_key_type_mismatch",
        )
    };
    assert_eq!(mismatch_count("varchar", "nvarchar"), 1);
    assert_eq!(mismatch_count("national char varying", "nvarchar"), 0);
    assert_eq!(mismatch_count("numeric", "decimal"), 0);
}

/// The `multiple_cascade_paths` issues of foreign keys given as (from, to, on delete, on update),
/// each as its message and its relationship's id, `r-<position>`.
fn cascade_issues(
    dialect: &str,
    keys: &[(&str, &str, Option<&str>, Option<&str>)],
) -> Vec<(String, String)> {
    let mut session = ValidationSession::new();
    session.send("new", json!({ "name": "Shop", "dialect": dialect }));
    let mut table_names: Vec<&str> = Vec::new();
    for (from, to, ..) in keys {
        for name in [to, from] {
            if !table_names.contains(name) {
                table_names.push(name);
            }
        }
    }
    let tables = table_names.iter().map(|name| {
        json!({ "op": "table.add", "table": { "id": format!("t-{name}"), "name": name,
            "columns": [{ "id": format!("c-{name}"), "name": "id",
                "type": { "name": "bigint", "params": [], "array_dims": 0 }, "primary_key": true }],
        } })
    });
    let relationships =
        keys.iter()
            .enumerate()
            .map(|(position, (from, to, on_delete, on_update))| {
                json!({ "op": "relationship.add", "relationship": {
                "id": format!("r-{position}"), "name": format!("key_{position}"),
                "kind": "many_to_one",
                "from": { "table_id": format!("t-{from}"), "column_ids": [format!("c-{from}")] },
                "to": { "table_id": format!("t-{to}"), "column_ids": [format!("c-{to}")] },
                "on_delete": on_delete, "on_update": on_update,
            } })
            });
    let applied = session.apply(tables.chain(relationships).collect());
    assert_eq!(response(&applied)["ok"], json!(true), "{applied:?}");
    let validated = session.send("validate", json!({}));
    response(&validated)["result"]["errors"]
        .as_array()
        .expect("the errors")
        .iter()
        .filter(|issue| issue["code"] == json!("multiple_cascade_paths"))
        .map(|issue| {
            let text = |value: &Value| value.as_str().expect("a text").to_string();
            (text(&issue["message"]), text(&issue["object_ids"][0]))
        })
        .collect()
}

const CASCADE: Option<&str> = Some("cascade");

// AC: DB-15.8
#[test]
fn two_cascading_keys_between_the_same_tables_are_an_error_on_sql_server_only() {
    let keys = [
        ("orders", "users", CASCADE, None),
        ("orders", "users", CASCADE, None),
    ];
    let expected =
        "orders is reached from users by two cascading foreign keys, which SQL Server refuses";
    assert_eq!(
        cascade_issues("sqlserver", &keys),
        [(expected.to_string(), "r-1".to_string())]
    );
    for dialect in ["postgresql", "mysql", "mariadb", "sqlite"] {
        assert_eq!(cascade_issues(dialect, &keys), [], "{dialect}");
    }
}

// AC: DB-15.8
#[test]
fn a_diamond_a_circle_and_a_self_reference_are_one_error_each() {
    let found = cascade_issues(
        "sqlserver",
        &[
            ("teams", "companies", CASCADE, None),
            ("offices", "companies", CASCADE, None),
            ("desks", "teams", CASCADE, None),
            ("desks", "offices", Some("set_null"), None),
            ("books", "authors", CASCADE, None),
            ("authors", "books", Some("set_default"), None),
            ("categories", "categories", CASCADE, None),
        ],
    );
    let expected = [
        (
            "desks is reached from companies by two cascading foreign keys",
            "r-3",
        ),
        (
            "authors and books reach each other by cascading foreign keys",
            "r-5",
        ),
        (
            "categories is reached from itself by a cascading foreign key",
            "r-6",
        ),
    ]
    .map(|(problem, id)| {
        (
            format!("{problem}, which SQL Server refuses"),
            id.to_string(),
        )
    });
    assert_eq!(found, expected);
}

// AC: DB-15.8
#[test]
fn no_action_ends_a_path_and_deletes_and_updates_are_followed_on_their_own() {
    for ending in [Some("no_action"), Some("restrict"), None] {
        let keys = [
            ("teams", "companies", CASCADE, None),
            ("desks", "companies", CASCADE, None),
            ("desks", "teams", ending, None),
            ("teams", "teams", ending, None),
        ];
        assert_eq!(cascade_issues("sqlserver", &keys), [], "{ending:?}");
    }
    let one_each = [
        ("orders", "users", CASCADE, None),
        ("orders", "users", None, CASCADE),
    ];
    assert_eq!(cascade_issues("sqlserver", &one_each), []);
}

// AC: DB-15.8
#[test]
fn set_null_and_set_default_go_on_only_by_update_keys() {
    for action in [Some("set_null"), Some("set_default")] {
        let taken = [
            ("teams", "companies", action, None),
            ("desks", "teams", CASCADE, None),
            ("desks", "companies", CASCADE, None),
            ("books", "authors", action, None),
            ("authors", "books", action, None),
        ];
        assert_eq!(cascade_issues("sqlserver", &taken), [], "{action:?}");
        let refused = [
            ("teams", "companies", action, None),
            ("desks", "teams", None, CASCADE),
            ("desks", "companies", CASCADE, None),
        ];
        assert_eq!(cascade_issues("sqlserver", &refused).len(), 1, "{action:?}");
    }
    let through_another_table = [
        ("authors", "pages", CASCADE, None),
        ("pages", "books", None, CASCADE),
        ("books", "authors", Some("set_null"), None),
    ];
    let expected =
        "pages is reached from itself by a cascading foreign key, which SQL Server refuses";
    assert_eq!(
        cascade_issues("sqlserver", &through_another_table),
        [(expected.to_string(), "r-2".to_string())]
    );
}

// AC: DB-15.8
#[test]
fn a_chain_of_2000_tables_is_checked_quickly() {
    let mut session = ValidationSession::new();
    session.send("new", json!({ "name": "Chain", "dialect": "sqlserver" }));
    let tables = (0..=2000).map(|number| {
        json!({ "op": "table.add", "table": { "id": format!("t-{number}"),
            "name": format!("table_{number}"), "columns": [{ "id": format!("c-{number}"),
                "name": "id", "type": { "name": "bigint", "params": [], "array_dims": 0 } }],
        } })
    });
    let relationships = (0..2000).map(|number| {
        let next = number + 1;
        json!({ "op": "relationship.add", "relationship": {
            "id": format!("r-{number}"), "name": format!("key_{number}"), "kind": "many_to_one",
            "from": { "table_id": format!("t-{next}"), "column_ids": [format!("c-{next}")] },
            "to": { "table_id": format!("t-{number}"), "column_ids": [format!("c-{number}")] },
            "on_delete": "cascade", "on_update": null,
        } })
    });
    session.apply(tables.chain(relationships).collect());
    let open = session.core.state_for_tests().open.as_ref();
    let mut document = open.expect("a document").diagram.clone();
    assert_eq!(document.schema.relationships.len(), 2000);
    for _ in 0..2 {
        let started_at = std::time::Instant::now();
        assert_eq!(MultipleCascadePaths.check(&document), []);
        assert!(started_at.elapsed() < std::time::Duration::from_millis(200));
        document.schema.relationships.reverse();
    }
}

// AC: CO-20.7
#[test]
fn an_empty_check_and_a_shared_check_name_are_errors_until_they_are_fixed() {
    let mut session = ValidationSession::new();
    session.send("new", json!({ "name": "Shop", "dialect": "postgresql" }));
    let check = |id: &str, name: Value, expression: &str| json!({ "id": id, "name": name, "expression": expression });
    session.apply(json!([
        { "op": "table.add", "table": { "id": "t-products", "name": "products",
            "columns": [{ "id": "c-price", "name": "price", "primary_key": true }] } },
        { "op": "check.add", "parent_id": "c-price",
            "check": check("k-price", json!("Good_Price"), " ") },
        { "op": "check.add", "parent_id": "t-products",
            "check": check("k-products", json!("good_price"), "price > 0") },
        { "op": "check.add", "parent_id": "t-products",
            "check": check("k-unnamed-1", Value::Null, "price > 1") },
        { "op": "check.add", "parent_id": "t-products",
            "check": check("k-unnamed-2", Value::Null, "price > 2") },
    ]));
    let errors = |session: &mut ValidationSession| {
        response(&session.send("validate", json!({})))["result"]["errors"].clone()
    };
    assert_eq!(
        errors(&mut session),
        json!([
            { "code": "empty_check", "message": "Check Good_Price of table products has no expression",
                "object_ids": ["t-products", "c-price", "k-price"] },
            { "code": "duplicate_check_name",
                "message": "Table products has 2 checks named Good_Price",
                "object_ids": ["t-products", "k-price", "k-products"] },
        ])
    );
    // A file with an empty expression would not open again.
    let refused = session.apply(json!([
        { "op": "check.update", "id": "k-price", "set": { "expression": "" } },
    ]));
    assert_eq!(response(&refused)["error"]["code"], json!("invalid_op"));
    session.apply(json!([
        { "op": "check.update", "id": "k-price", "set": { "name": null, "expression": "price > 3" } },
    ]));
    assert_eq!(errors(&mut session), json!([]));
}
