//! The `export` request and its scope on a small shop diagram, checked against what the
//! TypeScript core answers (`export-requests.ts`, `export-scope.ts`, `clipboard.ts`).

#[cfg(feature = "file-exports")]
use std::time::{Duration, Instant};

#[cfg(feature = "file-exports")]
use serde_json::Map;
use serde_json::{Value, json};

use super::{CORE_EXPORTERS, EXPORT_FORMATS, export_file_name, exporter_for};
#[cfg(feature = "file-exports")]
use super::{ExportContent, ExportInput, FILE_EXPORTERS};
use crate::Core;
use crate::core::tests::FixedEnvironment;
#[cfg(feature = "file-exports")]
use crate::model::Diagram;
use crate::protocol::Bytes;

/// A diagram file from a newer `format_version`, which opens read-only.
const NEWER_DIAGRAM_FILE: &str =
    include_str!("../../../../packages/file-format/fixtures/newer/blog-version-8.dbts.json");

struct ExportSession {
    core: Core,
    environment: FixedEnvironment,
    next_request_id: u64,
}

impl ExportSession {
    fn without_document() -> Self {
        Self {
            core: Core::new("9.9.9"),
            environment: FixedEnvironment::new(),
            next_request_id: 1,
        }
    }

    /// The shop: a `sales` schema with an `order_status` enum, customers and orders in the Sales
    /// group with a note, products outside it, orders to customers and orders to products.
    fn with_shop() -> Self {
        let mut session = Self::without_document();
        session.send(
            "new",
            json!({ "name": "Shop: 2026/Q4", "dialect": "postgresql" }),
        );
        let applied = session.send(
            "apply",
            json!({ "label": "Build", "merge_key": null, "ops": [
                { "op": "schema.add", "schema": { "id": "s-sales", "name": "sales", "comment": "" } },
                { "op": "schema.add", "schema": { "id": "s-unused", "name": "unused", "comment": "" } },
                { "op": "enum.add", "enum": {
                    "id": "e-status", "schema_id": "s-sales", "name": "order_status",
                    "values": [{ "name": "open", "comment": "" }], "comment": "",
                } },
                { "op": "enum.add", "enum": {
                    "id": "e-unused", "schema_id": "s-unused", "name": "unused_status",
                    "values": [{ "name": "x", "comment": "" }], "comment": "",
                } },
                { "op": "table.add", "table": { "id": "t-customers", "name": "customers",
                    "schema_id": "s-sales",
                    "columns": [{ "id": "c-customers-id", "name": "id", "primary_key": true }] } },
                { "op": "table.add", "table": { "id": "t-orders", "name": "orders", "columns": [
                    { "id": "c-orders-id", "name": "id", "primary_key": true },
                    { "id": "c-orders-customer", "name": "customer_id" },
                    { "id": "c-orders-product", "name": "product_id" },
                    { "id": "c-orders-status", "name": "status",
                      "type": { "enum_id": "e-status", "array_dims": 0 } },
                ] } },
                { "op": "table.add", "table": { "id": "t-products", "name": "products",
                    "columns": [{ "id": "c-products-id", "name": "id", "primary_key": true }] } },
                { "op": "relationship.add", "relationship": {
                    "id": "r-orders-customers", "kind": "many_to_one",
                    "from": { "table_id": "t-orders", "column_ids": ["c-orders-customer"] },
                    "to": { "table_id": "t-customers", "column_ids": ["c-customers-id"] },
                } },
                { "op": "relationship.add", "relationship": {
                    "id": "r-orders-products", "kind": "many_to_one",
                    "from": { "table_id": "t-orders", "column_ids": ["c-orders-product"] },
                    "to": { "table_id": "t-products", "column_ids": ["c-products-id"] },
                } },
                { "op": "group.add", "group": { "id": "g-sales", "name": "Sales" },
                  "member_ids": ["t-customers", "t-orders"] },
                { "op": "note.add", "note": { "id": "n-sales", "content": "Sales tables" },
                  "position": { "x": 0, "y": 400 } },
                { "op": "note.add", "note": { "id": "n-loose", "content": "Elsewhere" },
                  "position": { "x": 900, "y": 400 } },
            ] }),
        );
        assert_eq!(applied["ok"], json!(true), "the shop is built: {applied}");
        let grouped = session.send(
            "apply",
            json!({ "label": "Build", "merge_key": null, "ops": [{ "op": "group.set_members", "id": "g-sales",
                "member_ids": ["t-customers", "t-orders", "n-sales"] }] }),
        );
        assert_eq!(
            grouped["ok"],
            json!(true),
            "the note joins the group: {grouped}"
        );
        session
    }

    fn send(&mut self, request_type: &str, payload: Value) -> Value {
        let request = json!({
            "v": 1, "id": self.next_request_id, "type": request_type, "payload": payload,
        });
        self.next_request_id += 1;
        let messages = self.core.handle_message(&request, &mut self.environment);
        messages.last().cloned().expect("a response")
    }

    fn export_error(&mut self, payload: Value) -> Value {
        let response = self.send("export", payload);
        assert_eq!(response["ok"], json!(false), "export fails: {response}");
        response["error"].clone()
    }

    /// The exported JSON document of a successful export.
    fn exported_document(&mut self, payload: Value) -> (Value, Value) {
        let response = self.send("export", payload);
        assert_eq!(response["ok"], json!(true), "export answers: {response}");
        let result = response["result"].clone();
        let bytes = Bytes::from_json(&result["bytes"]).expect("the export's bytes");
        let document = serde_json::from_slice(&bytes.0).expect("a JSON export is JSON");
        (result, document)
    }
}

fn ids_of(objects: &Value) -> Vec<&str> {
    objects
        .as_array()
        .expect("a list")
        .iter()
        .map(|object| object["id"].as_str().expect("an id"))
        .collect()
}

fn keys_of(map: &Value) -> Vec<&str> {
    map.as_object()
        .expect("a map")
        .keys()
        .map(String::as_str)
        .collect()
}

#[test]
fn export_needs_an_open_diagram() {
    let mut session = ExportSession::without_document();
    let error = session.export_error(json!({ "format": "json", "scope": "all" }));
    assert_eq!(error["code"], json!("no_document"));
}

#[test]
fn a_format_without_an_exporter_is_unsupported() {
    let mut session = ExportSession::with_shop();
    let error = session.export_error(json!({ "format": "png", "scope": "all" }));
    assert_eq!(
        error,
        json!({
            "code": "unsupported",
            "message": "This core cannot export png yet",
            "details": { "format": "png" },
        })
    );
    let error = session.export_error(json!({ "scope": "all" }));
    assert_eq!(
        error["message"],
        json!("This core cannot export undefined yet")
    );
    assert_eq!(error["details"], json!({}));
    let error = session.export_error(json!({ "format": 7, "scope": "all" }));
    assert_eq!(error["message"], json!("This core cannot export 7 yet"));
}

#[test]
fn options_must_be_an_object_and_null_means_none() {
    let mut session = ExportSession::with_shop();
    for options in [json!([]), json!("dialect"), json!(3)] {
        let error =
            session.export_error(json!({ "format": "json", "scope": "all", "options": options }));
        assert_eq!(
            error,
            json!({ "code": "invalid_request", "message": "export options must be an object" })
        );
    }
    session.exported_document(json!({ "format": "json", "scope": "all", "options": null }));
    session.exported_document(json!({ "format": "json", "scope": "all", "options": {} }));
}

#[test]
fn the_scope_is_all_or_a_list_of_ids() {
    let mut session = ExportSession::with_shop();
    for scope in [
        Value::Null,
        json!("everything"),
        json!({}),
        json!({ "ids": "t-orders" }),
        json!(["t-orders"]),
    ] {
        let error = session.export_error(json!({ "format": "json", "scope": scope }));
        assert_eq!(
            error,
            json!({
                "code": "invalid_request",
                "message": "export needs a scope: \"all\" or { ids }",
            }),
            "{scope}"
        );
    }
    let error = session.export_error(json!({ "format": "json" }));
    assert_eq!(error["code"], json!("invalid_request"));
}

#[test]
fn a_scope_without_ids_or_with_an_unknown_id_fails() {
    let mut session = ExportSession::with_shop();
    let error = session.export_error(json!({ "format": "json", "scope": { "ids": [] } }));
    assert_eq!(
        error,
        json!({ "code": "invalid_request", "message": "export needs at least one id" })
    );
    let error = session
        .export_error(json!({ "format": "json", "scope": { "ids": ["t-orders", "t-missing"] } }));
    assert_eq!(
        error,
        json!({
            "code": "not_found",
            "message": "Object t-missing does not exist",
            "details": { "id": "t-missing" },
        })
    );
    let error = session.export_error(json!({ "format": "json", "scope": { "ids": [12] } }));
    assert_eq!(error["message"], json!("Object 12 does not exist"));
    assert_eq!(error["details"], json!({ "id": 12 }));
}

#[test]
fn the_checks_run_in_the_typescript_order() {
    let mut session = ExportSession::with_shop();
    let error = session.export_error(json!({ "format": "png", "options": [], "scope": 1 }));
    assert_eq!(error["code"], json!("unsupported"));
    let error = session.export_error(json!({ "format": "json", "options": [], "scope": 1 }));
    assert_eq!(error["message"], json!("export options must be an object"));
}

#[test]
fn json_export_of_all_is_the_saved_file() {
    let mut session = ExportSession::with_shop();
    let serialized = session.send("serialize", json!({ "format": "dbtablesketch" }));
    let saved_bytes =
        Bytes::from_json(&serialized["result"]["bytes"]).expect("the serialized bytes");
    let response = session.send("export", json!({ "format": "json", "scope": "all" }));
    let result = &response["result"];
    assert_eq!(result["filename"], json!("Shop- 2026-Q4.dbts.json"));
    assert_eq!(result["mime"], json!("application/json"));
    assert_eq!(Bytes::from_json(&result["bytes"]), Some(saved_bytes));
}

#[test]
fn a_group_brings_its_members_and_a_relationship_to_an_outside_table_is_left_out() {
    let mut session = ExportSession::with_shop();
    let (_, document) =
        session.exported_document(json!({ "format": "json", "scope": { "ids": ["g-sales"] } }));
    let schema = &document["schema"];
    assert_eq!(ids_of(&schema["tables"]), ["t-customers", "t-orders"]);
    assert_eq!(ids_of(&schema["relationships"]), ["r-orders-customers"]);
    assert_eq!(ids_of(&schema["groups"]), ["g-sales"]);
    assert_eq!(ids_of(&schema["notes"]), ["n-sales"]);
    assert_eq!(ids_of(&schema["enums"]), ["e-status"]);
    assert_eq!(ids_of(&schema["schemas"]), ["s-sales"]);
    let layout = &document["layout"];
    assert_eq!(keys_of(&layout["tables"]), ["t-customers", "t-orders"]);
    assert_eq!(keys_of(&layout["groups"]), ["g-sales"]);
    assert_eq!(keys_of(&layout["notes"]), ["n-sales"]);
    assert_eq!(document["name"], json!("Shop: 2026/Q4"));
    assert_eq!(document["dialect"], json!("postgresql"));
}

#[test]
fn a_table_alone_keeps_no_relationship_group_or_unused_enum() {
    let mut session = ExportSession::with_shop();
    let (_, document) = session.exported_document(
        json!({ "format": "json", "scope": { "ids": ["t-products", "n-loose", "c-orders-id"] } }),
    );
    let schema = &document["schema"];
    assert_eq!(ids_of(&schema["tables"]), ["t-products"]);
    assert_eq!(ids_of(&schema["notes"]), ["n-loose"]);
    for list in ["relationships", "groups", "enums", "schemas"] {
        assert_eq!(schema[list], json!([]), "{list}");
    }
    assert_eq!(keys_of(&document["layout"]["tables"]), ["t-products"]);
}

#[test]
fn a_read_only_diagram_exports_but_json_refuses_its_newer_version() {
    let mut session = ExportSession::without_document();
    let opened = session.send(
        "open",
        json!({ "bytes": Bytes(NEWER_DIAGRAM_FILE.as_bytes().to_vec()).into_json() }),
    );
    assert_eq!(opened["result"]["read_only"], json!(true), "{opened}");
    let error = session.export_error(json!({ "format": "json", "scope": "all" }));
    assert_eq!(
        error,
        json!({
            "code": "unsupported",
            "message": "This diagram comes from a newer version of DBTableSketch, so it cannot be written as JSON here; export it as SQL or DBML instead",
        })
    );
    let exported = session.send("export", json!({ "format": "dbml", "scope": "all" }));
    assert_eq!(exported["ok"], json!(true), "{exported}");
    let error = session.export_error(json!({ "format": "png", "scope": "all" }));
    assert_eq!(error["message"], json!("This core cannot export png yet"));
}

#[test]
fn export_file_names_swap_the_extension() {
    assert_eq!(export_file_name("Shop: Q4", ".sql"), "Shop- Q4.sql");
    assert_eq!(export_file_name("  ", ".dbml"), "diagram.dbml");
}

#[test]
fn hello_lists_the_export_request_and_every_format() {
    let mut session = ExportSession::without_document();
    let hello = session.send("hello", json!({}));
    let capabilities = hello["result"]["capabilities"]
        .as_array()
        .expect("capabilities");
    assert!(capabilities.contains(&json!("export")));
    let export_formats: Vec<&Value> = capabilities
        .iter()
        .filter(|capability| {
            capability
                .as_str()
                .is_some_and(|text| text.starts_with("export:"))
        })
        .collect();
    assert_eq!(
        export_formats,
        [
            &json!("export:sql"),
            &json!("export:json"),
            &json!("export:dbml"),
            &json!("export:markdown_ai"),
            &json!("export:laravel"),
            &json!("export:laravel_blueprint"),
            &json!("export:adonis")
        ]
    );
    assert_eq!(capabilities.last(), Some(&json!("export:adonis")));
}

#[test]
fn every_build_writes_our_own_file_and_dbml_itself() {
    let formats: Vec<&str> = CORE_EXPORTERS
        .iter()
        .map(|exporter| exporter.format())
        .collect();
    assert_eq!(formats, ["json", "dbml"]);
}

#[test]
fn a_format_has_its_exporter_here_or_in_the_module_beside_the_core() {
    let formats_without_exporter: Vec<&str> = EXPORT_FORMATS
        .into_iter()
        .filter(|format| exporter_for(format).is_none())
        .collect();
    let left_to_the_module: &[&str] = if cfg!(feature = "file-exports") {
        &[]
    } else {
        &[
            "sql",
            "markdown_ai",
            "laravel",
            "laravel_blueprint",
            "adonis",
        ]
    };
    assert_eq!(formats_without_exporter, left_to_the_module);
}

#[cfg(feature = "file-exports")]
#[test]
fn every_exporter_writes_a_format_the_request_takes() {
    let exporters = || CORE_EXPORTERS.iter().chain(FILE_EXPORTERS);
    assert_eq!(exporters().count(), EXPORT_FORMATS.len());
    for exporter in exporters() {
        assert!(
            EXPORT_FORMATS.contains(&exporter.format()),
            "{}",
            exporter.format()
        );
    }
}

/// A diagram of `table_count` tables, each with two foreign keys and a group of its own.
#[cfg(feature = "file-exports")]
fn large_diagram(table_count: usize) -> Diagram {
    let mut diagram: Value = serde_json::from_str(include_str!(
        "../../../../packages/file-format/fixtures/valid/empty.dbts.json"
    ))
    .expect("the empty diagram is JSON");
    let column = |id: String, name: &str| {
        json!({
            "id": id, "name": name, "type": { "name": "bigint", "params": [], "array_dims": 0 },
            "nullable": false, "primary_key": name == "id", "unique": false,
            "auto_increment": false, "identity": null, "unsigned": false, "default": null,
            "checks": [], "comment": "",
        })
    };
    let relationship = |table: usize, column: &str, target: usize| {
        json!({
            "id": format!("r-{table}-{column}"), "name": null, "kind": "many_to_one",
            "from": { "table_id": format!("t-{table}"), "column_ids": [format!("c-{table}-{column}")] },
            "to": { "table_id": format!("t-{target}"), "column_ids": [format!("c-{target}-id")] },
            "from_optional": false, "to_optional": false, "on_delete": null, "on_update": null,
            "color": null, "comment": "",
        })
    };
    let schema = &mut diagram["schema"];
    schema["tables"] = (0..table_count)
        .map(|table| {
            json!({
                "id": format!("t-{table}"), "schema_id": null, "name": format!("table_{table}"),
                "alias": null, "comment": "", "color": null, "group_id": format!("g-{table}"),
                "columns": [
                    column(format!("c-{table}-id"), "id"),
                    column(format!("c-{table}-next"), "next_id"),
                    column(format!("c-{table}-far"), "far_id"),
                ],
                "indexes": [], "checks": [], "records": null,
            })
        })
        .collect();
    schema["relationships"] = (0..table_count)
        .flat_map(|table| {
            [
                relationship(table, "next", (table + 1) % table_count),
                relationship(table, "far", (table + table_count / 2) % table_count),
            ]
        })
        .collect();
    schema["groups"] = (0..table_count)
        .map(|group| {
            json!({
                "id": format!("g-{group}"), "name": format!("Group {group}"), "color": null,
                "comment": "",
            })
        })
        .collect();
    serde_json::from_value(diagram).expect("a diagram")
}

#[cfg(feature = "file-exports")]
#[test]
fn markdown_for_ai_of_2000_tables_does_not_grow_with_their_square() {
    let document = large_diagram(2_000);
    let exporter = exporter_for("markdown_ai").expect("the Markdown exporter");
    let started = Instant::now();
    let output = exporter
        .write(&ExportInput {
            document: &document,
            whole_document: &document,
            options: &Map::new(),
            exported_at: 0,
        })
        .expect("the export");
    let elapsed = started.elapsed();
    let ExportContent::Text(text) = output.content else {
        panic!("Markdown for AI is one text");
    };
    assert_eq!(text.matches("| FK -> table_").count(), 4_000);
    assert_eq!(text.matches("\n- Group ").count(), 2_000);
    println!("2,000 tables as Markdown for AI: {elapsed:?}");
    assert!(
        elapsed < Duration::from_secs(5),
        "2,000 tables took {elapsed:?}"
    );
}
