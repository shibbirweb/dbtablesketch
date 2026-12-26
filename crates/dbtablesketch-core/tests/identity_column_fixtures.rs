//! The shared identity column cases (`packages/core-protocol/fixtures/identity-columns/`): what
//! each operation makes of a column's `auto_increment` and `identity`. The TypeScript core's tests
//! (`operations/identity-columns.test.ts` and `export/sqlserver-sql.test.ts`) read the same files.

use std::fs;
use std::path::Path;

use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::model::{Column, Diagram, Dialect};
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::rendering::{Detail, RenderContext, table_render};
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Map, Value, json};

const EMPTY_DIAGRAM_FILE: &str =
    include_str!("../../../packages/file-format/fixtures/valid/empty.dbts.json");

fn fixture_text(file_name: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/identity-columns")
        .join(file_name);
    fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

/// A fixed clock and random bytes that count, so every new id is another one.
struct CountingEnvironment(u8);

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        self.0 += 1;
        bytes.fill(self.0);
    }
}

struct Session {
    core: Core,
    environment: CountingEnvironment,
    next_request_id: u64,
}

impl Session {
    fn open(bytes: &[u8]) -> Self {
        let mut session = Self {
            core: Core::new("9.9.9"),
            environment: CountingEnvironment(0),
            next_request_id: 1,
        };
        session.send_ok(
            "open",
            json!({ "bytes": { "$bytes": bytes }, "name": "Diagram" }),
        );
        session
    }

    fn with_columns(dialect: &str, columns: &Value) -> Self {
        let bytes = diagram_with_columns(dialect, columns).to_string();
        Self::open(bytes.as_bytes())
    }

    fn send(&mut self, request_type: &str, payload: Value) -> Value {
        let request = json!({
            "v": 1, "id": self.next_request_id, "type": request_type, "payload": payload,
        });
        self.next_request_id += 1;
        let mut messages = self.core.handle_message(&request, &mut self.environment);
        // Opening SQL is a job that answers once its slices have run.
        while self.core.has_pending_work() {
            messages.extend(self.core.run_pending_work(&mut self.environment));
        }
        let mut responses = messages.iter();
        let response = responses.find(|message| message.get("ok").is_some());
        response.expect("a response").clone()
    }

    fn send_ok(&mut self, request_type: &str, payload: Value) -> Value {
        let response = self.send(request_type, payload);
        assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
        response["result"].clone()
    }

    fn apply(&mut self, ops: &Value) -> Value {
        self.send(
            "apply",
            json!({ "label": "Edit", "merge_key": null, "ops": ops }),
        )
    }

    /// The bytes of a `serialize` or `export` answer.
    fn bytes_of(&mut self, request_type: &str, payload: Value) -> Vec<u8> {
        let result = self.send_ok(request_type, payload);
        Bytes::from_json(&result["bytes"]).expect("bytes").0
    }

    fn document(&mut self) -> Diagram {
        let bytes = self.bytes_of("serialize", json!({ "format": "dbtablesketch" }));
        read_document(&bytes).expect("a document").diagram
    }
}

/// A case's column with every field it leaves out.
fn whole_column(given: &Value) -> Value {
    let mut fields: Map<String, Value> = serde_json::from_value(json!({
        "nullable": false, "primary_key": false, "unique": false, "auto_increment": false,
        "identity": null, "unsigned": false, "default": null, "checks": [], "comment": "",
    }))
    .expect("the default fields");
    fields.extend(given.as_object().expect("a column").clone());
    Value::Object(fields)
}

fn whole_columns(given: &Value) -> Value {
    let columns = given.as_array().expect("columns");
    columns.iter().map(whole_column).collect()
}

fn diagram_with_columns(dialect: &str, columns: &Value) -> Value {
    let mut diagram: Value = serde_json::from_str(EMPTY_DIAGRAM_FILE).expect("the empty diagram");
    diagram["dialect"] = json!(dialect);
    diagram["schema"]["tables"] = json!([{
        "id": "t-orders", "schema_id": null, "name": "orders", "alias": null, "comment": "",
        "color": null, "group_id": null, "columns": whole_columns(columns), "indexes": [],
        "checks": [], "records": null,
    }]);
    diagram
}

// AC: CO-07.1
// AC: CO-07.4
// AC: CO-07.6
#[test]
fn every_shared_case_leaves_the_columns_the_typescript_core_leaves() {
    let cases: Vec<Value> =
        serde_json::from_str(&fixture_text("cases.json")).expect("the cases are JSON");
    assert!(cases.len() >= 30, "the cases are missing");
    for case in &cases {
        let name = &case["name"];
        let dialect = case["dialect"].as_str().expect("a dialect");
        let mut session = Session::with_columns(dialect, &case["columns"]);
        let before = session.document();
        let response = session.apply(&case["ops"]);
        if let Some(error) = case.get("error") {
            assert_eq!(response["error"]["code"], error["code"], "{name}");
            assert_eq!(response["error"]["message"], error["message"], "{name}");
            assert_eq!(session.document().schema, before.schema, "{name}");
            continue;
        }
        assert_eq!(response["ok"], json!(true), "{name}: {response}");
        let expected: Vec<Column> =
            serde_json::from_value(whole_columns(&case["after"])).expect("the columns after");
        assert_eq!(
            session.document().schema.tables[0].columns,
            expected,
            "{name}"
        );
        let report = &response["result"]["dialect_change"]["columns_without_exact_match"];
        let listed = report.as_array().map(|columns| {
            let types = columns.iter();
            types
                .map(|column| json!([column["old_type"], column["new_type"]]))
                .collect::<Value>()
        });
        assert_eq!(listed.as_ref(), case.get("listed"), "{name}");
        session.send_ok("undo", json!({}));
        assert_eq!(session.document().schema, before.schema, "{name}");
    }
}

// AC: CO-07.1
#[test]
fn a_table_that_is_added_or_pasted_gets_both_fields_and_keeps_two_identities() {
    let int = json!({ "name": "int", "params": [], "array_dims": 0 });
    let mut session = Session::with_columns("sqlserver", &json!([]));
    let added = session.apply(&json!([{ "op": "table.add", "table": {
        "id": "t-new", "name": "invoices", "columns": [
            { "id": "c-id", "name": "id", "type": int, "auto_increment": true },
            { "id": "c-number", "name": "number", "type": int,
              "identity": { "seed": 100, "increment": 5 } },
        ],
    } }]));
    assert_eq!(added["ok"], json!(true), "{added}");
    let copied = session.send_ok("clipboard.copy", json!({ "ids": ["t-new"] }));
    let pasted = session.apply(&json!([{
        "op": "objects.paste", "json": copied["json"], "position": { "x": 0, "y": 0 },
    }]));
    assert_eq!(pasted["ok"], json!(true), "{pasted}");
    let tables = session.document().schema.tables;
    assert_eq!(tables.len(), 3);
    for table in &tables[1..] {
        let identities: Vec<(bool, Option<(f64, f64)>)> = table
            .columns
            .iter()
            .map(|column| {
                let identity = column.identity.as_ref();
                let numbers = identity.map(|identity| (identity.seed, identity.increment));
                (column.auto_increment, numbers)
            })
            .collect();
        assert_eq!(
            identities,
            [(true, Some((1.0, 1.0))), (true, Some((100.0, 5.0)))]
        );
    }
}

// AC: CO-07.3
#[test]
fn a_files_column_with_only_an_identity_counts_on_the_canvas_of_sql_server_alone() {
    let columns = json!([{
        "id": "c-id", "name": "id", "type": { "name": "int", "params": [], "array_dims": 0 },
        "identity": { "seed": 100, "increment": 5 },
    }]);
    for (dialect, counts) in [("sqlserver", true), ("mysql", false)] {
        let diagram: Diagram =
            serde_json::from_value(diagram_with_columns(dialect, &columns)).expect("a diagram");
        assert_eq!(diagram.dialect == Dialect::Sqlserver, counts);
        let context = RenderContext::new(&diagram, Default::default());
        let table = table_render(&context, &diagram.schema.tables[0], Detail::Full, false);
        assert_eq!(table.columns[0].auto_increment, counts, "{dialect}");
        let column = serde_json::to_value(&table.columns[0]).expect("a column as JSON");
        let shown = counts.then(|| json!({ "seed": 100.0, "increment": 5.0 }));
        assert_eq!(column.get("identity"), shown.as_ref(), "{dialect}");
    }
}

// AC: CO-07.3
#[test]
fn a_files_column_with_only_auto_increment_shows_the_first_identity_on_the_canvas() {
    let columns = json!([
        { "id": "c-id", "name": "id", "type": { "name": "int", "params": [], "array_dims": 0 },
          "auto_increment": true },
        { "id": "c-total", "name": "total",
          "type": { "name": "int", "params": [], "array_dims": 0 } },
    ]);
    let diagram: Diagram =
        serde_json::from_value(diagram_with_columns("sqlserver", &columns)).expect("a diagram");
    let context = RenderContext::new(&diagram, Default::default());
    let table = table_render(&context, &diagram.schema.tables[0], Detail::Full, false);
    let identity = table.columns[0].identity.as_ref().expect("an identity");
    assert_eq!((identity.seed, identity.increment), (1.0, 1.0));
    assert_eq!(table.columns[1].identity, None);
}

// AC: CO-07.5
#[cfg(all(feature = "import", feature = "file-exports"))]
#[test]
fn the_seed_and_increment_of_a_script_come_back_in_its_export() {
    let script = fixture_text("round-trip.sql");
    let mut session = Session::open(script.as_bytes());
    let document = session.document();
    assert_eq!(document.dialect, Dialect::Sqlserver);
    let identities: Vec<(bool, f64, f64)> = document
        .schema
        .tables
        .iter()
        .flat_map(|table| &table.columns)
        .filter_map(|column| {
            let identity = column.identity.as_ref()?;
            Some((column.auto_increment, identity.seed, identity.increment))
        })
        .collect();
    assert_eq!(
        identities,
        [(true, 100.0, 5.0), (true, -1.0, -2.0), (true, 1.0, 1.0)]
    );
    let exported = session.bytes_of(
        "export",
        json!({ "format": "sql", "scope": "all", "options": {} }),
    );
    assert_eq!(String::from_utf8(exported).expect("UTF-8"), script);
}

// AC: CO-07.5
#[cfg(all(feature = "import", feature = "file-exports"))]
#[test]
fn a_files_column_with_only_an_identity_is_exported_with_it() {
    let columns = json!([{
        "id": "c-id", "name": "id", "type": { "name": "int", "params": [], "array_dims": 0 },
        "identity": { "seed": 100, "increment": 5 },
    }]);
    let mut session = Session::with_columns("sqlserver", &columns);
    let options = json!({ "format": "sql", "scope": "all", "options": {} });
    let exported = session.bytes_of("export", options);
    let sql = String::from_utf8(exported).expect("UTF-8");
    assert!(sql.contains("  [id] int IDENTITY(100,5) NOT NULL"), "{sql}");
}
