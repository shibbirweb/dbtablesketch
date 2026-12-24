//! A DBML import under way: the text becomes the objects, their layout and the import log (IM-09).

use std::fmt;

use serde_json::{Map, Value};

use super::dbml_layout::dbml_layout;
use super::sql::flavor_of_dialect;
use super::{
    DbmlImporter, ImportInput, ImportParse, ImportStep, ImportWarning, ImportedForeignKey,
    Importer, ParsedImport, SkippedStatement,
};
use crate::dbml::{
    LogEntry, MappedText, OutsideRelationship, ParsedText, SyntaxError, first_syntax_error,
    map_to_schema, named_dialect, parse, reading_log,
};
use crate::jobs::WorkSlice;
use crate::model::Dialect;
use crate::protocol::{CoreFailure, ErrorCode};

/// DBML's default schema, which is the diagram's own in every dialect (D15 of the dbml-parser
/// plan).
const DEFAULT_SCHEMA_NAME: &str = "public";

/// The parse: one step a slice, so the job reports and can be cancelled between them.
struct DbmlParse {
    input: ImportInput,
    next_step: NextStep,
}

/// Written by hand: a derived one would put the formatting of the whole model into `dbml.wasm`.
impl fmt::Debug for DbmlParse {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("DbmlParse")
    }
}

/// The step to take next, with what the ones before it made.
enum NextStep {
    ReadText,
    MapToSchema(ParsedText),
    WriteLog(ParsedText, Box<MappedText>, Dialect),
}

/// How many steps `NextStep` has.
const STEP_COUNT: u64 = 3;

/// Starts the parse of the input; nothing is read until it is advanced.
pub(super) fn start_dbml_parse(input: ImportInput) -> Box<dyn ImportParse> {
    Box::new(DbmlParse {
        input,
        next_step: NextStep::ReadText,
    })
}

impl ImportParse for DbmlParse {
    fn advance(&mut self, _slice: &mut WorkSlice<'_>) -> Result<ImportStep, CoreFailure> {
        let text = &self.input.text;
        let (done, next_step) = match std::mem::replace(&mut self.next_step, NextStep::ReadText) {
            NextStep::ReadText => {
                let parsed = parse(text);
                if let Some(error) = first_syntax_error(text, &parsed) {
                    return Err(refusal(error));
                }
                (1, NextStep::MapToSchema(parsed))
            }
            NextStep::MapToSchema(parsed) => {
                let dialect = self.dialect_of(&parsed);
                let mapped = Box::new(map_to_schema(&parsed, dialect));
                (2, NextStep::WriteLog(parsed, mapped, dialect))
            }
            NextStep::WriteLog(parsed, mapped, dialect) => {
                let imported = parsed_import(text, &parsed, *mapped, dialect);
                return Ok(ImportStep::Finished(Box::new(imported)));
            }
        };
        self.next_step = next_step;
        Ok(ImportStep::Working {
            done,
            total: STEP_COUNT,
        })
    }
}

/// Refuses the text (IM-09.7).
fn refusal(error: SyntaxError) -> CoreFailure {
    let SyntaxError {
        line,
        column,
        message,
    } = error;
    CoreFailure::with_details(
        ErrorCode::ParseError,
        format!("Line {line}, column {column}: {message}"),
        Map::from_iter([
            ("line".to_owned(), Value::from(line)),
            ("column".to_owned(), Value::from(column)),
        ]),
    )
}

impl DbmlParse {
    /// The chosen dialect or the diagram's. A text that goes into no diagram is read in the one
    /// its `database_type` names (D4 of the dbml-import plan).
    fn dialect_of(&self, parsed: &ParsedText) -> Dialect {
        let given_dialect = self.input.dialect.or(self.input.diagram_dialect);
        given_dialect
            .or_else(|| named_dialect(parsed))
            .unwrap_or(Dialect::Mysql)
    }
}

/// The objects of the text with their layout and the log.
fn parsed_import(
    text: &str,
    parsed: &ParsedText,
    mapped: MappedText,
    dialect: Dialect,
) -> ParsedImport {
    let log = reading_log(text, parsed, &mapped, dialect);
    let warning_of = |entry: LogEntry| ImportWarning {
        line: Some(entry.line),
        message: entry.text,
    };
    let skipped_of = |block: LogEntry| SkippedStatement {
        line: Some(block.line),
        statement: block.text,
    };
    let outside_foreign_keys = mapped
        .outside_relationships
        .into_iter()
        .zip(log.outside_relationship_lines)
        .map(|(relationship, line)| foreign_key_of(relationship, line, dialect))
        .collect();
    ParsedImport {
        format: DbmlImporter.format().to_string(),
        dialect,
        layout: dbml_layout(&mapped.schema),
        schema: mapped.schema,
        warnings: log.warnings.into_iter().map(warning_of).collect(),
        skipped: log.left_out_blocks.into_iter().map(skipped_of).collect(),
        outside_foreign_keys,
        dbml_text: Some(text.to_owned()),
    }
}

/// The foreign key to look up in the diagram (IM-13).
fn foreign_key_of(
    relationship: OutsideRelationship,
    line: u64,
    dialect: Dialect,
) -> ImportedForeignKey {
    // The lookup knows `public` only in the dialects that have it.
    let is_known_schema = |schema_name: &String| {
        schema_name != DEFAULT_SCHEMA_NAME
            || flavor_of_dialect(dialect).is_default_schema(schema_name)
    };
    ImportedForeignKey {
        line,
        name: relationship.name,
        from_table_id: relationship.from.table_id,
        from_column_ids: relationship.from.column_ids,
        missing_from_columns: Vec::new(),
        to_schema: relationship.to_schema.filter(is_known_schema),
        to_table: relationship.to_table,
        to_columns: Some(relationship.to_columns),
        on_delete: relationship.on_delete,
        on_update: relationship.on_update,
    }
}
