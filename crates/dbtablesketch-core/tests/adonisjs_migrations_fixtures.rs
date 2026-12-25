//! The AdonisJS migrations (EX-05) on their golden files. `WRITE_EXPORT_FILES_FIXTURES=1` writes the
//! files anew.
#![cfg(feature = "file-exports")]

use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::export::adonisjs::columns::{KnexColumnContext, NativeEnum, knex_column};
use dbtablesketch_core::export::adonisjs::knex_dialects::knex_dialect_for;
use dbtablesketch_core::export::{
    AdonisJsExporter, ExportContent, ExportInput, ExportOutput, ExportedFile, Exporter,
    scoped_document,
};
use dbtablesketch_core::model::{Diagram, Dialect};
use dbtablesketch_core::protocol::{CoreFailure, ErrorCode};
use dbtablesketch_core::type_catalog::catalog_types;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};

mod laravel_column_cases;

use laravel_column_cases::{columns_of, dialect_of, fixture_list, named_enum_of, table_of};

/// 2026-12-23 23:59:58 UTC, as for the Laravel migrations.
const EXPORTED_AT: u64 = 1_798_070_398_000;

const DIALECTS: [(Dialect, &str); 5] = [
    (Dialect::Mysql, "mysql"),
    (Dialect::Mariadb, "mariadb"),
    (Dialect::Postgresql, "postgresql"),
    (Dialect::Sqlite, "sqlite"),
    (Dialect::Sqlserver, "sqlserver"),
];

fn fixture_path(relative_path: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures")
        .join(relative_path)
}

fn read_fixture<Fixture: DeserializeOwned>(relative_path: &str) -> Fixture {
    let path = fixture_path(relative_path);
    let bytes =
        fs::read(&path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    serde_json::from_slice(&bytes)
        .unwrap_or_else(|error| panic!("{} is as expected: {error}", path.display()))
}

fn golden_list(golden_file: &str, written: &[Value]) -> Vec<Value> {
    let relative_path = format!("export-files/{golden_file}");
    if std::env::var_os("WRITE_EXPORT_FILES_FIXTURES").is_some() {
        let text = serde_json::to_string_pretty(written).expect("a list is JSON");
        fs::write(fixture_path(&relative_path), format!("{text}\n")).expect("the file is written");
    }
    read_fixture(&relative_path)
}

fn export_of(
    document: &Diagram,
    scope: &Value,
    options: &Value,
) -> Result<ExportOutput, CoreFailure> {
    let scoped = scoped_document(document, Some(scope)).expect("the scope is in the diagram");
    AdonisJsExporter.write(&ExportInput {
        document: &scoped,
        whole_document: document,
        options: options.as_object().expect("options"),
        exported_at: EXPORTED_AT,
    })
}

fn migrations_of(document: &Diagram, scope: &Value, options: &Value) -> Vec<ExportedFile> {
    let output = export_of(document, scope, options).expect("the migrations are written");
    assert_eq!(
        output.filename,
        format!("{}-adonis-migrations.zip", document.name)
    );
    assert_eq!(output.mime, "application/zip");
    match output.content {
        ExportContent::Files(files) => files,
        ExportContent::Text(_) => panic!("the migrations are several files"),
    }
}

/// Compares file by file, for version 7, and for version 6, whose files name it at the top.
fn check_golden_files(document: &Diagram, scope: &Value, golden_file: &str) {
    let files = migrations_of(document, scope, &json!({}));
    let written: Vec<Value> = files
        .iter()
        .map(|file| json!({ "path": file.path, "text": file.text }))
        .collect();
    let golden = golden_list(golden_file, &written);
    assert_eq!(files.len(), golden.len(), "{golden_file}");
    let files_of_6 = migrations_of(document, scope, &json!({ "adonis_version": "v6" }));
    for ((file, file_of_6), expected) in files.iter().zip(&files_of_6).zip(&golden) {
        assert_eq!(json!(file.path), expected["path"], "{golden_file}");
        assert_eq!(file_of_6.path, file.path, "{golden_file}");
        let expected_text = expected["text"].as_str().expect("a text");
        assert_eq!(file.text, expected_text, "{golden_file}: {}", file.path);
        assert_eq!(
            file_of_6.text,
            expected_text.replacen(
                "// AdonisJS 7 migration for ",
                "// AdonisJS 6 migration for ",
                1
            ),
            "{golden_file}: {}",
            file.path
        );
        assert_ne!(file_of_6.text, file.text);
    }
}

// AC: EX-05.1
// AC: EX-05.4
#[test]
fn the_online_shop_gives_the_golden_files_in_each_dialect() {
    for (_, dialect) in DIALECTS {
        let document: Diagram = read_fixture(&format!("online-shop/{dialect}.dbts.json"));
        let golden_file = format!("adonisjs-online-shop-{dialect}.json");
        check_golden_files(&document, &json!("all"), &golden_file);
    }
}

// AC: EX-05.4
#[test]
fn the_hard_cases_give_the_golden_files_in_each_dialect() {
    for (_, dialect) in DIALECTS {
        let document: Diagram = read_fixture(&format!(
            "export-files/diagrams/laravel-hard-cases-{dialect}.dbts.json"
        ));
        let golden_file = format!("adonisjs-hard-cases-{dialect}.json");
        check_golden_files(&document, &json!("all"), &golden_file);
    }
}

// AC: EX-05.1
#[test]
fn each_table_has_a_class_and_follows_the_tables_it_references() {
    let document: Diagram = read_fixture("online-shop/mysql.dbts.json");
    let files = migrations_of(&document, &json!("all"), &json!({}));
    assert_eq!(files.len(), document.schema.tables.len());
    assert_eq!(
        files[0].path,
        "database/migrations/1798070398000_create_users_table.ts"
    );
    assert_eq!(
        files[1].path,
        "database/migrations/1798070399000_create_orders_table.ts"
    );
    let mut made_tables: Vec<&str> = Vec::new();
    for file in &files {
        let (_, after) = file
            .text
            .split_once("  protected tableName = '")
            .expect("a table's name");
        let (table_name, _) = after.split_once('\'').expect("the end of the name");
        made_tables.push(table_name);
        // The shop has a table without columns, which MySQL does not take.
        if table_name == "archived_orders" {
            assert!(file.text.contains("so nothing is created\n"));
            assert!(!file.text.contains("this.schema"));
            continue;
        }
        for part in [
            "import { BaseSchema } from '@adonisjs/lucid/schema'\n",
            "export default class extends BaseSchema {\n",
            "  async up() {\n    this.schema.createTable(this.tableName, (table) => {\n",
            "  async down() {\n    this.schema.dropTable(this.tableName)\n  }\n}\n",
        ] {
            assert!(file.text.contains(part), "{}: {part}", file.path);
        }
        for reference in file.text.split(".inTable('").skip(1) {
            let (referenced, _) = reference.split_once('\'').expect("a table");
            assert!(
                made_tables.contains(&referenced),
                "{}: {referenced}",
                file.path
            );
        }
    }
}

// AC: EX-05.1
#[test]
fn the_foreign_keys_of_a_cycle_go_into_a_last_file() {
    let document: Diagram =
        read_fixture("export-files/diagrams/laravel-hard-cases-postgresql.dbts.json");
    let files = migrations_of(&document, &json!("all"), &json!({}));
    let last = files.last().expect("files");
    assert!(last.path.ends_with("_add_foreign_keys.ts"), "{}", last.path);
    assert!(last.text.contains(".alterTable("));
    assert!(last.text.contains("table.dropForeign("));
}

// AC: EX-05.1
#[test]
fn the_version_is_7_or_6() {
    let document: Diagram = read_fixture("online-shop/sqlite.dbts.json");
    let first_text = |options: Value| {
        let files = migrations_of(&document, &json!("all"), &options);
        files[0].text.clone()
    };
    let default_text = first_text(json!({}));
    assert!(default_text.contains("\n// AdonisJS 7 migration for SQLite, exported from"));
    assert_eq!(first_text(json!({ "adonis_version": "v7" })), default_text);
    assert_eq!(first_text(json!({ "adonis_version": null })), default_text);
    for version in [json!("v5"), json!(6)] {
        let options = json!({ "adonis_version": version });
        let failure = export_of(&document, &json!("all"), &options).expect_err("no such version");
        assert_eq!(failure.code, ErrorCode::InvalidRequest);
    }
}

// AC: EX-05.6
#[test]
fn two_tables_name_the_foreign_keys_that_leave_the_export() {
    let document: Diagram = read_fixture("online-shop/mysql.dbts.json");
    let scope = json!({ "ids": ["orders", "order_items"] });
    check_golden_files(&document, &scope, "adonisjs-two-tables-mysql.json");
    let files = migrations_of(&document, &scope, &json!({}));
    assert_eq!(files.len(), 2);
    for (file, outside_table) in files.iter().zip(["users", "products"]) {
        let (top, class) = file.text.split_once("import ").expect("an import");
        assert!(
            top.contains(&format!("since {outside_table} is not in this export")),
            "{top}"
        );
        assert!(!class.contains(&format!("inTable('{outside_table}')")));
    }
}

// AC: EX-05.3
#[test]
fn each_column_is_the_golden_call_and_every_catalog_type_has_one() {
    let cases = fixture_list("laravel-columns.json", "statements");
    let written: Vec<Value> = cases
        .iter()
        .map(|case| {
            let table = table_of(columns_of(case));
            let laravel = dialect_of(case);
            let (knex, _) = knex_dialect_for(laravel.dialect).expect("a Knex dialect");
            let named_enum = named_enum_of(case);
            let enum_type_name = case.get("enum_type_name").and_then(Value::as_str);
            let is_array = case["columns"][0]["type"]["array_dims"].as_u64() > Some(0);
            let native_enum = enum_type_name
                .filter(|_| laravel.dialect == Dialect::Postgresql && !is_array)
                .map(|name| match name.split_once('.') {
                    Some((schema_name, name)) => NativeEnum {
                        schema_name: Some(schema_name),
                        name: name.trim_matches('"'),
                    },
                    None => NativeEnum {
                        schema_name: None,
                        name,
                    },
                });
            let context = KnexColumnContext {
                knex,
                laravel,
                named_enum: named_enum.as_ref(),
                enum_type_name,
                native_enum,
            };
            let column = knex_column(&table, &table.columns[0], &context);
            json!({
                "name": case["name"],
                "call": column.call,
                "is_increments": column.is_increments,
            })
        })
        .collect();
    let golden = golden_list("adonisjs-columns.json", &written);
    for (column, expected) in written.iter().zip(&golden) {
        assert_eq!(column, expected);
    }
    assert_eq!(written.len(), golden.len());
    for (dialect, dialect_name) in DIALECTS {
        for catalog_type in catalog_types(dialect) {
            let name = json!(format!("{dialect_name} {}", catalog_type.name));
            let has_case = golden.iter().any(|case| case["name"] == name);
            assert!(has_case, "{name} has no case");
        }
    }
}
