//! The SQL parse itself (behind the `import` feature, so `core.wasm` builds without sqlparser):
//! the dialect to read with, sqlparser on each statement after the PostgreSQL pre-passes, and the
//! parse in slices that the SQL importer starts.

use std::fmt;

use serde_json::{Map, json};
use sqlparser::ast::Statement;
use sqlparser::dialect::{MySqlDialect, PostgreSqlDialect, SQLiteDialect};
use sqlparser::parser::Parser;
use sqlparser::tokenizer::TokenWithSpan;

use super::schema_builder::SqlSchemaBuilder;
use super::source_text::{SourceText, line_starts_of};
use super::statement_kinds::statement_kind_of;
use super::token_reader::TokenReader;
use super::{
    SqlFlavor, SqlStatement, add_stored_to_generated_columns, detect_sql_dialect,
    drop_identity_sequence_name, drop_index_on_only, split_statements,
};
use crate::import::{
    FailedStatement, ImportInput, ImportParse, ImportStep, ParsedImport, StatementWatch,
};
use crate::jobs::WorkSlice;
use crate::model::Dialect;
use crate::protocol::{CoreFailure, ErrorCode};

impl SqlFlavor {
    /// The sqlparser dialect that tokenizes and parses this flavor.
    pub fn sqlparser_dialect(self) -> &'static dyn sqlparser::dialect::Dialect {
        match self {
            Self::MySql => &MySqlDialect {},
            Self::PostgreSql => &PostgreSqlDialect {},
            Self::Sqlite => &SQLiteDialect {},
        }
    }

    /// Whether sqlparser must parse a statement before it is read. It refuses valid SQLite (types
    /// of several words, `ON CONFLICT` on a table's key), so SQLite's statements are read by our
    /// own reader alone, as in the TypeScript core.
    pub fn needs_parsed_statements(self) -> bool {
        self != Self::Sqlite
    }

    /// The name of the schema that is the diagram's own (none), if the flavor has one.
    fn default_schema_name(self) -> Option<&'static str> {
        match self {
            Self::MySql => None,
            Self::PostgreSql => Some("public"),
            Self::Sqlite => Some("main"),
        }
    }

    /// Whether a written schema name is the default schema, which the diagram leaves out.
    pub fn is_default_schema(self, schema_name: &str) -> bool {
        self.default_schema_name() == Some(schema_name.to_lowercase().as_str())
    }

    /// Whether a double-quoted text can be a string: PostgreSQL reads it only as a name.
    pub fn reads_double_quoted_strings(self) -> bool {
        self != Self::PostgreSql
    }
}

/// The flavor a dialect is read with, `None` for a dialect the SQL importer does not read yet.
pub fn flavor_of_dialect(dialect: Dialect) -> Option<SqlFlavor> {
    match dialect {
        Dialect::Mysql | Dialect::Mariadb => Some(SqlFlavor::MySql),
        Dialect::Postgresql => Some(SqlFlavor::PostgreSql),
        Dialect::Sqlite => Some(SqlFlavor::Sqlite),
        Dialect::Sqlserver => None,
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
        .or_else(|| detect_sql_dialect(text))
        .or(diagram_dialect)
        .unwrap_or(Dialect::Mysql);
    if let Some(flavor) = flavor_of_dialect(dialect) {
        return Ok((dialect, flavor));
    }
    if chosen.is_some() {
        return Err(CoreFailure::with_details(
            ErrorCode::Unsupported,
            format!(
                "SQL import reads MySQL, MariaDB, PostgreSQL and SQLite for now, not {}",
                dialect_name(dialect)
            ),
            Map::from_iter([("dialect".to_string(), json!(dialect))]),
        ));
    }
    Ok((Dialect::Mysql, SqlFlavor::MySql))
}

/// The dialect's wire name, such as `sqlserver`.
fn dialect_name(dialect: Dialect) -> String {
    json!(dialect).as_str().unwrap_or_default().to_string()
}

/// Starts an SQL parse of the input; nothing is read until it is advanced.
pub fn start_sql_parse(input: ImportInput) -> Box<dyn ImportParse> {
    Box::new(SqlParse {
        text: input.text,
        chosen_dialect: input.dialect,
        diagram_dialect: input.diagram_dialect,
        failed_statements: input.failed_statements,
        statement_watch: None,
        dialect: None,
        line_starts: Vec::new(),
        statements: None,
        next_statement: 0,
        builder: None,
    })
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
/// that reads the statement into the diagram needs sqlparser to tokenize it and, in most flavors,
/// to parse it; when it cannot, the statement is a warning and a skipped entry, never a failed file (CR-03.6).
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
            None if flavor.needs_parsed_statements() => {
                parse_tokens(&statement.tokens, flavor).err()
            }
            None => None,
        };
        if let Some(reason) = failure {
            skip_unreadable_statement(&reader, line, &reason, builder);
            return;
        }
    }
    kind.read(&mut reader, builder, line);
}

/// Reports a statement as one that could not be read, for `reason`, and skips it.
fn skip_unreadable_statement(
    reader: &TokenReader<'_, '_>,
    line: u64,
    reason: &str,
    builder: &mut SqlSchemaBuilder,
) {
    builder.warn(line, format!("This statement could not be read ({reason})"));
    builder.skip(line, reader.statement_summary());
}

/// Reports a statement that crashed an earlier attempt (CR-04.7) without reading it.
fn skip_failed_statement(
    statement: &SqlStatement,
    flavor: SqlFlavor,
    source: SourceText<'_>,
    reason: &str,
    builder: &mut SqlSchemaBuilder,
) {
    let reader = TokenReader::new(&statement.tokens, flavor, source);
    skip_unreadable_statement(&reader, statement.first_line, reason, builder);
}

/// An SQL import under way: the first slice picks the dialect and cuts the statements, every
/// slice reads statements until its time is up.
struct SqlParse {
    text: String,
    chosen_dialect: Option<Dialect>,
    diagram_dialect: Option<Dialect>,
    /// Statements an earlier attempt crashed on, skipped without reading them.
    failed_statements: Vec<FailedStatement>,
    /// Hears each statement read, when the host watches them.
    statement_watch: Option<Box<dyn StatementWatch>>,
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
            .field("failed_statements", &self.failed_statements)
            .field("is_watched", &self.statement_watch.is_some())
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
            let index = self.next_statement as u64;
            let failed = self
                .failed_statements
                .iter()
                .find(|failed| failed.index == index);
            if let Some(failed) = failed {
                skip_failed_statement(&statement, flavor, source, &failed.reason, builder);
            } else {
                if let Some(watch) = self.statement_watch.as_mut() {
                    watch.statement_starts(index);
                }
                read_statement(&statement, flavor, source, builder);
                if let Some(watch) = self.statement_watch.as_mut() {
                    watch.statement_ends();
                }
            }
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
            format: "sql".to_string(),
            dialect,
            schema,
            layout,
            warnings,
            skipped,
        })))
    }

    fn watch_statements(&mut self, watch: Box<dyn StatementWatch>) {
        self.statement_watch = Some(watch);
    }
}
