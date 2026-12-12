//! The SQL DDL importer (IM-05, IM-06, IM-07; `sql/sql-importer.ts` in the TypeScript core):
//! MySQL, MariaDB and PostgreSQL in Phase 1. The input is cut into statements by our own
//! splitter, each statement is tokenized and parsed alone by sqlparser (decision D3, pinned
//! exactly, CR-03.12), so one statement that cannot be read never fails the file (CR-03.6). The
//! dialect is the user's choice, or detected (IM-02.1), or the diagram's.

mod column_definition;
mod dialect_detection;
mod generated_column_pre_pass;
mod identity_pre_pass;
mod index_on_only_pre_pass;
mod schema_builder;
mod source_text;
mod statement_kinds;
mod statement_splitter;
mod table_constraint;
#[cfg(test)]
mod tests;
mod token_reader;

use std::fmt;

use serde_json::{Map, json};
use sqlparser::ast::Statement;
use sqlparser::dialect::{MySqlDialect, PostgreSqlDialect};
use sqlparser::parser::Parser;
use sqlparser::tokenizer::TokenWithSpan;

use super::{ImportInput, ImportParse, ImportStep, Importer, ParsedImport};
use crate::jobs::WorkSlice;
use crate::model::Dialect;
use crate::protocol::{CoreFailure, ErrorCode};

pub use dialect_detection::{detect_sql_dialect, looks_like_sql};
pub use generated_column_pre_pass::add_stored_to_generated_columns;
pub use identity_pre_pass::drop_identity_sequence_name;
pub use index_on_only_pre_pass::drop_index_on_only;
pub use source_text::statement_summary_of;
pub use statement_splitter::{SqlStatement, split_statements};

use schema_builder::SqlSchemaBuilder;
use source_text::{SourceText, line_starts_of};
use statement_kinds::statement_kind_of;
use token_reader::TokenReader;

/// The rules a dialect's SQL is read with; MariaDB is read with the MySQL rules.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SqlFlavor {
    /// MySQL and MariaDB.
    MySql,
    /// PostgreSQL.
    PostgreSql,
}

impl SqlFlavor {
    /// The sqlparser dialect that tokenizes and parses this flavor.
    pub fn sqlparser_dialect(self) -> &'static dyn sqlparser::dialect::Dialect {
        match self {
            Self::MySql => &MySqlDialect {},
            Self::PostgreSql => &PostgreSqlDialect {},
        }
    }

    /// The dialect a detected flavor is read as.
    fn detected_dialect(self) -> Dialect {
        match self {
            Self::MySql => Dialect::Mysql,
            Self::PostgreSql => Dialect::Postgresql,
        }
    }
}

/// The flavor a dialect is read with, `None` for a dialect the SQL importer does not read yet.
pub fn flavor_of_dialect(dialect: Dialect) -> Option<SqlFlavor> {
    match dialect {
        Dialect::Mysql | Dialect::Mariadb => Some(SqlFlavor::MySql),
        Dialect::Postgresql => Some(SqlFlavor::PostgreSql),
        Dialect::Sqlserver | Dialect::Sqlite => None,
    }
}

/// The dialect to read with: the user's choice, then detection, then the diagram's dialect, then
/// MySQL. A chosen dialect the importer cannot read is `unsupported`; any other one reads as
/// MySQL.
fn import_dialect(
    text: &str,
    chosen: Option<Dialect>,
    diagram_dialect: Option<Dialect>,
) -> Result<(Dialect, SqlFlavor), CoreFailure> {
    let dialect = chosen
        .or_else(|| detect_sql_dialect(text).map(SqlFlavor::detected_dialect))
        .or(diagram_dialect)
        .unwrap_or(Dialect::Mysql);
    if let Some(flavor) = flavor_of_dialect(dialect) {
        return Ok((dialect, flavor));
    }
    if chosen.is_some() {
        return Err(CoreFailure::with_details(
            ErrorCode::Unsupported,
            format!(
                "SQL import reads MySQL, MariaDB and PostgreSQL for now, not {}",
                dialect_name(dialect)
            ),
            Map::from_iter([("dialect".to_string(), json!(dialect))]),
        ));
    }
    Ok((Dialect::Mysql, SqlFlavor::MySql))
}

/// The dialect's wire name, such as `sqlite`.
fn dialect_name(dialect: Dialect) -> String {
    json!(dialect).as_str().unwrap_or_default().to_string()
}

/// The SQL importer, format `sql`.
#[derive(Debug, Clone, Copy)]
pub struct SqlImporter;

impl Importer for SqlImporter {
    fn format(&self) -> &'static str {
        "sql"
    }

    fn detects(&self, text: &str) -> bool {
        looks_like_sql(text)
    }

    fn start(&self, input: ImportInput) -> Box<dyn ImportParse> {
        Box::new(SqlParse {
            text: input.text,
            chosen_dialect: input.dialect,
            diagram_dialect: input.diagram_dialect,
            dialect: None,
            line_starts: Vec::new(),
            statements: None,
            next_statement: 0,
            builder: None,
        })
    }
}

/// One statement after sqlparser read it.
#[derive(Debug, Clone, PartialEq)]
pub struct ParsedStatement {
    /// The line its first token is on.
    pub first_line: u64,
    /// Its tokens as written (the pre-passes change only what the parser sees).
    pub tokens: Vec<TokenWithSpan>,
    /// The statements sqlparser read (usually one), or why it could not read them: sqlparser's
    /// tokenizer or parser message.
    pub result: Result<Vec<Statement>, String>,
}

/// Reads one statement: the pre-passes for PostgreSQL, then sqlparser.
pub fn parse_statement(statement: SqlStatement, flavor: SqlFlavor) -> ParsedStatement {
    let result = match &statement.tokenizer_error {
        Some(message) => Err(message.clone()),
        None => parse_tokens(&statement.tokens, flavor),
    };
    ParsedStatement {
        first_line: statement.first_line,
        tokens: statement.tokens,
        result,
    }
}

/// A change to a statement's tokens that lets sqlparser parse a form it does not read; only the
/// parse sees it, the reader keeps the tokens as written.
type ParsePrePass = fn(Vec<TokenWithSpan>) -> Vec<TokenWithSpan>;

/// The PostgreSQL pre-passes, in the order they run: the identity sequence name (D3), `STORED`
/// for a virtual generated column and `CREATE INDEX ... ON ONLY` (D10).
const POSTGRESQL_PRE_PASSES: [ParsePrePass; 3] = [
    drop_identity_sequence_name,
    add_stored_to_generated_columns,
    drop_index_on_only,
];

/// Parses one statement's tokens with sqlparser, after the flavor's pre-passes.
fn parse_tokens(tokens: &[TokenWithSpan], flavor: SqlFlavor) -> Result<Vec<Statement>, String> {
    let mut tokens = tokens.to_vec();
    if flavor == SqlFlavor::PostgreSql {
        for pre_pass in POSTGRESQL_PRE_PASSES {
            tokens = pre_pass(tokens);
        }
    }
    Parser::new(flavor.sqlparser_dialect())
        .with_tokens_with_locations(tokens)
        .parse_statements()
        .map_err(|error| error.to_string())
}

/// Reads one statement into the builder with the first statement kind that matches it. A kind
/// that reads the statement into the diagram needs sqlparser to parse it; when it cannot, the
/// statement is a warning and a skipped entry, never a failed file (CR-03.6).
fn read_statement(
    statement: &SqlStatement,
    flavor: SqlFlavor,
    source: SourceText<'_>,
    builder: &mut SqlSchemaBuilder,
) {
    let line = statement.first_line;
    let mut reader = TokenReader::new(&statement.tokens, flavor, source);
    let kind = statement_kind_of(&reader);
    if kind.needs_parse(&reader) {
        let failure = match &statement.tokenizer_error {
            Some(message) => Some(message.clone()),
            None => parse_tokens(&statement.tokens, flavor).err(),
        };
        if let Some(reason) = failure {
            builder.warn(line, format!("This statement could not be read ({reason})"));
            builder.skip(line, reader.statement_summary());
            return;
        }
    }
    kind.read(&mut reader, builder, line);
}

/// An SQL import under way: the first slice picks the dialect and cuts the statements, every
/// slice reads statements until its time is up.
struct SqlParse {
    text: String,
    chosen_dialect: Option<Dialect>,
    diagram_dialect: Option<Dialect>,
    /// The dialect and flavor read with, once the first slice picked them.
    dialect: Option<(Dialect, SqlFlavor)>,
    /// Where each line of the text starts, found with the statements.
    line_starts: Vec<usize>,
    /// The statements, once cut; each one's tokens are dropped once it is read.
    statements: Option<Vec<SqlStatement>>,
    /// The next statement to read.
    next_statement: usize,
    /// What the statements read so far define.
    builder: Option<SqlSchemaBuilder>,
}

impl fmt::Debug for SqlParse {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("SqlParse")
            .field("dialect", &self.dialect)
            .field("statements", &self.statements.as_ref().map(Vec::len))
            .field("next_statement", &self.next_statement)
            .finish_non_exhaustive()
    }
}

impl ImportParse for SqlParse {
    fn advance(&mut self, slice: &mut WorkSlice<'_>) -> Result<ImportStep, CoreFailure> {
        let (dialect, flavor) = match self.dialect {
            Some(dialect) => dialect,
            None => {
                let dialect =
                    import_dialect(&self.text, self.chosen_dialect, self.diagram_dialect)?;
                self.dialect = Some(dialect);
                dialect
            }
        };
        if self.statements.is_none() {
            self.line_starts = line_starts_of(&self.text);
        }
        let statements = self
            .statements
            .get_or_insert_with(|| split_statements(&self.text, flavor));
        let builder = self
            .builder
            .get_or_insert_with(|| SqlSchemaBuilder::new(flavor));
        let source = SourceText::new(&self.text, &self.line_starts);
        while self.next_statement < statements.len() {
            let statement = std::mem::take(&mut statements[self.next_statement]);
            read_statement(&statement, flavor, source, builder);
            self.next_statement += 1;
            if self.next_statement < statements.len() && slice.is_used_up() {
                return Ok(ImportStep::Working {
                    done: self.next_statement as u64,
                    total: statements.len() as u64,
                });
            }
        }
        let builder = self
            .builder
            .take()
            .unwrap_or_else(|| SqlSchemaBuilder::new(flavor));
        let (schema, layout, warnings, skipped) = builder.build();
        Ok(ImportStep::Finished(Box::new(ParsedImport {
            format: "sql",
            dialect,
            schema,
            layout,
            warnings,
            skipped,
        })))
    }
}
