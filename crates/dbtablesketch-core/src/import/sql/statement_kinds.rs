//! The SQL statements the importer understands, one type each (IM-05, IM-06;
//! `statement-kinds.ts` in the TypeScript core). The first kind in [`STATEMENT_KINDS`] whose
//! `matches` accepts a statement's first words reads it. Statements that only set up a session
//! (SET, LOCK, GRANT, ownership) are passed over quietly; everything else the importer does not
//! read (views, triggers, functions, procedures, INSERT and COPY data) is listed as skipped
//! (IM-06.1). A new statement kind is a new type in the list, never a growing `match`.

use super::SqlFlavor;
use super::column_definition::{read_column_definition, read_default};
use super::schema_builder::{SqlSchemaBuilder, WrittenIndex, find_column_position};
use super::sqlserver_columns::skip_clustering;
use super::sqlserver_statements::{CreateScriptType, ExtendedProperty, ScriptControl};
use super::table_constraint::{
    read_included_columns, read_index_condition, read_index_parts, read_table_constraint,
    starts_table_constraint,
};
use super::token_reader::{QualifiedName, TokenReader, has_value, split_at_commas};
use crate::model::{ColumnType, IndexKind};
use sqlparser::tokenizer::TokenWithSpan;

/// One kind of statement.
pub trait StatementKind: Sync {
    /// Whether the statement's first words are this kind's.
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool;

    /// Whether the kind reads the statement into the diagram, so a statement sqlparser cannot
    /// parse is a warning and a skipped entry instead (CR-03.6). Kinds that pass a statement
    /// over or list it as skipped never need the parse.
    fn needs_parse(&self, _reader: &TokenReader<'_, '_>) -> bool {
        false
    }

    /// Reads the statement, whose first token is on `line`.
    fn read(&self, reader: &mut TokenReader<'_, '_>, builder: &mut SqlSchemaBuilder, line: u64);
}

/// Takes `CREATE`, then any of these words, then says whether `object_words` follow.
fn creates_object(reader: &TokenReader<'_, '_>, object_words: &[&str]) -> bool {
    if !reader.is_word(&["CREATE"]) {
        return false;
    }
    let mut offset = 1;
    while reader.peek(offset).is_some_and(|token| {
        [
            "OR",
            "REPLACE",
            "ALTER",
            "GLOBAL",
            "LOCAL",
            "TEMPORARY",
            "TEMP",
            "UNLOGGED",
        ]
        .iter()
        .any(|word| super::token_reader::is_word_token(&token.token, word))
    }) {
        offset += 1;
    }
    object_words.iter().enumerate().all(|(index, word)| {
        reader
            .peek(offset + index)
            .is_some_and(|token| has_value(&token.token, word))
    })
}

fn skip_create_words(reader: &mut TokenReader<'_, '_>, object_word: &str) {
    while !reader.is_at_end() && !reader.accept_words(&[object_word]) {
        reader.next_token();
    }
}

/// Whether two tokens in a row anywhere in the statement have these values.
fn has_word_pair(reader: &TokenReader<'_, '_>, first: &str, second: &str) -> bool {
    reader
        .tokens
        .windows(2)
        .any(|pair| has_value(&pair[0].token, first) && has_value(&pair[1].token, second))
}

/// Reads the parts of a table; the columns first, so keys written before a column still find it.
fn read_table_parts(
    reader: &TokenReader<'_, '_>,
    tokens: &[TokenWithSpan],
    table_position: usize,
    builder: &mut SqlSchemaBuilder,
) {
    let (constraint_parts, column_parts): (Vec<_>, Vec<_>) = split_at_commas(tokens)
        .into_iter()
        .partition(|part| starts_table_constraint(&reader.reader_for(part)));
    for part in column_parts {
        read_column_definition(&mut reader.reader_for(part), table_position, builder);
    }
    for part in constraint_parts {
        read_table_constraint(&mut reader.reader_for(part), table_position, builder);
    }
}

/// `CREATE TABLE`.
struct CreateTable;

impl StatementKind for CreateTable {
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool {
        creates_object(reader, &["TABLE"])
    }

    fn needs_parse(&self, _reader: &TokenReader<'_, '_>) -> bool {
        true
    }

    fn read(&self, reader: &mut TokenReader<'_, '_>, builder: &mut SqlSchemaBuilder, line: u64) {
        skip_create_words(reader, "TABLE");
        reader.accept_words(&["IF", "NOT", "EXISTS"]);
        let name = reader.read_qualified_name();
        let definitions = if name.is_some() {
            reader.read_parenthesized()
        } else {
            None
        };
        let (Some(name), Some(definitions)) = (name, definitions) else {
            // `CREATE TABLE ... AS SELECT`, `LIKE`, `PARTITION OF`: nothing to read column by
            // column.
            builder.skip(line, reader.statement_summary());
            return;
        };
        if reader.flavor == SqlFlavor::Sqlite && name.name.to_lowercase().starts_with("sqlite_") {
            // SQLite's own tables (`sqlite_sequence`, `sqlite_stat1`), which `.schema` writes too.
            builder.skip(line, reader.statement_summary());
            return;
        }
        if reader.flavor == SqlFlavor::SqlServer && name.name.starts_with('#') {
            // A temporary table, gone when the script ends.
            builder.skip(line, reader.statement_summary());
            return;
        }
        let table_position = builder.add_table(&name, line);
        read_table_parts(reader, definitions, table_position, builder);
        read_table_options(reader, builder, table_position);
    }
}

/// How many partitions of a table the import log names; a table can have thousands.
const NAMED_PARTITION_COUNT: usize = 10;

/// Reads what follows the `PARTITION BY` of MySQL and MariaDB, the last part of the statement, and
/// warns that the table comes in without its partitions, naming those that have a name.
fn read_partitions(
    reader: &mut TokenReader<'_, '_>,
    builder: &mut SqlSchemaBuilder,
    table_position: usize,
    line: u64,
) {
    let mut names = Vec::new();
    while !reader.is_at_end() {
        let Some(group) = reader.read_parenthesized() else {
            reader.next_token();
            continue;
        };
        // `RANGE (expression)` has brackets too.
        for part in split_at_commas(group) {
            let mut part_reader = reader.reader_for(part);
            if part_reader.accept_words(&["PARTITION"]) {
                names.extend(part_reader.read_name());
            }
        }
    }
    let further_count = names.len().saturating_sub(NAMED_PARTITION_COUNT);
    names.truncate(NAMED_PARTITION_COUNT);
    let mut partitions = String::from("partitions");
    if !names.is_empty() {
        partitions = format!("{partitions} {}", names.join(", "));
    }
    if further_count > 0 {
        partitions = format!("{partitions} and {further_count} more");
    }
    let table_name = &builder.table_mut(table_position).table.name;
    let message = format!("Table {table_name}: its {partitions} are not kept");
    builder.warn(line, message);
}

/// `ENGINE=InnoDB COMMENT='...'`, the partitions of MySQL, PostgreSQL's `INHERITS (...)` and SQLite's `WITHOUT ROWID` and
/// `STRICT` after the columns.
fn read_table_options(
    reader: &mut TokenReader<'_, '_>,
    builder: &mut SqlSchemaBuilder,
    table_position: usize,
) {
    while !reader.is_at_end() {
        let line = reader.line();
        if reader.accept_words(&["COMMENT"]) {
            reader.accept_symbol("=");
            let comment = reader.read_string().unwrap_or_default();
            builder.table_mut(table_position).table.comment = comment;
        } else if reader.flavor == SqlFlavor::MySql && reader.accept_words(&["PARTITION", "BY"]) {
            read_partitions(reader, builder, table_position, line);
        } else if reader.accept_words(&["INHERITS"]) {
            reader.read_parenthesized();
            let table_name = builder.table_mut(table_position).table.name.clone();
            builder.warn(
                line,
                format!(
                    "Table {table_name} inherits from another table; only its own columns were imported"
                ),
            );
        } else if reader.flavor == SqlFlavor::Sqlite && reader.accept_words(&["WITHOUT", "ROWID"]) {
            warn_table_option(builder, table_position, line, "WITHOUT ROWID");
        } else if reader.flavor == SqlFlavor::Sqlite && reader.accept_words(&["STRICT"]) {
            warn_table_option(builder, table_position, line, "STRICT");
        } else {
            reader.skip_one();
        }
    }
}

/// Warns that the table does not keep an option of its `CREATE TABLE`.
fn warn_table_option(
    builder: &mut SqlSchemaBuilder,
    table_position: usize,
    line: u64,
    option: &str,
) {
    let table_name = builder.table_mut(table_position).table.name.clone();
    builder.warn(line, format!("Table {table_name}: {option} is not kept"));
}

/// `CREATE [UNIQUE | FULLTEXT | SPATIAL] INDEX`.
struct CreateIndex;

impl StatementKind for CreateIndex {
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool {
        creates_object(reader, &["INDEX"])
            || creates_object(reader, &["UNIQUE", "INDEX"])
            || creates_object(reader, &["FULLTEXT", "INDEX"])
            || creates_object(reader, &["SPATIAL", "INDEX"])
            || (reader.flavor == SqlFlavor::SqlServer
                && ["CLUSTERED", "NONCLUSTERED"].iter().any(|clustering| {
                    creates_object(reader, &[clustering, "INDEX"])
                        || creates_object(reader, &["UNIQUE", clustering, "INDEX"])
                }))
    }

    fn needs_parse(&self, _reader: &TokenReader<'_, '_>) -> bool {
        true
    }

    fn read(&self, reader: &mut TokenReader<'_, '_>, builder: &mut SqlSchemaBuilder, line: u64) {
        reader.next_token();
        skip_clustering(reader);
        let kind_word = if reader.is_word(&["INDEX"]) {
            "INDEX".to_string()
        } else {
            reader.next_value().unwrap_or_default().to_uppercase()
        };
        skip_clustering(reader);
        reader.accept_words(&["INDEX"]);
        reader.accept_words(&["CONCURRENTLY"]);
        reader.accept_words(&["IF", "NOT", "EXISTS"]);
        let index_name = if reader.is_word(&["ON"]) {
            None
        } else {
            reader.read_name()
        };
        let mut method =
            (kind_word == "FULLTEXT" || kind_word == "SPATIAL").then(|| kind_word.to_lowercase());
        let read_using_method = |reader: &mut TokenReader<'_, '_>, method: &mut Option<String>| {
            if let Some(word) = reader.next_value() {
                *method = Some(word.to_lowercase());
            }
        };
        if reader.accept_words(&["USING"]) {
            read_using_method(reader, &mut method);
        }
        reader.accept_words(&["ON"]);
        reader.accept_words(&["ONLY"]);
        let table_name = reader.read_qualified_name();
        if reader.accept_words(&["USING"]) {
            read_using_method(reader, &mut method);
        }
        let parts = reader.read_parenthesized();
        if let Some(table_name) = &table_name
            && builder.is_skipped_view(table_name)
        {
            builder.skip(line, reader.statement_summary());
            return;
        }
        let what = format!("Index {}", index_name.as_deref().unwrap_or_default());
        let table_position = table_name
            .as_ref()
            .and_then(|table_name| builder.require_table(table_name, line, what.trim()));
        let (Some(table_position), Some(parts)) = (table_position, parts) else {
            return;
        };
        let mut comment = String::new();
        let mut kind = if kind_word == "UNIQUE" {
            IndexKind::Unique
        } else {
            IndexKind::Index
        };
        let parts = read_index_parts(reader, parts);
        while !reader.is_at_end() {
            let option_line = reader.line();
            // SQL Server's `USING` names the grid of a spatial index, not a kind of index.
            if reader.flavor != SqlFlavor::SqlServer && reader.accept_words(&["USING"]) {
                read_using_method(reader, &mut method);
            } else if reader.accept_words(&["COMMENT"]) {
                comment = reader.read_string().unwrap_or_default();
            } else if reader.accept_words(&["INCLUDE"]) {
                read_included_columns(
                    reader,
                    builder,
                    table_position,
                    index_name.as_deref(),
                    option_line,
                );
            } else if reader.accept_words(&["WHERE"]) {
                kind = read_index_condition(
                    reader,
                    builder,
                    table_position,
                    index_name.as_deref(),
                    kind,
                    &parts,
                    option_line,
                );
            } else {
                reader.skip_one();
            }
        }
        let index = WrittenIndex {
            name: index_name,
            kind,
            method,
            parts,
            comment,
        };
        builder.add_index(table_position, index, line);
    }
}

/// `ALTER TABLE`.
struct AlterTable;

/// `ALTER TABLE` actions that change nothing in a diagram: ownership, keys switched off during a
/// dump load, storage and the like.
const IGNORED_ALTER_TABLE_ACTIONS: [&str; 11] = [
    "OWNER",
    "DISABLE",
    "ENABLE",
    "REPLICA",
    "CLUSTER",
    "SET",
    "AUTO_INCREMENT",
    "ATTACH",
    "FORCE",
    "NO",
    "INHERIT",
];

impl StatementKind for AlterTable {
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool {
        reader.is_word(&["ALTER", "TABLE"])
    }

    /// Only when an action reads something: `ALTER TABLE ... OWNER TO`, which sqlparser cannot
    /// parse, changes nothing and needs no parse.
    fn needs_parse(&self, reader: &TokenReader<'_, '_>) -> bool {
        let mut actions_reader = reader.clone();
        actions_reader.next_token();
        actions_reader.next_token();
        actions_reader.accept_words(&["IF", "EXISTS"]);
        actions_reader.accept_words(&["ONLY"]);
        actions_reader.read_qualified_name();
        split_at_commas(actions_reader.rest())
            .into_iter()
            .any(|action| {
                !reader
                    .reader_for(action)
                    .is_any_word(&IGNORED_ALTER_TABLE_ACTIONS)
            })
    }

    fn read(&self, reader: &mut TokenReader<'_, '_>, builder: &mut SqlSchemaBuilder, line: u64) {
        reader.next_token();
        reader.next_token();
        reader.accept_words(&["IF", "EXISTS"]);
        reader.accept_words(&["ONLY"]);
        let name = reader.read_qualified_name();
        if let Some(name) = &name
            && builder.is_skipped_view(name)
        {
            // `CLUSTER ON` or `OWNER TO` of a materialized view written as ALTER TABLE.
            builder.skip(line, reader.statement_summary());
            return;
        }
        let is_sqlserver = reader.flavor == SqlFlavor::SqlServer;
        if is_sqlserver
            && let Some(name) = &name
            && reader.is_word(&["DROP"])
            && builder.find_table(name).is_none()
        {
            // A script that makes its tables again first drops what an older run left.
            return;
        }
        let Some(table_position) = name
            .as_ref()
            .and_then(|name| builder.require_table(name, line, "ALTER TABLE"))
        else {
            return;
        };
        if is_sqlserver {
            if !reader.accept_words(&["WITH", "CHECK"]) {
                reader.accept_words(&["WITH", "NOCHECK"]);
            }
            if reader.accept_words(&["ADD"]) {
                // One `ADD` is for every part after it.
                let parts = reader.rest();
                read_table_parts(reader, parts, table_position, builder);
                return;
            }
            if reader.is_any_word(&["CHECK", "NOCHECK"]) {
                // `CHECK CONSTRAINT name` switches a constraint on.
                return;
            }
        }
        for action in split_at_commas(reader.rest()) {
            let mut action_reader = reader.reader_for(action);
            let action_line = action_reader.line();
            if action_reader.accept_words(&["ADD"]) {
                if read_table_constraint(&mut action_reader, table_position, builder) {
                    continue;
                }
                action_reader.accept_words(&["COLUMN"]);
                action_reader.accept_words(&["IF", "NOT", "EXISTS"]);
                read_column_definition(&mut action_reader, table_position, builder);
                continue;
            }
            if action_reader.is_word(&["ALTER"]) {
                alter_column(&mut action_reader, builder, table_position, action_line);
                continue;
            }
            if action_reader.is_any_word(&IGNORED_ALTER_TABLE_ACTIONS) {
                continue;
            }
            let table_name = builder.table_mut(table_position).table.name.clone();
            builder.warn(
                action_line,
                format!(
                    "ALTER TABLE {table_name}: {} was not imported",
                    reader.text_of(action)
                ),
            );
        }
    }
}

fn alter_column(
    reader: &mut TokenReader<'_, '_>,
    builder: &mut SqlSchemaBuilder,
    table_position: usize,
    line: u64,
) {
    reader.next_token();
    reader.accept_words(&["COLUMN"]);
    let column_name = reader.read_name().unwrap_or_default();
    let table = &builder.table_mut(table_position).table;
    let table_name = table.name.clone();
    let Some(column_position) = find_column_position(table, &column_name) else {
        builder.warn(
            line,
            format!("ALTER TABLE {table_name} changes column {column_name}, which does not exist"),
        );
        return;
    };
    let column = &mut builder.table_mut(table_position).table.columns[column_position];
    if reader.accept_words(&["SET", "DEFAULT"]) {
        let type_name = match &column.column_type {
            ColumnType::Named { name, .. } => name.clone(),
            ColumnType::NamedEnum { .. } => String::new(),
        };
        let read = read_default(reader, &type_name);
        column.default = read.value;
        column.auto_increment = column.auto_increment || read.counts_up;
    } else if reader.accept_words(&["DROP", "DEFAULT"]) {
        column.default = None;
    } else if reader.accept_words(&["SET", "NOT", "NULL"]) {
        column.nullable = false;
    } else if reader.accept_words(&["DROP", "NOT", "NULL"]) {
        column.nullable = true;
    } else if reader.accept_words(&["ADD", "GENERATED"]) {
        column.auto_increment = true;
        column.nullable = false;
    } else if !reader.is_any_word(&["SET"]) {
        let text = reader.text_of(reader.tokens);
        builder.warn(
            line,
            format!("ALTER TABLE {table_name}: {text} was not imported"),
        );
    }
}

/// `CREATE TYPE ... AS ENUM (...)`.
struct CreateEnumType;

impl StatementKind for CreateEnumType {
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool {
        creates_object(reader, &["TYPE"]) && has_word_pair(reader, "AS", "ENUM")
    }

    fn needs_parse(&self, _reader: &TokenReader<'_, '_>) -> bool {
        true
    }

    fn read(&self, reader: &mut TokenReader<'_, '_>, builder: &mut SqlSchemaBuilder, _line: u64) {
        skip_create_words(reader, "TYPE");
        let name = reader.read_qualified_name();
        reader.accept_words(&["AS", "ENUM"]);
        let values = reader.read_parenthesized().unwrap_or_default();
        if let Some(name) = name {
            let values = split_at_commas(values)
                .into_iter()
                .map(|part| reader.reader_for(part).read_string().unwrap_or_default())
                .collect();
            builder.add_enum(&name, values);
        }
    }
}

/// `CREATE SCHEMA` of PostgreSQL and SQL Server.
struct CreateSchema;

impl StatementKind for CreateSchema {
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool {
        reader.is_word(&["CREATE", "SCHEMA"])
            && (reader.flavor == SqlFlavor::PostgreSql
                // `CREATE SCHEMA AUTHORIZATION owner` names no schema.
                || (reader.flavor == SqlFlavor::SqlServer
                    && !reader.is_word(&["CREATE", "SCHEMA", "AUTHORIZATION"])))
    }

    fn read(&self, reader: &mut TokenReader<'_, '_>, builder: &mut SqlSchemaBuilder, _line: u64) {
        reader.next_token();
        reader.next_token();
        reader.accept_words(&["IF", "NOT", "EXISTS"]);
        if let Some(schema_name) = reader.read_name() {
            builder.add_schema(&schema_name);
        }
    }
}

/// `COMMENT ON TABLE` and `COMMENT ON COLUMN`.
struct CommentOn;

impl StatementKind for CommentOn {
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool {
        reader.is_word(&["COMMENT", "ON", "TABLE"]) || reader.is_word(&["COMMENT", "ON", "COLUMN"])
    }

    fn needs_parse(&self, _reader: &TokenReader<'_, '_>) -> bool {
        true
    }

    fn read(&self, reader: &mut TokenReader<'_, '_>, builder: &mut SqlSchemaBuilder, line: u64) {
        reader.next_token();
        reader.next_token();
        let is_column = reader
            .next_value()
            .is_some_and(|word| word.eq_ignore_ascii_case("COLUMN"));
        let mut parts = reader.read_name_parts();
        reader.accept_words(&["IS"]);
        let comment = reader.read_string().unwrap_or_default();
        let column_name = if is_column { parts.pop() } else { None };
        let Some(table_name) = parts.pop() else {
            return;
        };
        let name = QualifiedName {
            schema: parts.pop(),
            name: table_name.clone(),
        };
        let Some(table_position) = builder.require_table(&name, line, "COMMENT ON") else {
            return;
        };
        let Some(column_name) = column_name else {
            builder.table_mut(table_position).table.comment = comment;
            return;
        };
        let table = &mut builder.table_mut(table_position).table;
        match find_column_position(table, &column_name) {
            Some(column_position) => table.columns[column_position].comment = comment,
            None => builder.warn(
                line,
                format!("COMMENT ON COLUMN names {table_name}.{column_name}, which does not exist"),
            ),
        }
    }
}

/// `DROP TABLE` of tables defined earlier in the same input.
struct DropTable;

impl StatementKind for DropTable {
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool {
        reader.is_word(&["DROP", "TABLE"])
    }

    fn read(&self, reader: &mut TokenReader<'_, '_>, builder: &mut SqlSchemaBuilder, _line: u64) {
        reader.next_token();
        reader.next_token();
        reader.accept_words(&["IF", "EXISTS"]);
        for part in split_at_commas(reader.rest()) {
            if let Some(name) = reader.reader_for(part).read_qualified_name() {
                builder.drop_table(&name);
            }
        }
    }
}

/// Statements that only set up the session, permissions, replication or partitions: nothing to
/// import or to list. Permissions include `GRANT`, `REVOKE`, `OWNER TO` and
/// `ALTER DEFAULT PRIVILEGES`; replication is `CREATE PUBLICATION` and `ALTER PUBLICATION`.
struct SessionSetup;

impl StatementKind for SessionSetup {
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool {
        reader.is_any_word(&[
            "SET", "RESET", "DROP", "LOCK", "UNLOCK", "START", "BEGIN", "COMMIT", "ROLLBACK",
            "USE", "GRANT", "REVOKE", "SELECT", "ANALYZE", "VACUUM", "FLUSH", "PRAGMA",
        ]) || creates_object(reader, &["SEQUENCE"])
            || creates_object(reader, &["EXTENSION"])
            || creates_object(reader, &["DATABASE"])
            || creates_object(reader, &["SCHEMA"])
            || reader.is_word(&["ALTER", "SEQUENCE"])
            || reader.is_word(&["ALTER", "DATABASE"])
            || reader.is_word(&["ALTER", "DEFAULT", "PRIVILEGES"])
            || creates_object(reader, &["PUBLICATION"])
            || reader.is_word(&["ALTER", "PUBLICATION"])
            // pg_dump attaches each partition's index to the partitioned table's index.
            || (reader.is_word(&["ALTER", "INDEX"]) && has_word_pair(reader, "ATTACH", "PARTITION"))
            || reader.is_word(&["COMMENT", "ON"])
            || (reader.is_word(&["ALTER"]) && has_word_pair(reader, "OWNER", "TO"))
    }

    fn read(&self, _reader: &mut TokenReader<'_, '_>, _builder: &mut SqlSchemaBuilder, _line: u64) {
    }
}

/// Views and materialized views: listed as skipped (IM-06.1), and their names kept, so an index
/// on a materialized view or an `ALTER TABLE` of a view is skipped too instead of warned about.
struct CreateView;

impl StatementKind for CreateView {
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool {
        creates_object(reader, &["VIEW"])
            || creates_object(reader, &["RECURSIVE", "VIEW"])
            || creates_object(reader, &["MATERIALIZED", "VIEW"])
    }

    fn read(&self, reader: &mut TokenReader<'_, '_>, builder: &mut SqlSchemaBuilder, line: u64) {
        skip_create_words(reader, "VIEW");
        reader.accept_words(&["IF", "NOT", "EXISTS"]);
        let summary = reader.statement_summary();
        match reader.read_qualified_name() {
            Some(name) => builder.skip_view(&name, line, summary),
            None => builder.skip(line, summary),
        }
    }
}

/// Everything else: listed in the import log as skipped (IM-06.1).
struct OtherStatement;

impl StatementKind for OtherStatement {
    fn matches(&self, _reader: &TokenReader<'_, '_>) -> bool {
        true
    }

    fn read(&self, reader: &mut TokenReader<'_, '_>, builder: &mut SqlSchemaBuilder, line: u64) {
        builder.skip(line, reader.statement_summary());
    }
}

/// The statement kinds, in the order they are asked; the last one takes any statement.
pub static STATEMENT_KINDS: &[&dyn StatementKind] = &[
    &CreateScriptType,
    &ExtendedProperty,
    &ScriptControl,
    &CreateTable,
    &CreateIndex,
    &AlterTable,
    &CreateEnumType,
    &CreateSchema,
    &CommentOn,
    &DropTable,
    &SessionSetup,
    &CreateView,
    &OtherStatement,
];

/// The kind that reads a statement: the first that matches it.
pub fn statement_kind_of(reader: &TokenReader<'_, '_>) -> &'static dyn StatementKind {
    STATEMENT_KINDS
        .iter()
        .copied()
        .find(|kind| kind.matches(reader))
        .unwrap_or(&OtherStatement)
}
