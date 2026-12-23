//! An import's foreign keys to tables on the canvas (IM-13). The cases are shared
//! (`packages/core-protocol/fixtures/import-links/cases.json`) with the TypeScript core's test
//! (`import/links-to-diagram.test.ts`), which describes the file, so both cores link the same.

use std::time::Instant;

use serde_json::{Map, Value, json};

use crate::model::{Diagram, RelationshipEnd};
use crate::{Core, CoreEnvironment};

const LINK_CASES: &str =
    include_str!("../../../../packages/core-protocol/fixtures/import-links/cases.json");

/// A stopped clock and random bytes that count up, so thousands of ids all differ.
struct CountingEnvironment {
    next_number: u128,
}

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        self.next_number += 1;
        let number_bytes = self.next_number.to_be_bytes();
        for (byte, number_byte) in bytes.iter_mut().rev().zip(number_bytes.iter().rev()) {
            *byte = *number_byte;
        }
    }
}

pub(super) struct Canvas {
    core: Core,
    environment: CountingEnvironment,
    next_request_id: u64,
}

impl Canvas {
    /// The file as the open diagram.
    pub(super) fn open(file_text: &str) -> Self {
        let mut canvas = Self::without_diagram();
        canvas.call(
            "open",
            json!({ "bytes": { "$bytes": file_text.as_bytes() } }),
        );
        canvas
    }

    pub(super) fn without_diagram() -> Self {
        Self {
            core: Core::new("9.9.9"),
            environment: CountingEnvironment { next_number: 0 },
            next_request_id: 1,
        }
    }

    /// A diagram that holds the tables of the SQL.
    fn new(dialect: &Value, sql: &str) -> Self {
        let mut canvas = Self::without_diagram();
        canvas.call("new", json!({ "name": "Shop", "dialect": dialect }));
        let parsed = canvas.parse(dialect, sql);
        canvas.apply_import(&parsed, &json!("keep_both"));
        canvas
    }

    /// Sends a request, runs any job it starts to the end and returns its result.
    pub(super) fn call(&mut self, request_type: &str, payload: Value) -> Value {
        let response = self.respond(request_type, payload);
        assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
        response["result"].clone()
    }

    /// As `call`, with the whole response, which can be a failure.
    pub(super) fn respond(&mut self, request_type: &str, payload: Value) -> Value {
        let request = json!({
            "v": 1, "id": self.next_request_id, "type": request_type, "payload": payload,
        });
        self.next_request_id += 1;
        let mut messages = self.core.handle_message(&request, &mut self.environment);
        while self.core.has_pending_work() {
            messages.extend(self.core.run_pending_work(&mut self.environment));
        }
        messages
            .into_iter()
            .find(|message| message.get("ok").is_some())
            .expect("a response")
    }

    fn parse(&mut self, dialect: &Value, sql: &str) -> Value {
        self.parse_text(&json!("sql"), dialect, sql)
    }

    fn parse_text(&mut self, format: &Value, dialect: &Value, text: &str) -> Value {
        self.call(
            "import.parse",
            json!({ "bytes": { "$bytes": text.as_bytes() }, "format": format, "dialect": dialect }),
        )
    }

    pub(super) fn apply_import(&mut self, parsed: &Value, on_conflict: &Value) -> Value {
        self.call(
            "import.apply",
            json!({ "import_id": parsed["import_id"], "on_conflict": on_conflict }),
        )
    }

    pub(super) fn diagram(&mut self) -> Diagram {
        let open = self.core.state_for_tests().open.as_ref();
        open.expect("a document").diagram.clone()
    }

    /// The schema, layout and settings as JSON text.
    pub(super) fn content(&mut self) -> String {
        let diagram = self.diagram();
        json!([diagram.schema, diagram.layout, diagram.settings]).to_string()
    }

    fn table_id(&mut self, table_name: &Value) -> String {
        let diagram = self.diagram();
        let mut tables = diagram.schema.tables.iter();
        let table = tables.find(|table| json!(table.name) == *table_name);
        table.expect("a table on the canvas").id.clone()
    }

    /// What a case changes between the parse and the apply.
    fn change(&mut self, change: &Value) {
        let operation = if let Some(names) = change.get("rename") {
            let table_id = self.table_id(&names[0]);
            json!({ "op": "table.update", "id": table_id, "set": { "name": names[1] } })
        } else {
            json!({ "op": "objects.delete", "ids": [self.table_id(&change["delete"])] })
        };
        self.call(
            "apply",
            json!({ "label": "Edit", "merge_key": null, "ops": [operation] }),
        );
    }
}

fn joined_lines(lines: &Value) -> String {
    let lines = lines.as_array().expect("SQL lines").iter();
    lines
        .filter_map(Value::as_str)
        .collect::<Vec<_>>()
        .join("\n")
}

fn end_text(diagram: &Diagram, end: &RelationshipEnd) -> String {
    let mut tables = diagram.schema.tables.iter();
    let table = tables
        .find(|table| table.id == end.table_id)
        .expect("the end's table");
    let mut schemas = diagram.schema.schemas.iter();
    let schema_name = schemas
        .find(|namespace| Some(&namespace.id) == table.schema_id.as_ref())
        .map_or(String::new(), |namespace| format!("{}.", namespace.name));
    let column_names: Vec<&str> = end
        .column_ids
        .iter()
        .map(|column_id| {
            let column = table.columns.iter().find(|column| column.id == *column_id);
            column.expect("the end's column").name.as_str()
        })
        .collect();
    format!("{schema_name}{}({})", table.name, column_names.join(", "))
}

/// `orders(user_id) > auth.users(id) many_to_one optional`, then its name and actions if any.
fn described_relationships(diagram: &Diagram) -> Vec<String> {
    let word = |value: Value| value.as_str().unwrap_or_default().to_string();
    let relationships = diagram.schema.relationships.iter();
    relationships
        .map(|relationship| {
            let optional = if relationship.from_optional {
                "optional"
            } else {
                "required"
            };
            let mut words = vec![
                end_text(diagram, &relationship.from),
                ">".to_string(),
                end_text(diagram, &relationship.to),
                word(json!(relationship.kind)),
                optional.to_string(),
            ];
            words.extend(relationship.name.clone());
            words.extend(relationship.on_delete.map(|action| word(json!(action))));
            if let Some(action) = relationship.on_update {
                words.extend(["-".to_string(), word(json!(action))]);
            }
            words.join(" ")
        })
        .collect()
}

/// Runs the cases of a criterion: the log, the count and the relationships; then undo and redo.
fn run_cases(criterion: &str) {
    let every_case: Map<String, Value> =
        serde_json::from_str(LINK_CASES).expect("the shared cases");
    let cases = every_case[criterion].as_array().expect("cases");
    assert!(!cases.is_empty());
    for link_case in cases {
        let title = &link_case["title"];
        let dialect = &link_case["dialect"];
        let mut canvas = Canvas::new(dialect, &joined_lines(&link_case["canvas"]));
        let sql_format = json!("sql");
        let format = link_case.get("format").unwrap_or(&sql_format);
        let parsed = canvas.parse_text(format, dialect, &joined_lines(&link_case["import"]));
        assert_eq!(parsed["warnings"], link_case["warnings"], "{title}");
        assert_eq!(
            parsed["stats"]["relationships"], link_case["parsed_relationships"],
            "{title}"
        );
        if let Some(change) = link_case.get("between") {
            canvas.change(change);
        }
        let before = canvas.content();
        canvas.apply_import(&parsed, &link_case["on_conflict"]);
        let imported = canvas.content();
        assert_eq!(
            json!(described_relationships(&canvas.diagram())),
            link_case["relationships"],
            "{title}"
        );
        canvas.call("undo", json!({}));
        assert_eq!(canvas.content(), before, "undo: {title}");
        canvas.call("redo", json!({}));
        assert_eq!(canvas.content(), imported, "redo: {title}");
    }
}

// AC: IM-13.1
#[test]
fn a_foreign_key_to_a_table_only_on_the_canvas_links_to_it_and_the_log_says_so() {
    run_cases("IM-13.1");
}

// AC: IM-13.2
#[test]
fn a_foreign_key_to_a_table_or_column_nobody_has_makes_no_relationship_and_is_in_the_log() {
    run_cases("IM-13.2");
}

// AC: IM-13.3
#[test]
fn a_foreign_key_to_a_table_the_import_has_too_links_to_the_imported_one() {
    run_cases("IM-13.3");
}

// AC: IM-13.4
#[test]
fn undo_takes_the_links_with_the_import_and_leaves_the_existing_tables_as_they_were() {
    let mysql = json!("mysql");
    let mut canvas = Canvas::new(&mysql, "CREATE TABLE users (id int PRIMARY KEY);");
    let users = canvas.diagram().schema.tables[0].clone();
    let before = canvas.content();
    let parsed = canvas.parse(
        &mysql,
        "CREATE TABLE orders (id int PRIMARY KEY, user_id int, FOREIGN KEY (user_id) REFERENCES users (id));",
    );
    let applied = canvas.apply_import(&parsed, &json!("keep_both"));
    let diagram = canvas.diagram();
    let imported = canvas.content();
    assert_eq!(diagram.schema.tables[0], users);
    let link_id = json!(diagram.schema.relationships[0].id);
    assert!(
        applied["created_ids"]
            .as_array()
            .expect("ids")
            .contains(&link_id)
    );
    canvas.call("undo", json!({}));
    assert_eq!(canvas.content(), before);
    canvas.call("redo", json!({}));
    assert_eq!(canvas.content(), imported);
}

// AC: IM-13.2
#[test]
fn open_of_sql_has_no_canvas_so_a_foreign_key_outside_the_file_is_a_warning() {
    let mut canvas = Canvas::new(&json!("mysql"), "CREATE TABLE users (id int PRIMARY KEY);");
    let sql = "CREATE TABLE orders (id int, user_id int REFERENCES users (id));";
    let opened = canvas.call(
        "open",
        json!({ "bytes": { "$bytes": sql.as_bytes() }, "format": "sql" }),
    );
    assert_eq!(
        opened["warnings"],
        json!([
            "Line 1: Foreign key on orders refers to table users, which is not defined; it was not imported"
        ])
    );
}

// AC: IM-13.1
#[test]
fn a_thousand_foreign_keys_into_a_thousand_tables_on_the_canvas_link_quickly() {
    let lines =
        |line_of: &dyn Fn(usize) -> String| (0..1000).map(line_of).collect::<Vec<_>>().join("\n");
    let mysql = json!("mysql");
    let targets = lines(&|number| format!("CREATE TABLE target_{number} (id int PRIMARY KEY);"));
    let mut canvas = Canvas::new(&mysql, &targets);
    let sources = lines(&|number| {
        format!(
            "CREATE TABLE source_{number} (id int PRIMARY KEY, target_id int, FOREIGN KEY (target_id) REFERENCES target_{number} (id));"
        )
    });
    let parsed = canvas.parse(&mysql, &sources);
    assert_eq!(parsed["stats"]["relationships"], json!(1000));
    let started = Instant::now();
    canvas.apply_import(&parsed, &json!("keep_both"));
    let seconds = started.elapsed().as_secs_f64();
    assert!(seconds < 5.0, "applying took {seconds} s");
    assert_eq!(canvas.diagram().schema.relationships.len(), 1000);
}
