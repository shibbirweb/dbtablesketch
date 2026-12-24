//! The comments at the top of a Laravel Blueprint draft (EX-04.4; `blueprint-comments.ts`): what the
//! file is, and a line for everything the draft leaves out or says otherwise than the diagram.

use super::blueprint_columns::shown;
use crate::export::laravel::column_types::LaravelDialect;
use crate::model::{Diagram, Dialect, Table};

/// A line about something of the diagram: the name of its table, or of the schema or enum type it
/// is, and what the draft says otherwise or not at all.
pub(super) fn omission(subject: &str, what: &str) -> String {
    format!("{subject}: {what}")
}

/// The schema every database has, which needs no name.
pub(super) fn default_schema_name(laravel: &LaravelDialect) -> &'static str {
    if laravel.dialect == Dialect::Sqlserver {
        "dbo"
    } else {
        "public"
    }
}

/// The schemas and enum types, which a draft makes none of.
pub(super) fn namespace_omissions(document: &Diagram, laravel: &LaravelDialect) -> Vec<String> {
    let mut omissions = Vec::new();
    if laravel.sql.has_schemas() {
        for schema in &document.schema.schemas {
            if schema.name != default_schema_name(laravel) {
                omissions.push(omission(
                    &schema.name,
                    "The schema has to be there before the migrations run, since a draft makes none",
                ));
            }
        }
    }
    if laravel.sql.has_enum_types() {
        for named_enum in &document.schema.enums {
            omissions.push(omission(
                &named_enum.name,
                "The enum type is left out, since a draft makes none",
            ));
        }
    }
    omissions
}

/// Adds the checks of a table and its columns, which a draft has none of.
pub(super) fn add_check_omissions(table: &Table, omissions: &mut Vec<String>) {
    let column_checks = table.columns.iter().flat_map(|column| &column.checks);
    for check in column_checks.chain(&table.checks) {
        let name = check.name.as_deref().unwrap_or_default();
        let space = if name.is_empty() { "" } else { " " };
        omissions.push(shown(&format!(
            "The check {name}{space}({}) is left out, since a draft has no checks",
            check.expression
        )));
    }
}

/// The comments with a line break after each, every text on the one line of its `#`.
pub(super) fn draft_comments(document: &Diagram, omissions: &[String]) -> String {
    let mut text = String::new();
    let mut add = |line: &str| {
        text.push_str(format!("# {}", shown(line)).trim_end());
        text.push('\n');
    };
    add(&document.name);
    add(&format!(
        "Laravel Blueprint draft for {}, exported from DBTableSketch",
        document.dialect.display_name()
    ));
    if !omissions.is_empty() {
        add("");
        add("What the draft leaves out or says otherwise than the diagram:");
    }
    for line in omissions {
        add(line);
    }
    text
}
