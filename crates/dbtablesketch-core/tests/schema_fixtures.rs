//! Tables in several schemas: the shared fixtures (`packages/core-protocol/fixtures/schemas/`) are
//! read, exported and taken through `MySQL` as in the TypeScript core
//! (`ts-core/export/schemas.test.ts`), whose SQL CI runs on the databases; and the names schemas
//! may have and the schema a pasted table lands in (`ts-core/operations/schema-operations.test.ts`).

#![cfg(all(feature = "import", feature = "file-exports"))]

use std::fs;
use std::path::Path;

use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

/// A fixed clock and random bytes that count up, so every id differs.
struct CountingEnvironment {
    next_byte: u32,
}

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        self.next_byte += 1;
        for (byte, counted) in bytes
            .iter_mut()
            .zip(self.next_byte.to_le_bytes().into_iter().cycle())
        {
            *byte = counted;
        }
    }
}

fn fixture_bytes(file_name: &str) -> Vec<u8> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/schemas")
        .join(file_name);
    fs::read(&path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

fn list(value: &Value) -> &Vec<Value> {
    value.as_array().expect("a list")
}

struct Session {
    core: Core,
    environment: CountingEnvironment,
}

impl Session {
    fn new() -> Self {
        Self {
            core: Core::new("0.0.0"),
            environment: CountingEnvironment { next_byte: 0 },
        }
    }

    fn open_script(dialect: &str) -> Self {
        let mut session = Self::new();
        let script = Bytes(fixture_bytes(&format!("{dialect}.sql"))).into_json();
        session.call("open", &json!({ "bytes": script, "name": "shop.sql" }));
        session
    }

    /// A new diagram with a table `users` and these schemas, each with the id `s-<name>`.
    fn with_schemas(dialect: &str, schema_names: &[&str]) -> Self {
        let mut session = Self::new();
        session.call("new", &json!({ "name": "Shop", "dialect": dialect }));
        let table = json!({
            "id": "t-users", "name": "users", "columns": [{ "id": "c-users-id", "name": "id" }],
        });
        session.apply(json!({ "op": "table.add", "table": table }));
        for name in schema_names {
            let schema = json!({ "id": format!("s-{name}"), "name": name });
            session.apply(json!({ "op": "schema.add", "schema": schema }));
        }
        session
    }

    fn respond(&mut self, request_type: &str, payload: &Value) -> Value {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        let mut messages = self.core.handle_message(&request, &mut self.environment);
        // Opening SQL is a job that answers once its slices have run.
        while self.core.has_pending_work() {
            messages.extend(self.core.run_pending_work(&mut self.environment));
        }
        let response = messages.iter().find(|message| message.get("ok").is_some());
        response.expect("a response").clone()
    }

    fn call(&mut self, request_type: &str, payload: &Value) -> Value {
        let response = self.respond(request_type, payload);
        assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
        response["result"].clone()
    }

    fn respond_to_operation(&mut self, operation: Value) -> Value {
        let payload = json!({ "label": "Edit", "merge_key": null, "ops": [operation] });
        self.respond("apply", &payload)
    }

    fn apply(&mut self, operation: Value) {
        let response = self.respond_to_operation(operation);
        assert_eq!(response["ok"], json!(true), "{response}");
    }

    fn text(&mut self, request_type: &str, payload: &Value) -> String {
        let result = self.call(request_type, payload);
        let bytes = Bytes::from_json(&result["bytes"]).expect("the result's bytes");
        String::from_utf8(bytes.0).expect("the bytes are UTF-8")
    }

    fn diagram(&mut self) -> Value {
        let saved = self.text("serialize", &json!({ "format": "dbtablesketch" }));
        serde_json::from_str(&saved).expect("the file is JSON")
    }

    fn exported_sql(&mut self) -> String {
        let options = json!({ "format": "sql", "scope": "all", "options": {} });
        self.text("export", &options)
    }

    fn change_dialect(&mut self, dialect: &str) {
        self.apply(json!({ "op": "dialect.change", "dialect": dialect }));
    }

    /// The issues that tell of schemas, errors first.
    fn schema_issues(&mut self) -> Vec<Value> {
        let issues = self.call("validate", &json!({}));
        let all_issues = list(&issues["errors"])
            .iter()
            .chain(list(&issues["warnings"]));
        all_issues
            .filter(|issue| {
                issue["code"] == json!("duplicate_table_name")
                    || issue["code"] == json!("schema_not_exported")
            })
            .map(|issue| json!({ "code": issue["code"], "message": issue["message"] }))
            .collect()
    }
}

fn schema_name_of(diagram: &Value, schema_id: &Value) -> Value {
    list(&diagram["schema"]["schemas"])
        .iter()
        .find(|namespace| namespace["id"] == *schema_id)
        .map_or(Value::Null, |namespace| namespace["name"].clone())
}

/// The names of the schemas, the tables and the foreign keys; null is the default schema.
fn names_of(diagram: &Value) -> [Value; 3] {
    let schema = &diagram["schema"];
    let place_of = |table_id: &Value| {
        let mut tables = list(&schema["tables"]).iter();
        let table = tables
            .find(|table| table["id"] == *table_id)
            .expect("a table");
        let schema_name = schema_name_of(diagram, &table["schema_id"]);
        json!({ "schema": schema_name, "table": table["name"] })
    };
    let schemas = list(&schema["schemas"]).iter();
    let tables = list(&schema["tables"]).iter();
    let relationships = list(&schema["relationships"]).iter();
    [
        schemas.map(|namespace| namespace["name"].clone()).collect(),
        tables.map(|table| place_of(&table["id"])).collect(),
        relationships
            .map(|relationship| {
                let end = |side: &str| place_of(&relationship[side]["table_id"]);
                json!({ "from": end("from"), "to": end("to") })
            })
            .collect(),
    ]
}

// AC: DB-09.4
// AC: DB-09.5
// AC: DB-09.6
// AC: DB-09.7
#[test]
fn the_schemas_of_a_script_are_read_written_and_kept_through_mysql() {
    for dialect in ["postgresql", "sqlserver"] {
        let expected: Value =
            serde_json::from_slice(&fixture_bytes(&format!("{dialect}.json"))).expect("JSON");
        let mut session = Session::open_script(dialect);
        let imported = session.diagram();
        assert_eq!(imported["dialect"], json!(dialect));
        let names = names_of(&imported);
        let expected_names = ["schemas", "tables", "foreign_keys"].map(|part| &expected[part]);
        assert_eq!(names.each_ref(), expected_names, "{dialect}");
        assert_eq!(json!(session.exported_sql()), expected["exported_sql"]);
        assert_eq!(session.schema_issues(), Vec::<Value>::new(), "{dialect}");

        session.change_dialect("mysql");
        assert_eq!(names_of(&session.diagram()), names, "{dialect}");
        assert_eq!(json!(session.schema_issues()), expected["issues_on_mysql"]);
        assert_eq!(
            json!(session.exported_sql()),
            expected["exported_sql_on_mysql"]
        );

        session.change_dialect(dialect);
        assert_eq!(names_of(&session.diagram()), names, "{dialect}");
        assert_eq!(session.schema_issues(), Vec::<Value>::new(), "{dialect}");
    }
}

// AC: DB-09.2
#[test]
fn a_schema_name_that_is_taken_or_the_default_one_is_refused() {
    let taken = "The diagram already has a schema named core";
    let is_default = |name: &str, dialect: &str| {
        format!("{name} is the default schema of {dialect}, so no other schema can have its name")
    };
    for (dialect, name, message) in [
        ("postgresql", "core", taken.to_string()),
        ("postgresql", " core ", taken.to_string()),
        ("postgresql", "public", is_default("public", "PostgreSQL")),
        ("sqlserver", "CORE", taken.to_string()),
        ("sqlserver", "DBO", is_default("DBO", "SQL Server")),
    ] {
        let mut session = Session::with_schemas(dialect, &["core", "sales"]);
        let before = session.diagram();
        for operation in [
            json!({ "op": "schema.add", "schema": { "id": "s-new", "name": name } }),
            json!({ "op": "schema.update", "id": "s-sales", "set": { "name": name } }),
        ] {
            let response = session.respond_to_operation(operation);
            assert_eq!(response["ok"], json!(false), "{dialect} {name}: {response}");
            assert_eq!(response["error"]["code"], json!("conflict"));
            assert_eq!(response["error"]["message"], json!(message));
        }
        assert_eq!(session.diagram()["schema"], before["schema"]);
    }
}

// AC: DB-09.2
#[test]
fn a_schema_takes_a_free_name_and_its_own_in_another_case() {
    for (dialect, name) in [
        ("postgresql", "Core"),
        ("postgresql", "dbo"),
        ("postgresql", "Public"),
        ("sqlserver", "public"),
    ] {
        let mut session = Session::with_schemas(dialect, &["core", name]);
        let [schemas, ..] = names_of(&session.diagram());
        assert_eq!(schemas, json!(["core", name]), "{dialect}");
    }
    let mut session = Session::with_schemas("sqlserver", &["core"]);
    session.apply(json!({ "op": "schema.update", "id": "s-core", "set": { "name": "Core" } }));
    session.apply(json!({ "op": "schema.update", "id": "s-core", "set": { "comment": "Main" } }));
    assert_eq!(
        session.diagram()["schema"]["schemas"],
        json!([{ "id": "s-core", "name": "Core", "comment": "Main" }])
    );
}

// AC: DB-09.5
#[test]
fn a_pasted_table_joins_its_schema_a_new_one_or_the_default_one() {
    for (dialect, copied_schema, schemas_after, schema_of_table) in [
        ("postgresql", "Core", json!(["core", "Core"]), json!("Core")),
        ("sqlserver", "Core", json!(["core"]), json!("core")),
        ("sqlserver", "dbo", json!(["core"]), Value::Null),
    ] {
        let mut from = Session::with_schemas("postgresql", &[copied_schema]);
        let set = json!({ "schema_id": format!("s-{copied_schema}") });
        from.apply(json!({ "op": "table.update", "id": "t-users", "set": set }));
        let copied = from.call("clipboard.copy", &json!({ "ids": ["t-users"] }));

        let mut into = Session::with_schemas(dialect, &["core"]);
        into.apply(json!({
            "op": "objects.paste", "json": copied["json"], "position": { "x": 0, "y": 0 },
        }));
        let diagram = into.diagram();
        let [schemas, ..] = names_of(&diagram);
        assert_eq!(schemas, schemas_after, "{dialect} {copied_schema}");
        let pasted = list(&diagram["schema"]["tables"]).last().expect("a table");
        assert_eq!(
            schema_name_of(&diagram, &pasted["schema_id"]),
            schema_of_table,
            "{dialect} {copied_schema}"
        );
    }
}
