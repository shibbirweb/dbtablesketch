//! Import requests and jobs driven through `Core` as the harness drives it: a parse answers only
//! after `run_pending_work`, a `cancel` or a new diagram stops it, and applying pastes the import
//! as one undo step beside the diagram.

use serde_json::{Value, json};

use crate::Core;
use crate::core::tests::FixedEnvironment;

/// A core with a PostgreSQL diagram holding `users` (`id`, `email`) and `posts` (`id`,
/// `user_id`, an index) with a relationship between them.
struct ImportSession {
    core: Core,
    environment: FixedEnvironment,
    next_request_id: u64,
}

impl ImportSession {
    fn new(dialect: &str) -> Self {
        let mut session = Self {
            core: Core::new("9.9.9"),
            environment: FixedEnvironment::new(),
            next_request_id: 1,
        };
        session.call("new", json!({ "name": "Blog", "dialect": dialect }));
        session.call(
            "apply",
            json!({ "label": "Edit", "merge_key": null, "ops": [
                { "op": "table.add", "table": { "id": "t-users", "name": "users", "columns": [
                    { "id": "c-users-id", "name": "id", "primary_key": true },
                    { "id": "c-users-email", "name": "email" },
                ] }, "position": { "x": 0, "y": 40 } },
                { "op": "table.add", "table": {
                    "id": "t-posts",
                    "name": "posts",
                    "columns": [
                        { "id": "c-posts-id", "name": "id" },
                        { "id": "c-posts-user", "name": "user_id" },
                    ],
                    "indexes": [{
                        "id": "i-posts-user", "name": null, "kind": "index", "method": null,
                        "parts": [{ "column_id": "c-posts-user", "order": "asc" }],
                        "comment": "",
                    }],
                }, "position": { "x": 300, "y": 100 } },
                { "op": "relationship.add", "relationship": {
                    "id": "r-posts-user", "kind": "many_to_one",
                    "from": { "table_id": "t-posts", "column_ids": ["c-posts-user"] },
                    "to": { "table_id": "t-users", "column_ids": ["c-users-id"] },
                } },
            ] }),
        );
        session
    }

    /// Sends a request and returns the messages it caused right away.
    fn send(&mut self, request_type: &str, payload: Value) -> Vec<Value> {
        let request = json!({
            "v": 1, "id": self.next_request_id, "type": request_type, "payload": payload,
        });
        self.next_request_id += 1;
        self.core.handle_message(&request, &mut self.environment)
    }

    /// Sends a request and returns its response, running any job it starts to the end.
    fn call(&mut self, request_type: &str, payload: Value) -> Value {
        let mut messages = self.send(request_type, payload);
        messages.extend(self.run_jobs());
        messages
            .into_iter()
            .find(|message| message.get("ok").is_some())
            .expect("a response")
    }

    /// Runs the running jobs to the end and returns what they sent.
    fn run_jobs(&mut self) -> Vec<Value> {
        let mut messages = Vec::new();
        while self.core.has_pending_work() {
            messages.extend(self.core.run_pending_work(&mut self.environment));
        }
        messages
    }

    /// The diagram as our JSON file, as `serialize` writes it.
    fn file_bytes(&mut self) -> Value {
        let saved = self.call(
            "serialize",
            json!({ "format": "dbtablesketch", "mark_saved": false }),
        );
        saved["result"]["bytes"].clone()
    }

    fn document(&mut self) -> Value {
        let open = self
            .core
            .state_for_tests()
            .open
            .as_ref()
            .expect("a document");
        serde_json::to_value(&open.diagram).expect("a diagram serializes")
    }

    fn table_names(&mut self) -> Vec<String> {
        let document = self.document();
        let mut names: Vec<String> = document["schema"]["tables"]
            .as_array()
            .expect("tables")
            .iter()
            .map(|table| table["name"].as_str().unwrap_or_default().to_string())
            .collect();
        names.sort();
        names
    }
}

fn text_bytes(text: &str) -> Value {
    json!({ "$bytes": text.as_bytes() })
}

fn error_code(response: &Value) -> &Value {
    assert_eq!(
        response["ok"],
        json!(false),
        "expected a failure: {response}"
    );
    &response["error"]["code"]
}

fn events_named<'messages>(messages: &'messages [Value], event: &str) -> Vec<&'messages Value> {
    messages
        .iter()
        .filter(|message| message["event"] == json!(event))
        .collect()
}

#[test]
fn a_parse_answers_after_its_job_with_counts_and_clashing_names_and_changes_nothing() {
    let mut session = ImportSession::new("postgresql");
    let bytes = session.file_bytes();
    let before = session.document();
    let started = session.send("import.parse", json!({ "bytes": bytes }));
    assert_eq!(
        started.len(),
        1,
        "only the first progress event: {started:?}"
    );
    let job_id = started[0]["payload"]["job_id"].clone();
    assert_eq!(
        started[0]["payload"],
        json!({ "job_id": job_id, "label": "Import", "done": 0, "total": 1 })
    );
    let finished = session.run_jobs();
    assert_eq!(
        finished[0]["payload"],
        json!({ "job_id": job_id, "label": "Import", "done": 1, "total": 1 })
    );
    let parsed = &finished[1]["result"];
    assert_eq!(parsed["format"], json!("dbtablesketch"));
    assert_eq!(parsed["dialect"], json!("postgresql"));
    assert_eq!(
        parsed["stats"],
        json!({ "tables": 2, "columns": 4, "relationships": 1, "indexes": 1, "groups": 0, "notes": 0 })
    );
    assert_eq!(parsed["conflicts"], json!(["users", "posts"]));
    assert_eq!(parsed["warnings"], json!([]));
    assert_eq!(parsed["skipped"], json!([]));
    assert_eq!(session.document(), before);
    let cancel_after = session.call("cancel", json!({ "job_id": job_id }));
    assert_eq!(error_code(&cancel_after), &json!("not_found"));
}

#[test]
fn keep_both_pastes_renamed_copies_beside_the_diagram_as_one_undo_step() {
    let mut session = ImportSession::new("postgresql");
    let bytes = session.file_bytes();
    let parsed = session.call("import.parse", json!({ "bytes": bytes }));
    let import_id = parsed["result"]["import_id"].clone();
    let applied = session.call(
        "import.apply",
        json!({ "import_id": import_id, "on_conflict": "keep_both" }),
    );
    assert_eq!(applied["ok"], json!(true), "{applied}");
    assert!(
        !applied["result"]["created_ids"]
            .as_array()
            .expect("ids")
            .is_empty()
    );
    assert_eq!(
        session.table_names(),
        ["posts", "posts_copy", "users", "users_copy"]
    );
    let document = session.document();
    let copy_id = document["schema"]["tables"]
        .as_array()
        .expect("tables")
        .iter()
        .find(|table| table["name"] == json!("users_copy"))
        .expect("users_copy")["id"]
        .as_str()
        .expect("an id")
        .to_string();
    let copy_layout = &document["layout"]["tables"][&copy_id];
    let posts_width = document["layout"]["tables"]["t-posts"]["width"]
        .as_f64()
        .expect("a width");
    assert_eq!(copy_layout["x"], json!(300.0 + posts_width + 80.0));
    assert_eq!(copy_layout["y"], json!(40.0));
    let again = session.call(
        "import.apply",
        json!({ "import_id": import_id, "on_conflict": "keep_both" }),
    );
    assert_eq!(error_code(&again), &json!("not_found"));
    session.call("undo", json!({}));
    assert_eq!(session.table_names(), ["posts", "users"]);
}

#[test]
fn override_replaces_the_clashing_tables_in_the_same_step() {
    let mut session = ImportSession::new("postgresql");
    let bytes = session.file_bytes();
    let parsed = session.call("import.parse", json!({ "bytes": bytes }));
    session.call(
        "import.apply",
        json!({
            "import_id": parsed["result"]["import_id"],
            "on_conflict": "override",
            "position": { "x": 1000, "y": 500 },
        }),
    );
    assert_eq!(session.table_names(), ["posts", "users"]);
    let document = session.document();
    assert!(document["layout"]["tables"].get("t-users").is_none());
    session.call("undo", json!({}));
    assert!(
        session.document()["layout"]["tables"]
            .get("t-users")
            .is_some()
    );
}

#[test]
fn an_empty_diagram_takes_the_import_near_the_top_left() {
    let mut session = ImportSession::new("postgresql");
    let bytes = session.file_bytes();
    session.call("new", json!({ "name": "Empty", "dialect": "postgresql" }));
    let parsed = session.call("import.parse", json!({ "bytes": bytes }));
    assert_eq!(parsed["result"]["conflicts"], json!([]));
    session.call(
        "import.apply",
        json!({ "import_id": parsed["result"]["import_id"], "on_conflict": "keep_both" }),
    );
    let document = session.document();
    let layouts: Vec<&Value> = document["layout"]["tables"]
        .as_object()
        .expect("layouts")
        .values()
        .collect();
    let left = layouts
        .iter()
        .filter_map(|layout| layout["x"].as_f64())
        .fold(f64::INFINITY, f64::min);
    let top = layouts
        .iter()
        .filter_map(|layout| layout["y"].as_f64())
        .fold(f64::INFINITY, f64::min);
    assert_eq!((left, top), (80.0, 80.0));
}

#[test]
fn another_dialect_is_the_first_warning_and_discard_forgets_the_import() {
    // SQL keeps its types as written; our own files are converted (IM-11.4).
    let mut session = ImportSession::new("mysql");
    let parsed = session.call(
        "import.parse",
        json!({
            "bytes": { "$bytes": b"CREATE TABLE coupons (id uuid);" },
            "format": "sql",
            "dialect": "postgresql",
        }),
    );
    assert_eq!(
        parsed["result"]["warnings"],
        json!([{
            "line": null,
            "message": "The input is PostgreSQL and the diagram is MySQL; column types are kept as written",
        }])
    );
    let import_id = parsed["result"]["import_id"].clone();
    let discarded = session.call("import.discard", json!({ "import_id": import_id }));
    assert_eq!(discarded["result"], json!({}));
    let again = session.call("import.discard", json!({ "import_id": import_id }));
    assert_eq!(
        again["error"]["message"],
        json!(format!(
            "No parsed import {}",
            import_id.as_str().unwrap_or_default()
        ))
    );
}

#[test]
fn cancel_or_a_new_diagram_stops_a_running_parse_with_cancelled() {
    let mut session = ImportSession::new("postgresql");
    let bytes = session.file_bytes();
    let started = session.send("import.parse", json!({ "bytes": bytes.clone() }));
    let job_id = started[0]["payload"]["job_id"].clone();
    let cancelled = session.send("cancel", json!({ "job_id": job_id }));
    assert_eq!(cancelled.last().expect("a response")["result"], json!({}));
    let answer = session.run_jobs();
    assert_eq!(events_named(&answer, "progress").len(), 0);
    assert_eq!(error_code(&answer[0]), &json!("cancelled"));
    assert_eq!(answer[0]["error"]["message"], json!("Import was cancelled"));
    assert_eq!(answer[0]["error"]["details"], json!({ "job_id": job_id }));
    let unknown = session.call("cancel", json!({ "job_id": job_id }));
    assert_eq!(error_code(&unknown), &json!("not_found"));

    session.send("import.parse", json!({ "bytes": bytes }));
    session.send("close", json!({}));
    let answer = session.run_jobs();
    assert_eq!(
        answer[0]["error"]["message"],
        json!("Import stopped because another diagram was opened or the diagram was closed")
    );
}

#[test]
fn refused_inputs_fail_at_once_without_a_job() {
    let mut session = ImportSession::new("mysql");
    let too_large = session.send(
        "import.parse",
        json!({ "bytes": { "$bytes": vec![32; 10 * 1024 * 1024 + 1] } }),
    );
    assert_eq!(too_large.len(), 1, "no progress event: {too_large:?}");
    assert_eq!(error_code(&too_large[0]), &json!("too_large"));
    assert_eq!(
        too_large[0]["error"]["details"],
        json!({ "bytes": 10 * 1024 * 1024 + 1, "limit": 10 * 1024 * 1024 })
    );
    let unrecognized = session.send("import.parse", json!({ "bytes": text_bytes("hello") }));
    assert_eq!(unrecognized.len(), 1);
    assert_eq!(
        unrecognized[0]["error"]["message"],
        json!("The format of this input could not be recognized")
    );
    let other_format = session.send(
        "import.parse",
        json!({ "bytes": text_bytes("Table users {}"), "format": "dbml" }),
    );
    assert_eq!(
        other_format[0]["error"],
        json!({
            "code": "unsupported",
            "message": "This core cannot import dbml yet",
            "details": { "format": "dbml" },
        })
    );
    let not_a_file = session.call(
        "import.parse",
        json!({ "bytes": text_bytes("{\"format\": \"dbtablesketch\"}") }),
    );
    assert_eq!(error_code(&not_a_file), &json!("parse_error"));
    assert!(!session.core.has_pending_work());
}

#[test]
fn a_read_only_diagram_parses_imports_but_refuses_to_apply_them() {
    let mut session = ImportSession::new("postgresql");
    let bytes = session.file_bytes();
    if let Some(open) = session.core.state_for_tests().open.as_mut() {
        open.is_read_only = true;
    }
    let parsed = session.call("import.parse", json!({ "bytes": bytes }));
    assert_eq!(parsed["ok"], json!(true));
    let applied = session.call(
        "import.apply",
        json!({ "import_id": parsed["result"]["import_id"], "on_conflict": "keep_both" }),
    );
    assert_eq!(error_code(&applied), &json!("unsupported"));
    let unknown_choice = session.call(
        "import.apply",
        json!({ "import_id": parsed["result"]["import_id"], "on_conflict": "merge" }),
    );
    assert_eq!(error_code(&unknown_choice), &json!("unsupported"));
}

#[test]
fn apply_refuses_an_unknown_conflict_choice_and_keeps_the_import() {
    let mut session = ImportSession::new("postgresql");
    let bytes = session.file_bytes();
    let parsed = session.call("import.parse", json!({ "bytes": bytes }));
    let import_id = parsed["result"]["import_id"].clone();
    let unknown_choice = session.call(
        "import.apply",
        json!({ "import_id": import_id, "on_conflict": "merge" }),
    );
    assert_eq!(
        unknown_choice["error"]["message"],
        json!("on_conflict must be keep_both or override")
    );
    let applied = session.call(
        "import.apply",
        json!({ "import_id": import_id, "on_conflict": "keep_both" }),
    );
    assert_eq!(applied["ok"], json!(true));
}

#[test]
fn sql_parses_through_import_parse_in_its_detected_dialect_and_is_reported() {
    let mut session = ImportSession::new("mysql");
    let hello = session.call("hello", json!({ "client_version": "test" }));
    let capabilities = hello["result"]["capabilities"]
        .as_array()
        .expect("capabilities");
    assert!(capabilities.contains(&json!("import:dbtablesketch")));
    assert!(capabilities.contains(&json!("import:sql")));
    assert!(capabilities.contains(&json!("import:rails")));
    let parsed = session.call(
        "import.parse",
        json!({ "bytes": text_bytes("\\restrict key\nCREATE TABLE orders (id SERIAL PRIMARY KEY);\nCREATE TABLE (;\n") }),
    );
    assert_eq!(parsed["ok"], json!(true), "{parsed}");
    assert_eq!(parsed["result"]["format"], json!("sql"));
    assert_eq!(parsed["result"]["dialect"], json!("postgresql"));
    assert_eq!(parsed["result"]["stats"]["tables"], json!(1), "{parsed}");
    assert_eq!(parsed["result"]["stats"]["columns"], json!(1), "{parsed}");
    assert_eq!(
        parsed["result"]["warnings"][1]["line"],
        json!(3),
        "{parsed}"
    );
    assert_eq!(parsed["result"]["skipped"][0]["line"], json!(3), "{parsed}");
    let chosen = session.call(
        "import.parse",
        json!({ "bytes": text_bytes("CREATE TABLE a (id int);"), "dialect": "sqlserver" }),
    );
    assert_eq!(chosen["result"]["dialect"], json!("sqlserver"), "{chosen}");
}

/// A MySQL dump with a warning (a redefined table) and two skipped statements, whose `open`
/// answer the TypeScript core gives as `OPENED_SQL_WARNINGS`.
const REDEFINED_TABLE_SQL: &str = "CREATE TABLE orders (id int PRIMARY KEY);\nCREATE VIEW recent AS SELECT 1;\nCREATE TABLE orders (id int PRIMARY KEY, total int);\nINSERT INTO orders VALUES (1, 2);\n";

const OPENED_SQL_WARNINGS: [&str; 3] = [
    "Line 3: Table orders is defined again; the later definition is kept",
    "Line 2: skipped CREATE VIEW recent AS SELECT 1",
    "Line 4: skipped INSERT INTO orders VALUES (1, 2)",
];

fn response_in(messages: &[Value]) -> &Value {
    messages
        .iter()
        .find(|message| message.get("ok").is_some())
        .expect("a response")
}

#[test]
fn open_of_sql_is_a_job_that_makes_a_new_diagram_with_the_import_log_as_warnings() {
    let mut session = ImportSession::new("postgresql");
    let started = session.send("open", json!({ "bytes": text_bytes(REDEFINED_TABLE_SQL) }));
    assert!(
        started.iter().all(|message| message.get("ok").is_none()),
        "the job answers later: {started:?}"
    );
    assert_eq!(events_named(&started, "progress").len(), 1);
    let answer = session.run_jobs();
    let opened = response_in(&answer);
    assert_eq!(opened["ok"], json!(true), "{opened}");
    assert_eq!(opened["result"]["warnings"], json!(OPENED_SQL_WARNINGS));
    assert_eq!(opened["result"]["read_only"], json!(false));
    let summary = session.call("diagram.summary", json!({}));
    assert_eq!(
        summary["result"]["document_id"],
        opened["result"]["document_id"]
    );
    assert_eq!(summary["result"]["name"], json!("Imported diagram"));
    assert_eq!(summary["result"]["dialect"], json!("mysql"));
    assert_eq!(summary["result"]["tables"], json!(1));
    assert_eq!(summary["result"]["columns"], json!(2));
    let document = session.document();
    let table_id = document["schema"]["tables"][0]["id"]
        .as_str()
        .expect("a table id");
    let table_layout = &document["layout"]["tables"][table_id];
    assert_eq!(
        (&table_layout["x"], &table_layout["y"]),
        (&json!(80.0), &json!(80.0))
    );
    let state = session.core.state_for_tests();
    assert_eq!(state.revision, 0, "the pasted import is no undo step");
    assert!(!state.history.status().can_undo);
}

#[test]
fn open_of_sql_takes_the_requested_name_and_refuses_formats_it_cannot_open() {
    let mut session = ImportSession::new("postgresql");
    let named = session.call(
        "open",
        json!({ "bytes": text_bytes("CREATE TABLE orders (id SERIAL PRIMARY KEY);"), "format": "sql", "name": "Shop" }),
    );
    assert_eq!(named["result"]["warnings"], json!([]), "{named}");
    let summary = session.call("diagram.summary", json!({}));
    assert_eq!(summary["result"]["name"], json!("Shop"));
    assert_eq!(summary["result"]["dialect"], json!("postgresql"));

    let other_format = session.send(
        "open",
        json!({ "bytes": text_bytes("Table users {}"), "format": "dbml" }),
    );
    assert_eq!(
        other_format[0]["error"],
        json!({
            "code": "unsupported",
            "message": "This core cannot open dbml files yet",
            "details": { "format": "dbml" },
        })
    );
    let too_large = session.send(
        "open",
        json!({ "bytes": { "$bytes": vec![32; 10 * 1024 * 1024 + 1] }, "format": "sql" }),
    );
    assert_eq!(too_large.len(), 1, "no progress event: {too_large:?}");
    assert_eq!(error_code(&too_large[0]), &json!("too_large"));
    let unrecognized = session.send("open", json!({ "bytes": text_bytes("hello") }));
    assert_eq!(unrecognized.len(), 1, "read as our format, no job");
    assert_eq!(error_code(&unrecognized[0]), &json!("parse_error"));
    assert!(!session.core.has_pending_work());
    let summary = session.call("diagram.summary", json!({}));
    assert_eq!(
        summary["result"]["name"],
        json!("Shop"),
        "the diagram stays"
    );
}

#[test]
fn close_or_cancel_stops_a_running_open_of_sql_and_keeps_the_diagram_as_it_was() {
    let mut session = ImportSession::new("postgresql");
    let started = session.send("open", json!({ "bytes": text_bytes(REDEFINED_TABLE_SQL) }));
    let job_id = started[0]["payload"]["job_id"].clone();
    session.send("cancel", json!({ "job_id": job_id }));
    let answer = session.run_jobs();
    assert_eq!(answer[0]["error"]["message"], json!("Import was cancelled"));
    let summary = session.call("diagram.summary", json!({}));
    assert_eq!(summary["result"]["name"], json!("Blog"));

    session.send("open", json!({ "bytes": text_bytes(REDEFINED_TABLE_SQL) }));
    session.send("close", json!({}));
    let answer = session.run_jobs();
    assert_eq!(
        answer[0]["error"]["message"],
        json!("Import stopped because another diagram was opened or the diagram was closed")
    );
    assert!(session.core.state_for_tests().open.is_none());
}

/// Tables with every part a paste copies: an enum, checks, a default, an identity, an index, a
/// comment and a foreign key.
const EVERY_PART_SQL: &str = "CREATE TYPE mood AS ENUM ('happy', 'sad');
CREATE TABLE people (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(80) NOT NULL DEFAULT 'nobody' CHECK (name <> ''),
  feeling mood,
  CONSTRAINT people_name_unique UNIQUE (name)
);
COMMENT ON COLUMN people.name IS 'What they are called';
CREATE INDEX people_feeling_index ON people (feeling);
CREATE TABLE visits (
  id bigserial PRIMARY KEY,
  person_id integer NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  CHECK (id > 0)
);
";

#[test]
fn the_typed_paste_of_import_apply_makes_the_same_diagram_as_its_recorded_operation() {
    // `import.apply` pastes the parsed objects typed; a redo replays the recorded operation, which
    // reads them from its clipboard text. Both must give the same diagram, ids included.
    let mut session = ImportSession::new("postgresql");
    let own_file = session.file_bytes();
    let sql = crate::protocol::Bytes(EVERY_PART_SQL.as_bytes().to_vec()).into_json();
    for (bytes, format) in [(own_file, "dbtablesketch"), (sql, "sql")] {
        let parsed = session.call("import.parse", json!({ "bytes": bytes, "format": format }));
        assert_eq!(parsed["ok"], json!(true), "{parsed}");
        let applied = session.call(
            "import.apply",
            json!({ "import_id": parsed["result"]["import_id"], "on_conflict": "keep_both" }),
        );
        assert_eq!(applied["ok"], json!(true), "{applied}");
        let pasted = session.document();
        session.call("undo", json!({}));
        let redone = session.call("redo", json!({}));
        assert_eq!(redone["ok"], json!(true), "{redone}");
        let replayed = session.document();
        assert_eq!(replayed["schema"], pasted["schema"], "{format}");
        assert_eq!(replayed["layout"], pasted["layout"], "{format}");
    }
}
