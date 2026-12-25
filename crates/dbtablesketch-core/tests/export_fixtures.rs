//! The shared export fixtures (`packages/core-protocol/fixtures/export/`): for each `<case>.json`
//! the Rust core opens `<case>.dbts.json` from the valid file format fixtures (for
//! `online-shop-<dialect>` the online shop fixture in that dialect, for `markdown-hard-text` and
//! `sqlserver-hard-cases` the file in `diagrams/`), sends each entry's
//! `export` request and must answer with exactly its `filename`, `mime` and text, byte for byte.
//! Each `sql-import/<fixture>.json` does the same with the diagram a SQL import fixture opens as.
//! The TypeScript core's test (`ts-core/export/export-fixtures.test.ts`) writes and checks the
//! same files (CR-03.7, CR-03.8).

use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

/// A fixed clock and seeded random bytes (xorshift), so the ids opening SQL makes differ from each
/// other and are the same on every run; export reads neither.
struct FixedEnvironment {
    random_state: u64,
}

impl FixedEnvironment {
    fn new() -> Self {
        Self {
            random_state: 0x9e37_79b9_7f4a_7c15,
        }
    }
}

impl CoreEnvironment for FixedEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        for byte in bytes {
            self.random_state ^= self.random_state << 13;
            self.random_state ^= self.random_state >> 7;
            self.random_state ^= self.random_state << 17;
            *byte = self.random_state.to_le_bytes()[0];
        }
    }
}

fn repository_path(relative_path: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(relative_path)
}

fn read_bytes(path: &Path) -> Vec<u8> {
    fs::read(path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

/// The case names, sorted: every `<case>.json` in the export fixtures.
fn case_names() -> Vec<String> {
    let folder = repository_path("packages/core-protocol/fixtures/export");
    let mut names: Vec<String> = fs::read_dir(&folder)
        .expect("the export fixtures can be listed")
        .filter_map(|entry| {
            let file_name = entry.expect("a fixture entry").file_name();
            file_name
                .to_string_lossy()
                .strip_suffix(".json")
                .map(str::to_string)
        })
        .collect();
    names.sort();
    names
}

/// The entries of one case file (a path in the export fixtures, without `.json`): each an
/// `export` request with the answer it must give.
fn export_entries(case_name: &str) -> Vec<Value> {
    let path = repository_path(&format!(
        "packages/core-protocol/fixtures/export/{case_name}.json"
    ));
    serde_json::from_slice(&read_bytes(&path)).expect("an export fixture is a JSON list")
}

/// A core with the file at `file_path` (from the repository root) open, once `open` has answered.
fn core_with_file(file_path: &str) -> Core {
    core_with_bytes(read_bytes(&repository_path(file_path)), file_path)
}

/// A core with these bytes open; `what` names them when they do not open.
fn core_with_bytes(bytes: Vec<u8>, what: &str) -> Core {
    let mut core = Core::new("0.0.0");
    let request = json!({
        "v": 1, "id": 1, "type": "open",
        "payload": { "bytes": Bytes(bytes).into_json() },
    });
    let mut environment = FixedEnvironment::new();
    let mut messages = core.handle_message(&request, &mut environment);
    // Opening SQL is a job that answers once its slices have run.
    while core.has_pending_work() {
        messages.extend(core.run_pending_work(&mut environment));
    }
    let response = messages
        .iter()
        .find(|message| message.get("ok").is_some())
        .expect("a response to open");
    assert_eq!(response["ok"], json!(true), "{what} opens: {response}");
    core
}

/// Every entry of one case file gives the TypeScript core's answer, for the formats in
/// `formats`; returns how many entries were checked.
fn check_case(core: &mut Core, case_name: &str, formats: &[&str]) -> usize {
    let mut checked = 0;
    for (index, entry) in export_entries(case_name).iter().enumerate() {
        let format = entry["format"].as_str().expect("an entry has a format");
        if !formats.contains(&format) {
            continue;
        }
        let request = json!({
            "v": 1, "id": index + 2, "type": "export",
            "payload": {
                "format": format, "scope": entry["scope"], "options": entry["options"],
            },
        });
        let messages = core.handle_message(&request, &mut FixedEnvironment::new());
        let response = messages.last().expect("a response to export");
        let place = format!("{case_name} entry {index} ({format}, {})", entry["scope"]);
        assert_eq!(response["ok"], json!(true), "{place}: {response}");
        let result = &response["result"];
        assert_eq!(result["filename"], entry["filename"], "{place}: filename");
        assert_eq!(result["mime"], entry["mime"], "{place}: mime");
        let bytes = Bytes::from_json(&result["bytes"]).expect("the export's bytes");
        let text = String::from_utf8(bytes.0).expect("an export is UTF-8");
        let expected_text = entry["text"].as_str().expect("an entry has a text");
        assert!(
            text == expected_text,
            "{place}: the text differs from the TypeScript core's\n--- rust\n{text}\n--- typescript\n{expected_text}"
        );
        checked += 1;
    }
    checked
}

/// The file a case's diagram is in, from the repository root.
fn diagram_path(case_name: &str) -> String {
    if ["markdown-hard-text", "sqlserver-hard-cases"].contains(&case_name) {
        return format!("packages/core-protocol/fixtures/export/diagrams/{case_name}.dbts.json");
    }
    match case_name.strip_prefix("online-shop-") {
        Some(dialect) => {
            format!("packages/core-protocol/fixtures/online-shop/{dialect}.dbts.json")
        }
        None => format!("packages/file-format/fixtures/valid/{case_name}.dbts.json"),
    }
}

/// Every entry of every case (the formats in `formats`) gives the TypeScript core's answer.
fn check_exports(formats: &[&str]) -> usize {
    case_names()
        .iter()
        .map(|case_name| {
            let mut core = core_with_file(&diagram_path(case_name));
            check_case(&mut core, case_name, formats)
        })
        .sum()
}

// AC: EX-10.1
// AC: EX-10.2
// AC: EX-10.3
// AC: EX-10.4
// AC: EX-10.5
#[cfg(feature = "file-exports")]
#[test]
fn markdown_for_ai_gives_the_typescript_bytes_on_every_shared_case() {
    let checked = check_exports(&["markdown_ai"]);
    assert_eq!(checked, 18, "every Markdown for AI export");
}

/// The paths of the SQL import fixtures the core exports as SQL, such as
/// `real-dumps/pagila/postgresql.sql`.
#[cfg(all(feature = "import", feature = "file-exports"))]
fn sql_import_fixture_paths() -> Vec<String> {
    let path =
        repository_path("packages/core-protocol/fixtures/sql-statements/statement-lines.json");
    let fixtures: serde_json::Map<String, Value> =
        serde_json::from_slice(&read_bytes(&path)).expect("the statement lines are a JSON object");
    fixtures.keys().cloned().collect()
}

// AC: CR-03.8
#[test]
fn json_export_gives_the_typescript_bytes_on_every_shared_case() {
    let checked = check_exports(&["json"]);
    assert!(checked >= 5, "only {checked} JSON exports were checked");
}

// AC: CR-03.8
#[test]
fn dbml_export_gives_the_typescript_bytes_on_every_shared_case() {
    let checked = check_exports(&["dbml"]);
    assert!(checked >= 5, "only {checked} DBML exports were checked");
}

// AC: CR-03.7
// AC: DB-15.7 (the case `sqlserver-hard-cases`)
// AC: EX-02.2 (the cases `online-shop-mysql`, `online-shop-mariadb` and `online-shop-sqlite`)
#[cfg(feature = "file-exports")]
#[test]
fn sql_export_gives_the_typescript_bytes_on_every_file_format_fixture() {
    let checked = check_exports(&["sql"]);
    assert!(checked >= 17, "only {checked} SQL exports were checked");
}

/// The online shop's SQL with the default options, as the Rust core writes it.
#[cfg(feature = "file-exports")]
fn online_shop_sql(dialect: &str) -> String {
    let mut core = core_with_file(&diagram_path(&format!("online-shop-{dialect}")));
    let request = json!({
        "v": 1, "id": 2, "type": "export",
        "payload": { "format": "sql", "scope": "all", "options": {} },
    });
    let messages = core.handle_message(&request, &mut FixedEnvironment::new());
    let response = messages.last().expect("a response to export");
    let bytes = Bytes::from_json(&response["result"]["bytes"]).expect("the export's bytes");
    String::from_utf8(bytes.0).expect("an export is UTF-8")
}

// AC: EX-02.2
#[cfg(feature = "file-exports")]
#[test]
fn sqlite_gets_a_line_in_place_of_a_table_without_columns_and_postgresql_the_table() {
    let sqlite = online_shop_sql("sqlite");
    assert!(sqlite.contains(
        "\n\n-- The table archived_orders has no columns, which SQLite refuses, so it is not created\n"
    ));
    assert!(!sqlite.contains("CREATE TABLE \"archived_orders\""));
    let postgresql = online_shop_sql("postgresql");
    assert!(postgresql.contains("CREATE TABLE archived_orders ("));
    assert!(!postgresql.contains("-- The table"));
}

// AC: CR-03.7
#[cfg(all(feature = "import", feature = "file-exports"))]
#[test]
fn sql_export_gives_the_typescript_bytes_on_every_import_fixture_diagram() {
    let fixture_paths = sql_import_fixture_paths();
    assert_eq!(fixture_paths.len(), 28, "every SQL import fixture");
    let mut checked = 0;
    for fixture_path in fixture_paths {
        let mut core = core_with_file(&format!(
            "apps/web/src/lib/core/ts-core/import/sql/fixtures/{fixture_path}"
        ));
        let case_name = format!("sql-import/{}", fixture_path.replace('/', "-"));
        checked += check_case(&mut core, &case_name, &["sql"]);
    }
    assert_eq!(checked, 56, "two SQL exports per import fixture");
}

/// The SQL of the script once it is open, with every option on and without the line of its name.
#[cfg(all(feature = "import", feature = "file-exports"))]
fn exported_again(script: &str) -> String {
    let mut core = core_with_bytes(script.as_bytes().to_vec(), "an exported script");
    let request = json!({
        "v": 1, "id": 2, "type": "export",
        "payload": {
            "format": "sql", "scope": "all",
            "options": {
                "include_records": true, "include_drop_statements": true,
                "include_comments": true, "wrap_in_transaction": true,
            },
        },
    });
    let messages = core.handle_message(&request, &mut FixedEnvironment::new());
    let response = messages.last().expect("a response to export");
    let bytes = Bytes::from_json(&response["result"]["bytes"]).expect("the export's bytes");
    let text = String::from_utf8(bytes.0).expect("an export is UTF-8");
    let (_, script) = text.split_once('\n').expect("a line with the name");
    script.to_owned()
}

// AC: DB-15.7
#[cfg(all(feature = "import", feature = "file-exports"))]
#[test]
fn an_exported_sql_server_script_imports_back_the_same() {
    for case_name in [
        "sqlserver-hard-cases",
        "online-shop-sqlserver",
        "sql-import/sqlserver-scripts-adventureworks.sql",
        "sql-import/sqlserver-scripts-generate-scripts.sql",
    ] {
        let entries = export_entries(case_name);
        let exported = entries
            .iter()
            .find(|entry| entry["options"]["wrap_in_transaction"] == json!(true))
            .and_then(|entry| entry["text"].as_str())
            .expect("an export with every option");
        // What a script cannot say (an enum, a row, a color) is gone from the first import on.
        let first = exported_again(exported);
        assert!(first.starts_with("-- SQL for sqlserver"), "{case_name}");
        assert_eq!(exported_again(&first), first, "{case_name}");
    }
}
