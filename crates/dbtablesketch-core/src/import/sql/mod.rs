//! The SQL DDL importer (IM-05, IM-06, IM-07; `sql/sql-importer.ts` in the TypeScript core):
//! MySQL, MariaDB and PostgreSQL in Phase 1. The input is cut into statements by our own
//! splitter, each statement is tokenized and parsed alone by sqlparser (decision D3, pinned
//! exactly, CR-03.12), so one statement that cannot be read never fails the file (CR-03.6). The
//! dialect is the user's choice, or detected (IM-02.1), or the diagram's.

mod dialect_detection;
mod identity_pre_pass;
mod statement_splitter;
#[cfg(test)]
mod tests;

use std::collections::BTreeMap;
use std::fmt;

use serde_json::{Map, json};
use sqlparser::ast::Statement;
use sqlparser::dialect::{MySqlDialect, PostgreSqlDialect};
use sqlparser::parser::Parser;
use sqlparser::tokenizer::TokenWithSpan;

use super::{ImportInput, ImportParse, ImportStep, Importer, ParsedImport};
use crate::jobs::WorkSlice;
use crate::model::{Dialect, Layout, SchemaSection};
use crate::protocol::{CoreFailure, ErrorCode};

pub use dialect_detection::{detect_sql_dialect, looks_like_sql};
pub use identity_pre_pass::drop_identity_sequence_name;
pub use statement_splitter::{SqlStatement, split_statements};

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

    /// Not yet: the conformance check of SQL DDL needs the schema builder (parts 3 and 4), and a
    /// reported capability makes every check that needs it run (D6).
    fn is_reported(&self) -> bool {
        false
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
            statements: None,
            next_statement: 0,
            parsed_statements: Vec::new(),
        })
    }
}

/// One statement after sqlparser read it, kept for the schema builder (part 3).
#[derive(Debug, Clone, PartialEq)]
pub struct ParsedStatement {
    /// The line its first token is on.
    pub first_line: u64,
    /// Its tokens (after the identity pre-pass for PostgreSQL), for naming a statement that was
    /// skipped or failed.
    pub tokens: Vec<TokenWithSpan>,
    /// The statements sqlparser read (usually one), or why it could not read them: sqlparser's
    /// tokenizer or parser message.
    pub result: Result<Vec<Statement>, String>,
}

/// Reads one statement: the identity pre-pass for PostgreSQL, then sqlparser.
pub fn parse_statement(statement: SqlStatement, flavor: SqlFlavor) -> ParsedStatement {
    let SqlStatement {
        first_line,
        tokens,
        tokenizer_error,
    } = statement;
    if let Some(message) = tokenizer_error {
        return ParsedStatement {
            first_line,
            tokens,
            result: Err(message),
        };
    }
    let tokens = match flavor {
        SqlFlavor::PostgreSql => drop_identity_sequence_name(tokens),
        SqlFlavor::MySql => tokens,
    };
    let mut parser = Parser::new(flavor.sqlparser_dialect()).with_tokens_with_locations(tokens);
    let result = parser.parse_statements().map_err(|error| error.to_string());
    ParsedStatement {
        first_line,
        tokens: parser.into_tokens(),
        result,
    }
}

/// An SQL import under way: the first slice picks the dialect and cuts the statements, every
/// slice parses statements until its time is up.
struct SqlParse {
    text: String,
    chosen_dialect: Option<Dialect>,
    diagram_dialect: Option<Dialect>,
    /// The dialect and flavor read with, once the first slice picked them.
    dialect: Option<(Dialect, SqlFlavor)>,
    /// The statements, once cut; each one's tokens move into its [`ParsedStatement`].
    statements: Option<Vec<SqlStatement>>,
    /// The next statement to parse.
    next_statement: usize,
    parsed_statements: Vec<ParsedStatement>,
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
        let statements = self
            .statements
            .get_or_insert_with(|| split_statements(&self.text, flavor));
        while self.next_statement < statements.len() {
            let statement = std::mem::take(&mut statements[self.next_statement]);
            self.parsed_statements
                .push(parse_statement(statement, flavor));
            self.next_statement += 1;
            if self.next_statement < statements.len() && slice.is_used_up() {
                return Ok(ImportStep::Working {
                    done: self.next_statement as u64,
                    total: statements.len() as u64,
                });
            }
        }
        // Part 3 builds the schema, its warnings and skipped statements from the parsed ones.
        Ok(ImportStep::Finished(Box::new(ParsedImport {
            format: "sql",
            dialect,
            schema: SchemaSection {
                schemas: Vec::new(),
                enums: Vec::new(),
                tables: Vec::new(),
                relationships: Vec::new(),
                groups: Vec::new(),
                notes: Vec::new(),
            },
            layout: Layout {
                tables: BTreeMap::new(),
                groups: BTreeMap::new(),
                notes: BTreeMap::new(),
                relationships: BTreeMap::new(),
            },
            warnings: Vec::new(),
            skipped: Vec::new(),
        })))
    }
}
