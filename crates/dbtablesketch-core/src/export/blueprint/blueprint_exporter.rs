//! The `laravel_blueprint` export (EX-04; `blueprint-exporter.ts`): one `draft.yaml` with a model
//! per table, in the order of the foreign keys, since Blueprint makes its migrations in the order
//! of the draft.

use std::collections::HashMap;

use serde_json::{Map, json};

use super::blueprint_columns::{DraftEntry, draft_columns};
use super::model_names::draft_models;
use super::yaml_text::{YamlValue, yaml_line};
use crate::export::laravel::column_types::{LaravelDialect, laravel_dialect_for};
use crate::export::laravel::columns::LaravelColumnContext;
use crate::export::refused_by_database::{
    document_without_refused, is_refused_table, refused_texts,
};
use crate::export::sql::{SqlWriter, on_one_line};
use crate::export::table_order::tables_by_dependency;
use crate::export::{ExportContent, ExportInput, ExportOutput, Exporter};
use crate::model::Diagram;
use crate::protocol::{CoreFailure, ErrorCode};

/// Something of a table that the draft says otherwise than the diagram, or not at all.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DraftOmission {
    /// The table's name in the diagram.
    pub table: String,
    /// What is different.
    pub what: String,
}

/// A `draft.yaml` with what it does not say.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Draft {
    /// The file's text.
    pub text: String,
    /// What the draft says otherwise than the diagram, in the order of its models.
    pub omissions: Vec<DraftOmission>,
}

/// The draft of a diagram, in a dialect Laravel migrations are written for.
pub fn blueprint_draft(diagram: &Diagram, laravel: &'static LaravelDialect) -> Draft {
    let document = document_without_refused(diagram, laravel.sql);
    let writer = SqlWriter::new(&document, laravel.sql);
    let tables = &document.schema.tables;
    let models = draft_models(tables, |table| writer.schema_name(table.schema_id.as_ref()));
    // The copy has the diagram's tables in the diagram's order.
    let places: HashMap<&str, usize> = tables
        .iter()
        .enumerate()
        .map(|(place, table)| (table.id.as_str(), place))
        .collect();
    let mut omissions = Vec::new();
    let mut blocks = Vec::new();
    for table in tables_by_dependency(&document).tables {
        let place = places[table.id.as_str()];
        let model = &models[place];
        let table_name = on_one_line(&table.name);
        let mut omit = |what: String| {
            omissions.push(DraftOmission {
                table: table_name.clone(),
                what,
            });
        };
        refused_texts(&diagram.schema.tables[place], diagram, laravel.sql)
            .into_iter()
            .for_each(&mut omit);
        if is_refused_table(table, laravel.sql) {
            continue;
        }
        if model.refused_name.is_some() {
            omit(format!(
                "the table is named {}, since Laravel cannot name it so",
                model.table_name
            ));
        }
        let enum_type_names: Vec<Option<String>> = table
            .columns
            .iter()
            .map(|column| writer.column_enum_type_name(table, column))
            .collect();
        let columns = draft_columns(table, model.names_table, laravel, |position| {
            LaravelColumnContext {
                laravel,
                named_enum: writer.named_enum(&table.columns[position]),
                enum_type_name: enum_type_names[position].as_deref(),
                checks: &[],
                key_modifiers: "",
            }
        });
        columns.omissions.into_iter().for_each(&mut omit);
        let mut block = yaml_line(1, &model.name, YamlValue::Below) + "\n";
        if model.names_table {
            block += &(yaml_line(2, "meta", YamlValue::Below) + "\n");
            block += &(yaml_line(3, "table", YamlValue::Text(&model.table_name)) + "\n");
        }
        for DraftEntry { key, definition } in &columns.entries {
            let value = definition
                .as_deref()
                .map_or(YamlValue::False, YamlValue::Text);
            block += &(yaml_line(2, key, value) + "\n");
        }
        blocks.push(block);
    }
    Draft {
        text: if blocks.is_empty() {
            "models: {}\n".to_owned()
        } else {
            format!("models:\n{}", blocks.join("\n"))
        },
        omissions,
    }
}

/// Writes the scope as a draft for Laravel Blueprint.
#[derive(Debug, Clone, Copy)]
pub struct BlueprintExporter;

impl Exporter for BlueprintExporter {
    fn format(&self) -> &'static str {
        "laravel_blueprint"
    }

    fn write(&self, input: &ExportInput<'_>) -> Result<ExportOutput, CoreFailure> {
        let dialect = input.document.dialect;
        let laravel = laravel_dialect_for(dialect).ok_or_else(|| {
            let dialect_name = json!(dialect);
            CoreFailure::with_details(
                ErrorCode::Unsupported,
                format!(
                    "Laravel Blueprint drafts are written for MySQL, MariaDB, PostgreSQL and SQLite for now, not {}",
                    dialect_name.as_str().unwrap_or_default()
                ),
                Map::from_iter([("dialect".to_owned(), dialect_name)]),
            )
        })?;
        Ok(ExportOutput {
            filename: "draft.yaml".to_owned(),
            mime: "application/yaml".to_owned(),
            content: ExportContent::Text(blueprint_draft(input.document, laravel).text),
        })
    }
}
