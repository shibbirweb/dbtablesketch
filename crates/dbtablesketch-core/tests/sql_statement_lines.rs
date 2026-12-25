//! The shared statement lines (`packages/core-protocol/fixtures/sql-statements/`): the SQL
//! splitter must cut each of the 28 SQL fixtures into the same statements, on the same lines, as
//! the TypeScript importer's `splitStatements`, whose test
//! (`ts-core/import/sql/statement-lines-fixture.test.ts`) checks the same file.

#![cfg(feature = "import")]

use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::import::sql::{SqlFlavor, split_statements};
use dbtablesketch_core::import::text_of;
use serde_json::{Map, Value};

fn repository_folder(relative_path: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(relative_path)
}

fn statement_lines() -> Map<String, Value> {
    let path =
        repository_folder("packages/core-protocol/fixtures/sql-statements/statement-lines.json");
    let text = fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    serde_json::from_str(&text).expect("the statement lines are a JSON object")
}

#[test]
fn the_splitter_cuts_every_sql_fixture_on_the_typescript_statement_lines() {
    let fixtures = statement_lines();
    assert_eq!(fixtures.len(), 28, "the 28 SQL fixtures");
    let fixture_folder = repository_folder("apps/web/src/lib/core/ts-core/import/sql/fixtures");
    for (fixture_path, expected) in &fixtures {
        let flavor = match expected["dialect"].as_str() {
            Some("mysql" | "mariadb") => SqlFlavor::MySql,
            Some("postgresql") => SqlFlavor::PostgreSql,
            Some("sqlite") => SqlFlavor::Sqlite,
            Some("sqlserver") => SqlFlavor::SqlServer,
            other => panic!("{fixture_path} has the dialect {other:?}"),
        };
        let expected_lines: Vec<u64> = expected["lines"]
            .as_array()
            .expect("lines")
            .iter()
            .map(|line| line.as_u64().expect("a line number"))
            .collect();
        let bytes = fs::read(fixture_folder.join(fixture_path))
            .unwrap_or_else(|error| panic!("{fixture_path} can be read: {error}"));
        let statements = split_statements(&text_of(&bytes), flavor);
        let lines: Vec<u64> = statements
            .iter()
            .map(|statement| statement.first_line)
            .collect();
        if let Some(first_difference) = lines
            .iter()
            .zip(&expected_lines)
            .position(|(line, expected_line)| line != expected_line)
        {
            panic!(
                "{fixture_path}: statement {} starts on line {} here and on line {} in TypeScript",
                first_difference + 1,
                lines[first_difference],
                expected_lines[first_difference]
            );
        }
        assert_eq!(
            lines.len(),
            expected_lines.len(),
            "{fixture_path}: the statement count"
        );
    }
}
