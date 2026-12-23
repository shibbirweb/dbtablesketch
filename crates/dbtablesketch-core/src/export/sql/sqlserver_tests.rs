//! DB-15.7: SQL Server's SQL writer, the same cases as `ts-core/export/sqlserver-sql.test.ts`. The
//! hard cases whole are the shared export fixture `sqlserver-hard-cases`
//! (`tests/export_fixtures.rs`), which also exports, imports and exports again.

use serde_json::{Value, json};

use super::{SqlServerDialect, SqlWriteOptions, write_sql};
use crate::model::Diagram;

const EMPTY_DIAGRAM_FILE: &str =
    include_str!("../../../../../packages/file-format/fixtures/valid/empty.dbts.json");

fn column(name: &str, column_type: Value) -> Value {
    json!({
        "id": name, "name": name, "type": column_type, "nullable": false, "primary_key": false,
        "unique": false, "auto_increment": false, "identity": null, "unsigned": false,
        "default": null, "checks": [], "comment": "",
    })
}

/// The SQL of a diagram with one table `t`, with its sample rows.
fn written_table(columns: Vec<Value>, records: Value) -> String {
    let mut document: Value = serde_json::from_str(EMPTY_DIAGRAM_FILE).expect("the empty diagram");
    document["dialect"] = json!("sqlserver");
    document["schema"]["tables"] = json!([{
        "id": "t", "schema_id": null, "name": "t", "alias": null, "comment": "", "color": null,
        "group_id": null, "columns": columns, "indexes": [], "checks": [], "records": records,
    }]);
    let diagram: Diagram = serde_json::from_value(document).expect("a diagram");
    let options = SqlWriteOptions {
        include_records: true,
        include_drop_statements: false,
        include_comments: true,
        wrap_in_transaction: false,
    };
    write_sql(&diagram, &SqlServerDialect, options)
}

// AC: DB-15.7
#[test]
fn a_counting_column_is_an_identity_where_its_type_may_be_one() {
    for (name, params, identity, written) in [
        ("int", json!([]), Value::Null, "int IDENTITY(1,1) NOT NULL"),
        (
            "tinyint",
            json!([]),
            json!({ "seed": -5, "increment": -1 }),
            "tinyint IDENTITY(-5,-1) NOT NULL",
        ),
        (
            "decimal",
            json!([]),
            Value::Null,
            "decimal IDENTITY(1,1) NOT NULL",
        ),
        (
            "numeric",
            json!([18, 0]),
            Value::Null,
            "numeric(18, 0) IDENTITY(1,1) NOT NULL",
        ),
        (
            "decimal",
            json!([18, 2]),
            Value::Null,
            "decimal(18, 2) NOT NULL",
        ),
        (
            "uniqueidentifier",
            json!([]),
            Value::Null,
            "uniqueidentifier NOT NULL",
        ),
    ] {
        let mut id = column(
            "id",
            json!({ "name": name, "params": params, "array_dims": 0 }),
        );
        id["auto_increment"] = json!(true);
        id["primary_key"] = json!(true);
        id["identity"] = identity;
        let sql = written_table(vec![id], Value::Null);
        assert!(sql.contains(&format!("\n  [id] {written},\n")), "{sql}");
    }
}

// AC: DB-15.7
#[test]
fn a_type_name_is_in_brackets_only_when_sql_server_cannot_read_it() {
    for (name, written) in [
        ("double precision", "double precision"),
        ("national character varying", "national character varying"),
        ("sales.Phone", "sales.Phone"),
        ("my-type", "[my-type]"),
        ("left", "[left]"),
        ("two words", "[two words]"),
        ("json", "json"),
    ] {
        let columns = vec![column(
            "c",
            json!({ "name": name, "params": [], "array_dims": 0 }),
        )];
        let sql = written_table(columns, Value::Null);
        assert!(
            sql.contains(&format!("\n  [c] {written} NOT NULL\n")),
            "{sql}"
        );
    }
}

// AC: DB-15.7
#[test]
fn one_insert_has_at_most_a_thousand_rows() {
    let mut id = column(
        "id",
        json!({ "name": "int", "params": [], "array_dims": 0 }),
    );
    id["auto_increment"] = json!(true);
    let rows: Vec<Value> = (0..2001).map(|row| json!([row])).collect();
    let sql = written_table(vec![id], json!({ "columns": ["id"], "rows": rows }));
    let row_counts: Vec<usize> = sql
        .split("INSERT INTO [t] ([id]) VALUES\n")
        .skip(1)
        .map(|insert| {
            insert
                .lines()
                .filter(|line| line.starts_with("  ("))
                .count()
        })
        .collect();
    assert_eq!(row_counts, [1000, 1000, 1]);
    assert_eq!(sql.matches("SET IDENTITY_INSERT [t] ").count(), 2);
}
