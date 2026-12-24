//! The `laravel_blueprint` export (EX-04; `blueprint-exporter.ts`): one `draft.yaml` with a model
//! per table, in the order of the foreign keys, since Blueprint makes its migrations in the order
//! of the draft.

use std::collections::HashSet;

use serde_json::{Map, json};

use super::blueprint_columns::{DraftEntry, draft_column_names, draft_columns, shown};
use super::blueprint_comments::{
    add_check_omissions, draft_comments, namespace_omissions, omission,
};
use super::blueprint_indexes::add_indexes;
use super::blueprint_relationships::add_relationships;
use super::draft_table::{DraftIndex, DraftTable};
use super::model_names::{DraftModel, draft_models};
use super::yaml_text::{YamlValue, yaml_line};
use crate::export::laravel::column_types::{LaravelDialect, laravel_dialect_for};
use crate::export::laravel::columns::LaravelColumnContext;
use crate::export::refused_by_database::{
    document_without_refused, is_refused_table, refused_table_text, refused_texts,
};
use crate::export::sql::{SqlWriter, on_one_line};
use crate::export::table_order::tables_by_dependency;
use crate::export::{ExportContent, ExportInput, ExportOutput, Exporter};
use crate::model::{Diagram, Dialect, Relationship, Table};
use crate::protocol::{CoreFailure, ErrorCode};

/// Whether the migrations cannot make the table. SQL has a way to write one without columns for
/// SQLite, which Laravel's migrations have not.
fn is_left_out(table: &Table, laravel: &LaravelDialect) -> bool {
    table.columns.is_empty() && !laravel.takes_tables_without_columns
}

/// The model of a table with its columns; `whole_table` is the table with what the database
/// refuses.
fn draft_of<'document>(
    table: &'document Table,
    model: DraftModel,
    whole_table: &Table,
    diagram: &Diagram,
    laravel: &'static LaravelDialect,
    writer: &SqlWriter<'_>,
) -> DraftTable<'document> {
    let mut omissions: Vec<String> = refused_texts(whole_table, diagram, laravel.sql)
        .iter()
        .map(|text| on_one_line(text))
        .collect();
    if model.refused_name.is_some() {
        omissions.push(format!(
            "the table is named {}, since Laravel cannot name it so",
            model.table_name
        ));
    }
    if is_left_out(table, laravel) {
        if !is_refused_table(table, laravel.sql) {
            omissions.push(refused_table_text(table, diagram.dialect));
        }
    } else if !table.comment.is_empty() {
        omissions.push(format!(
            "The comment is left out, since a draft has none of a table: {}",
            shown(&table.comment)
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
    omissions.extend(columns.omissions);
    DraftTable {
        table,
        column_names: draft_column_names(table, model.names_table),
        model,
        entries: columns.entries,
        belongs_to: Vec::new(),
        has_one: Vec::new(),
        has_many: Vec::new(),
        indexes: Vec::new(),
        omissions,
    }
}

/// The lines of a model: its columns, then its relationships and indexes.
fn model_text(draft: &DraftTable<'_>) -> String {
    let mut text = String::new();
    let mut add = |level: usize, key: &str, value: YamlValue<'_>| {
        text += &yaml_line(level, key, value);
        text.push('\n');
    };
    add(1, &draft.model.name, YamlValue::Below);
    if draft.model.names_table {
        add(2, "meta", YamlValue::Below);
        add(3, "table", YamlValue::Text(&draft.model.table_name));
    }
    for DraftEntry { key, definition } in &draft.entries {
        let value = definition
            .as_deref()
            .map_or(YamlValue::False, YamlValue::Text);
        add(2, key, value);
    }
    let kinds = [
        ("belongsTo", &draft.belongs_to),
        ("hasOne", &draft.has_one),
        ("hasMany", &draft.has_many),
    ];
    if kinds.iter().any(|(_, names)| !names.is_empty()) {
        add(2, "relationships", YamlValue::Below);
    }
    for (word, names) in kinds {
        if !names.is_empty() {
            add(3, word, YamlValue::Text(&names.join(", ")));
        }
    }
    if !draft.indexes.is_empty() {
        add(2, "indexes", YamlValue::Below);
    }
    for DraftIndex { word, column_names } in &draft.indexes {
        let line = yaml_line(0, word, YamlValue::Text(&column_names.join(", ")));
        text += &format!("      - {line}\n");
    }
    text
}

/// The draft of a diagram, in a dialect Laravel migrations are written for.
fn blueprint_draft(
    diagram: &Diagram,
    whole_diagram: &Diagram,
    laravel: &'static LaravelDialect,
) -> String {
    let document = document_without_refused(diagram, laravel.sql);
    let writer = SqlWriter::new(&document, laravel.sql);
    let tables = &document.schema.tables;
    // The copy has the diagram's tables in the diagram's order.
    let mut drafts: Vec<DraftTable<'_>> =
        draft_models(tables, |table| writer.schema_name(table.schema_id.as_ref()))
            .into_iter()
            .zip(tables.iter().zip(&diagram.schema.tables))
            .map(|(model, (table, whole_table))| {
                draft_of(table, model, whole_table, diagram, laravel, &writer)
            })
            .collect();
    let order = tables_by_dependency(&document);
    // Where foreign keys stand in the table, they may name one that comes later.
    let late_foreign_keys: &[&Relationship] = if laravel.sql.foreign_keys_in_table() {
        &[]
    } else {
        &order.late_foreign_keys
    };
    add_relationships(
        &mut drafts,
        &document,
        whole_diagram,
        laravel,
        late_foreign_keys,
    );
    let mut index_names = HashSet::new();
    let mut omissions = namespace_omissions(&document, laravel);
    for draft in &mut drafts {
        add_indexes(draft, laravel, &writer, &mut index_names);
        add_check_omissions(draft.table, &mut draft.omissions);
        for what in &draft.omissions {
            omissions.push(omission(&draft.table.name, what));
        }
    }
    let blocks: Vec<String> = order
        .tables
        .iter()
        .filter(|table| !is_left_out(table, laravel))
        .filter_map(|table| drafts.iter().find(|draft| draft.table.id == table.id))
        .map(model_text)
        .collect();
    let comments = draft_comments(&document, &omissions);
    if blocks.is_empty() {
        format!("{comments}\nmodels: {{}}\n")
    } else {
        format!("{comments}\nmodels:\n{}", blocks.join("\n"))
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
        // A draft for SQL Server comes with EX-04.4.
        let laravel = laravel_dialect_for(dialect).filter(|_| dialect != Dialect::Sqlserver);
        let laravel = laravel.ok_or_else(|| {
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
            content: ExportContent::Text(blueprint_draft(
                input.document,
                input.whole_document,
                laravel,
            )),
        })
    }
}
