//! Writes a diagram as SQL DDL (EX-02.1; `write-sql.ts`): `BEGIN;` when asked to wrap it in a
//! transaction, then the DROP statements for the tables and enum types when asked, so the script
//! runs again on the same database; schemas and enum types where the dialect has them, then one
//! `CREATE TABLE` per table with its columns, primary key, unique keys, checks, indexes and
//! comments, then the sample rows as `INSERT`s when asked, the foreign keys as `ALTER TABLE`
//! statements, so tables may refer to each other in any order, and `COMMIT;` last when wrapping.
//! Schemas are never dropped. SQLite (DB-10.5) has its keys, foreign keys and checks inside
//! `CREATE TABLE` and its comments as `--` lines, and SQL Server (DB-15.7) its script in batches;
//! the writer asks the dialect's methods, never its name. What the database refuses is left out,
//! with a `--` line above the table.

use std::collections::{HashMap, HashSet};

use super::sql_dialect::{DescribedPlace, SqlColumnContext, SqlDialect, has_expression_part};
use crate::export::primary_key::{ordered_primary_index, primary_key_column_ids, primary_key_name};
use crate::export::refused_by_database::{
    document_without_refused, is_refused_table, refused_texts, refuses_nothing,
};
use crate::file_format::javascript_number_text;
use crate::index_names::{generated_index_name, shortened_name};
use crate::model::{
    Check, Column, ColumnDefault, ColumnType, Diagram, Enum, Id, Index, IndexKind, IndexPart,
    RecordValue, ReferentialAction, Relationship, RelationshipKind, SortOrder, Table,
};
use crate::schema_names::{is_default_schema_name, schema_name_key};

/// The export dialog's SQL options (`09-core-interface.md`, Export).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SqlWriteOptions {
    /// Writes the sample rows as `INSERT` statements.
    pub include_records: bool,
    /// Drops the tables and enum types first.
    pub include_drop_statements: bool,
    /// Keeps the table and column comments.
    pub include_comments: bool,
    /// Puts the script inside `BEGIN;` and `COMMIT;`.
    pub wrap_in_transaction: bool,
}

/// The SQL words of a referential action.
pub fn referential_action_words(action: ReferentialAction) -> &'static str {
    match action {
        ReferentialAction::Cascade => "CASCADE",
        ReferentialAction::Restrict => "RESTRICT",
        ReferentialAction::SetNull => "SET NULL",
        ReferentialAction::SetDefault => "SET DEFAULT",
        ReferentialAction::NoAction => "NO ACTION",
    }
}

/// The words of an action as the dialect takes them.
pub fn written_action_words(action: ReferentialAction, sql: &dyn SqlDialect) -> &'static str {
    if action == ReferentialAction::Restrict && !sql.has_restrict() {
        return referential_action_words(ReferentialAction::NoAction);
    }
    referential_action_words(action)
}

/// The values of an `enum` column that keeps its values on the column (MySQL style, CO-09.1).
fn inline_enum_values(column: &Column) -> Option<&[String]> {
    match &column.column_type {
        ColumnType::Named {
            name,
            values: Some(values),
            ..
        } if name.to_lowercase() == "enum" => Some(values),
        _ => None,
    }
}

/// The diagram dialect's wire name, such as `postgresql`.
fn dialect_wire_name(document: &Diagram) -> String {
    serde_json::to_value(document.dialect)
        .ok()
        .and_then(|value| value.as_str().map(str::to_string))
        .unwrap_or_default()
}

/// One line of a `CREATE TABLE`, with the comment that goes above it as `--` lines.
struct DefinitionLine<'writer> {
    text: String,
    comment: &'writer str,
}

/// A statement with its `;`, or one `--` line.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TableStatement {
    /// The statement or line.
    pub text: String,
    /// It is a `--` line.
    pub is_comment: bool,
}

impl TableStatement {
    const fn sql(text: String) -> Self {
        Self {
            text,
            is_comment: false,
        }
    }

    const fn comment(text: String) -> Self {
        Self {
            text,
            is_comment: true,
        }
    }
}

/// Writes a diagram's SQL, whole or by the statement (the Laravel migrations take them one by one).
pub struct SqlWriter<'writer> {
    document: &'writer Diagram,
    /// The document with what the database refuses, which `document` is without.
    whole_document: &'writer Diagram,
    /// The dialect the SQL is in.
    pub sql: &'writer dyn SqlDialect,
    schema_names: HashMap<&'writer str, &'writer str>,
    enums: HashMap<&'writer str, &'writer Enum>,
    /// The document's tables by id.
    pub tables: HashMap<&'writer str, &'writer Table>,
    /// The names of the `CREATE INDEX` statements where index names are global, by table and index
    /// id.
    global_index_names: HashMap<(&'writer str, &'writer str), String>,
}

impl<'writer> SqlWriter<'writer> {
    /// A writer for the document in the dialect.
    pub fn new(document: &'writer Diagram, sql: &'writer dyn SqlDialect) -> Self {
        let schema = &document.schema;
        Self {
            document,
            whole_document: document,
            sql,
            schema_names: schema
                .schemas
                .iter()
                .map(|namespace| (namespace.id.as_str(), namespace.name.as_str()))
                .collect(),
            enums: schema
                .enums
                .iter()
                .map(|named_enum| (named_enum.id.as_str(), named_enum))
                .collect(),
            tables: schema
                .tables
                .iter()
                .map(|table| (table.id.as_str(), table))
                .collect(),
            global_index_names: if sql.index_names_are_global() {
                numbered_index_names(document, sql)
            } else {
                HashMap::new()
            },
        }
    }

    /// The name of a schema, where the dialect has schemas.
    pub fn schema_name(&self, schema_id: Option<&Id>) -> Option<&'writer str> {
        schema_id
            .filter(|schema_id| !schema_id.is_empty() && self.sql.has_schemas())
            .and_then(|schema_id| self.schema_names.get(schema_id.as_str()).copied())
            .filter(|schema_name| !schema_name.is_empty())
    }

    fn qualified_name(&self, schema_id: Option<&Id>, name: &str) -> String {
        let quoted = self.sql.quote_name(name);
        match self.schema_name(schema_id) {
            Some(schema_name) => format!("{}.{quoted}", self.sql.quote_name(schema_name)),
            None => quoted,
        }
    }

    /// The table's name with its schema, quoted.
    pub fn table_name(&self, table: &Table) -> String {
        self.qualified_name(table.schema_id.as_ref(), &table.name)
    }

    /// The name an index has in the script, numbered where names are global and it is taken.
    pub fn index_name(&self, table: &Table, index: &Index) -> String {
        self.global_index_names
            .get(&(table.id.as_str(), index.id.as_str()))
            .cloned()
            .unwrap_or_else(|| written_index_name(table, index, self.sql))
    }

    /// Whether the index is a `UNIQUE (...)` line of its table, which has no global name.
    pub fn is_unique_key_in_table(&self, index: &Index) -> bool {
        is_unique_key_in_table(self.sql, index)
    }

    fn column_names(&self, table: &Table, column_ids: &[Id]) -> String {
        column_ids
            .iter()
            .map(|column_id| {
                let name = table
                    .columns
                    .iter()
                    .find(|column| column.id == *column_id)
                    .map_or(column_id.as_str(), |column| column.name.as_str());
                self.sql.quote_name(name)
            })
            .collect::<Vec<String>>()
            .join(", ")
    }

    fn write(&self, options: SqlWriteOptions) -> String {
        let document = self.document;
        let schema = &document.schema;
        let mut blocks: Vec<String> = vec![format!(
            "-- {}\n-- SQL for {}, exported from DBTableSketch",
            document.name,
            dialect_wire_name(document)
        )];
        let drop_statements = if options.include_drop_statements {
            self.drop_statements()
        } else {
            None
        };
        let inserts: Vec<String> = if options.include_records {
            schema
                .tables
                .iter()
                .filter_map(|table| self.record_statements(table))
                .collect()
        } else {
            Vec::new()
        };
        let batches = self.sql.batches();
        let transaction = self.sql.transaction();
        blocks.extend(batches.map(|batches| batches.start.to_string()));
        let foreign_key_switch = if drop_statements.is_some() || !inserts.is_empty() {
            self.sql.foreign_key_switch()
        } else {
            None
        };
        if let Some(foreign_key_switch) = foreign_key_switch {
            blocks.push(foreign_key_switch.off.to_string());
        }
        if options.wrap_in_transaction {
            blocks.push(transaction.begin.to_string());
        }
        blocks.extend(drop_statements.map(|statements| match batches {
            Some(batches) => format!("{statements}\n{}", batches.end),
            None => statements,
        }));
        let schemas = self.schema_statements(options.include_drop_statements);
        if !schemas.is_empty() {
            blocks.push(schemas.join("\n"));
        }
        blocks.extend(self.enum_type_statements());
        for table in &schema.tables {
            let mut lines = self.refused_lines(table);
            if !is_refused_table(table, self.sql) {
                lines.push(self.table_statements(table));
            }
            blocks.push(lines.join("\n"));
        }
        blocks.extend(inserts);
        let foreign_keys: Vec<String> = schema
            .relationships
            .iter()
            .filter_map(|relationship| self.foreign_key_statement(relationship))
            .collect();
        if !foreign_keys.is_empty() {
            blocks.push(foreign_keys.join("\n"));
        }
        if options.wrap_in_transaction {
            blocks.push(transaction.commit.to_string());
        }
        if let Some(foreign_key_switch) = foreign_key_switch {
            blocks.push(foreign_key_switch.on.to_string());
        }
        blocks.extend(batches.map(|batches| batches.end.to_string()));
        format!("{}\n", blocks.join("\n\n"))
    }

    /// The `CREATE SCHEMA` statements, none where the dialect has no schemas; they make only the
    /// schemas that are missing when `is_repeatable`. A diagram from another dialect can name the
    /// default schema, which is always there, or one schema twice in two cases.
    fn schema_statements(&self, is_repeatable: bool) -> Vec<String> {
        if !self.sql.has_schemas() {
            return Vec::new();
        }
        let dialect = self.document.dialect;
        let mut made_keys = HashSet::new();
        let schemas = self.document.schema.schemas.iter();
        schemas
            .filter(|namespace| {
                !is_default_schema_name(dialect, &namespace.name)
                    && made_keys.insert(schema_name_key(dialect, &namespace.name))
            })
            .map(|namespace| self.sql.create_schema(namespace, is_repeatable))
            .collect()
    }

    /// What the table has otherwise than the diagram, as `--` lines.
    fn refused_lines(&self, table: &Table) -> Vec<String> {
        let whole_tables = &self.whole_document.schema.tables;
        whole_tables
            .iter()
            .find(|whole_table| whole_table.id == table.id)
            .map(|whole_table| refused_texts(whole_table, self.whole_document, self.sql))
            .unwrap_or_default()
            .iter()
            .map(|text| format!("-- {}", on_one_line(text)))
            .collect()
    }

    /// The name and values of each enum type: those of the named enums, then those of the enum
    /// columns with their own values (CO-09.2).
    fn enum_types(&self) -> Vec<(String, Vec<&'writer str>)> {
        if !self.sql.has_enum_types() {
            return Vec::new();
        }
        let schema = &self.document.schema;
        let mut types: Vec<(String, Vec<&'writer str>)> = schema
            .enums
            .iter()
            .map(|named_enum| {
                let values = named_enum.values.iter().map(|value| value.name.as_str());
                (self.enum_type_name(named_enum), values.collect())
            })
            .collect();
        for table in &schema.tables {
            for column in &table.columns {
                if let Some(values) = inline_enum_values(column) {
                    types.push((
                        self.inline_enum_type_name(table, column),
                        values.iter().map(String::as_str).collect(),
                    ));
                }
            }
        }
        types
    }

    /// The `CREATE TYPE` statements of the enums, none where they are no types.
    pub fn enum_type_statements(&self) -> Vec<String> {
        self.enum_types()
            .into_iter()
            .map(|(name, values)| {
                let values: Vec<String> = values
                    .into_iter()
                    .map(|value| self.sql.quote_text(value))
                    .collect();
                format!("CREATE TYPE {name} AS ENUM ({});", values.join(", "))
            })
            .collect()
    }

    /// The statements that drop the enum types.
    pub fn drop_type_statements(&self) -> Vec<String> {
        self.enum_types()
            .iter()
            .filter_map(|(name, _)| self.sql.drop_type(name))
            .collect()
    }

    /// The tables in reverse document order, then every enum type the script creates.
    fn drop_statements(&self) -> Option<String> {
        let tables = &self.document.schema.tables;
        let mut statements: Vec<String> = Vec::new();
        if !tables.is_empty() {
            let table_names: Vec<String> = tables
                .iter()
                .rev()
                .map(|table| self.table_name(table))
                .collect();
            statements.push(self.sql.drop_tables(&table_names));
        }
        statements.extend(self.drop_type_statements());
        (!statements.is_empty()).then(|| statements.join("\n"))
    }

    fn enum_type_name(&self, named_enum: &Enum) -> String {
        self.qualified_name(named_enum.schema_id.as_ref(), &named_enum.name)
    }

    fn inline_enum_type_name(&self, table: &Table, column: &Column) -> String {
        self.qualified_name(
            table.schema_id.as_ref(),
            &format!("{}_{}", table.name, column.name),
        )
    }

    fn table_statements(&self, table: &Table) -> String {
        let statements: Vec<String> = self
            .table_statement_list(table)
            .into_iter()
            .map(|statement| statement.text)
            .collect();
        statements.join("\n")
    }

    /// `[CONSTRAINT n ]PRIMARY KEY (...)` of a table that has a key.
    pub fn primary_key_clause(&self, table: &Table) -> String {
        let name = primary_key_name(table).filter(|_| self.sql.names_primary_keys());
        let parts = match ordered_primary_index(table, self.sql) {
            Some(index) => self.index_parts(table, index),
            None => self.column_names(table, &primary_key_column_ids(table)),
        };
        format!("{}PRIMARY KEY ({parts})", self.constraint_name(name))
    }

    /// The statements that keep the comments of a table, its columns and these keys, each a kind, a
    /// name and a comment (SQL Server).
    pub fn describe_statements(
        &self,
        table: &Table,
        described_keys: &[(&'static str, String, &str)],
    ) -> Vec<String> {
        if !self.sql.has_descriptions() {
            return Vec::new();
        }
        let columns = table.columns.iter().map(|column| {
            (
                Some(("COLUMN", column.name.as_str())),
                column.comment.as_str(),
            )
        });
        let keys = described_keys
            .iter()
            .map(|(kind, name, comment)| (Some((*kind, name.as_str())), *comment));
        std::iter::once((None, table.comment.as_str()))
            .chain(columns)
            .chain(keys)
            .filter(|(_, comment)| !comment.is_empty())
            .map(|(part, comment)| {
                let place = DescribedPlace {
                    schema_name: self.schema_name(table.schema_id.as_ref()),
                    table_name: &table.name,
                    part,
                };
                self.sql.describe(&place, comment)
            })
            .collect()
    }

    /// The `COMMENT ON` statements of a table and its columns, none where comments are written
    /// otherwise.
    pub fn comment_on_statements(&self, table: &Table) -> Vec<String> {
        if self.sql.has_descriptions() || self.sql.comments_inline() || self.sql.comment_lines() {
            return Vec::new();
        }
        let table_name = self.table_name(table);
        let table_comment = std::iter::once((format!("TABLE {table_name}"), &table.comment));
        let column_comments = table.columns.iter().map(|column| {
            let column_name = self.sql.quote_name(&column.name);
            (
                format!("COLUMN {table_name}.{column_name}"),
                &column.comment,
            )
        });
        table_comment
            .chain(column_comments)
            .filter(|(_, comment)| !comment.is_empty())
            .map(|(place, comment)| {
                format!("COMMENT ON {place} IS {};", self.sql.quote_text(comment))
            })
            .collect()
    }

    /// The `CREATE TABLE` with what goes around it: comments and the indexes outside of it.
    pub fn table_statement_list(&self, table: &Table) -> Vec<TableStatement> {
        let table_name = self.table_name(table);
        let primary_key = primary_key_column_ids(table);
        let key_in_column = match primary_key.as_slice() {
            [key_id] => table
                .columns
                .iter()
                .find(|column| column.id == *key_id)
                .and_then(|column| self.sql.key_in_column(column)),
            _ => None,
        };
        let mut lines: Vec<DefinitionLine<'_>> = table
            .columns
            .iter()
            .map(|column| DefinitionLine {
                text: match key_in_column {
                    Some(key) if primary_key.contains(&column.id) => {
                        self.key_column_definition(column, key)
                    }
                    _ => self.column_definition(table, column),
                },
                comment: &column.comment,
            })
            .collect();
        if !primary_key.is_empty() && key_in_column.is_none() {
            lines.push(DefinitionLine::without_comment(
                self.primary_key_clause(table),
            ));
        }
        let checks_outside_columns = table
            .columns
            .iter()
            .filter(|column| !self.writes_own_checks(column))
            .flat_map(|column| &column.checks);
        for check in checks_outside_columns.chain(&table.checks) {
            lines.push(DefinitionLine::without_comment(self.check_clause(check)));
        }
        let mut separate_indexes: Vec<TableStatement> = table
            .columns
            .iter()
            .filter(|column| self.is_unique_with_nulls(table, column))
            .map(|column| {
                let name = self.index_name(table, &unique_index_of(column));
                TableStatement::sql(self.unique_column_index_statement(table, column, &name))
            })
            .collect();
        let mut left_out_indexes: Vec<TableStatement> = Vec::new();
        // The kind, name and comment of each key and index with a statement.
        let mut described_keys: Vec<(&'static str, String, &str)> = Vec::new();
        for index in &table.indexes {
            if index.kind == IndexKind::Primary {
                continue;
            }
            let parts = self.index_parts(table, index);
            let index_name = self.index_name(table, index);
            if is_unique_key_in_table(self.sql, index) {
                if !self.nullable_key_columns(table, index).is_empty() {
                    let text = self.unique_index_without_nulls(table, index, &index_name);
                    separate_indexes.push(TableStatement::sql(text));
                    described_keys.push(("INDEX", index_name, &index.comment));
                    continue;
                }
                // A key needs a name to have a comment.
                let name = if self.sql.has_descriptions() && !index.comment.is_empty() {
                    Some(index_name.as_str())
                } else {
                    index.name.as_deref()
                };
                lines.push(DefinitionLine {
                    text: format!("{}UNIQUE ({parts})", self.constraint_name(name)),
                    comment: &index.comment,
                });
                described_keys.push(("CONSTRAINT", index_name, &index.comment));
                continue;
            }
            if self.is_left_out(table, index) {
                let reason = self.left_out_index_text(table, index);
                left_out_indexes.push(TableStatement::comment(format!("-- {reason}")));
                continue;
            }
            let named = Index {
                name: Some(index_name.clone()),
                ..index.clone()
            };
            match self.sql.inline_index(&named, &parts) {
                Some(line) => lines.push(DefinitionLine::without_comment(line)),
                None => {
                    let comment_lines = self.comment_lines_of(&index.comment);
                    separate_indexes.extend(comment_lines.into_iter().map(TableStatement::comment));
                    separate_indexes.push(TableStatement::sql(self.sql.create_index(
                        &named,
                        &table_name,
                        &parts,
                    )));
                    described_keys.push(("INDEX", index_name, &index.comment));
                }
            }
        }
        if self.sql.foreign_keys_in_table() {
            let clauses = self
                .document
                .schema
                .relationships
                .iter()
                .filter(|relationship| relationship.from.table_id == table.id)
                .filter_map(|relationship| self.foreign_key_clause(relationship));
            lines.extend(clauses.map(DefinitionLine::without_comment));
        }
        let mut definitions: Vec<String> = Vec::new();
        for (position, line) in lines.iter().enumerate() {
            for comment_line in self.comment_lines_of(line.comment) {
                definitions.push(format!("  {comment_line}"));
            }
            let separator = if position + 1 < lines.len() { "," } else { "" };
            definitions.push(format!("  {}{separator}", line.text));
        }
        let mut statements: Vec<TableStatement> = self
            .comment_lines_of(&table.comment)
            .into_iter()
            .map(TableStatement::comment)
            .collect();
        statements.push(TableStatement::sql(format!(
            "CREATE TABLE {table_name} (\n{}\n){};",
            definitions.join("\n"),
            self.sql.table_options(table)
        )));
        statements.extend(separate_indexes);
        statements.extend(left_out_indexes);
        if self.sql.has_descriptions() {
            let described = self.describe_statements(table, &described_keys);
            statements.extend(described.into_iter().map(TableStatement::sql));
        }
        let comments = self.comment_on_statements(table);
        statements.extend(comments.into_iter().map(TableStatement::sql));
        statements
    }

    /// Whether the dialect cannot have the index at all (MariaDB, on an expression).
    pub fn is_left_out(&self, table: &Table, index: &Index) -> bool {
        self.sql.refused_index_reason(index, table).is_some()
    }

    /// Whether the column says `NOT NULL`. Where nullable columns say so too, a key's column and a
    /// counting one may not.
    fn is_required(&self, table: &Table, column: &Column) -> bool {
        !column.nullable
            || (self.sql.writes_null_after_counter()
                && (self.counter_of(column).is_some()
                    || primary_key_column_ids(table).contains(&column.id)))
    }

    fn counter_of(&self, column: &Column) -> Option<String> {
        if column.auto_increment {
            self.sql.auto_increment(column)
        } else {
            None
        }
        .filter(|counter| !counter.is_empty())
    }

    /// The columns whose nulls a unique key has to leave out; none for a key that a foreign key
    /// names, which has to hold every row.
    fn nullable_key_columns<'table>(
        &self,
        table: &'table Table,
        index: &Index,
    ) -> Vec<&'table Column> {
        if !self.sql.unique_keys_take_one_null() {
            return Vec::new();
        }
        let is_in_key = |id: &Id| {
            index
                .parts
                .iter()
                .any(|part| matches!(part, IndexPart::Column { column_id, .. } if column_id == id))
        };
        let is_referenced = self
            .document
            .schema
            .relationships
            .iter()
            .any(|relationship| {
                let to = &relationship.to;
                relationship.kind != RelationshipKind::ManyToMany
                    && to.table_id == table.id
                    && to.column_ids.len() == index.parts.len()
                    && to.column_ids.iter().all(is_in_key)
            });
        if is_referenced {
            return Vec::new();
        }
        table
            .columns
            .iter()
            .filter(|column| is_in_key(&column.id) && !self.is_required(table, column))
            .collect()
    }

    /// Whether a unique index is written as one of the rows without nulls.
    pub fn is_unique_key_with_nulls(&self, table: &Table, index: &Index) -> bool {
        self.is_unique_key_in_table(index) && !self.nullable_key_columns(table, index).is_empty()
    }

    /// Whether a unique column is written as an index of the rows without nulls.
    pub fn is_unique_with_nulls(&self, table: &Table, column: &Column) -> bool {
        column.unique
            && !column.primary_key
            && !self
                .nullable_key_columns(table, &unique_index_of(column))
                .is_empty()
    }

    /// The index of a unique column's rows without nulls.
    pub fn unique_column_index_statement(
        &self,
        table: &Table,
        column: &Column,
        name: &str,
    ) -> String {
        self.unique_index_without_nulls(table, &unique_index_of(column), name)
    }

    fn unique_index_without_nulls(&self, table: &Table, index: &Index, name: &str) -> String {
        let conditions: Vec<String> = self
            .nullable_key_columns(table, index)
            .iter()
            .map(|column| format!("{} IS NOT NULL", self.sql.quote_name(&column.name)))
            .collect();
        format!(
            "CREATE UNIQUE INDEX {} ON {} ({}) WHERE {};",
            self.sql.quote_name(name),
            self.table_name(table),
            self.index_parts(table, index),
            conditions.join(" AND ")
        )
    }

    /// Why an index is not written, on one line.
    pub fn left_out_index_text(&self, table: &Table, index: &Index) -> String {
        on_one_line(&format!(
            "Index {} on {} {}, so it is not written",
            self.index_name(table, index),
            table.name,
            self.sql
                .refused_index_reason(index, table)
                .unwrap_or_default()
        ))
    }

    /// A statement that adds an index with this name to a table that exists.
    pub fn add_index_statement(&self, table: &Table, index: &Index, name: &str) -> String {
        if self.is_unique_key_with_nulls(table, index) {
            return self.unique_index_without_nulls(table, index, name);
        }
        let named = Index {
            name: Some(name.to_owned()),
            ..index.clone()
        };
        let table_name = self.table_name(table);
        let parts = self.index_parts(table, index);
        match self.sql.inline_index(&named, &parts) {
            Some(line) => format!("ALTER TABLE {table_name} ADD {line};"),
            None => self.sql.create_index(&named, &table_name, &parts),
        }
    }

    /// A comment as `--` lines, one per line of its text; none where comments are written as SQL.
    fn comment_lines_of(&self, comment: &str) -> Vec<String> {
        if !self.sql.comment_lines() || comment.is_empty() {
            return Vec::new();
        }
        comment
            .replace("\r\n", "\n")
            .split(['\r', '\n'])
            .map(|line| {
                if line.is_empty() {
                    "--".to_string()
                } else {
                    format!("-- {line}")
                }
            })
            .collect()
    }

    /// `CONSTRAINT <name> ` for a named constraint, nothing for an unnamed one.
    fn constraint_name(&self, name: Option<&str>) -> String {
        match name.filter(|name| !name.is_empty()) {
            Some(name) => format!("CONSTRAINT {} ", self.sql.quote_name(name)),
            None => String::new(),
        }
    }

    /// `[CONSTRAINT n ]CHECK (...)`.
    pub fn check_clause(&self, check: &Check) -> String {
        format!(
            "{}CHECK ({})",
            self.constraint_name(check.name.as_deref()),
            check.expression
        )
    }

    /// The check that lets the column hold only these values.
    fn values_check<'value>(
        &self,
        column: &Column,
        values: impl Iterator<Item = &'value str>,
    ) -> String {
        let written_values: Vec<String> = values.map(|value| self.sql.quote_text(value)).collect();
        format!(
            "CHECK ({} IN ({}))",
            self.sql.quote_name(&column.name),
            written_values.join(", ")
        )
    }

    /// The values an enum column chooses one of, its own or its named enum's; none for an array,
    /// whose text holds several of them.
    fn enum_values<'column>(&'column self, column: &'column Column) -> Vec<&'column str> {
        match &column.column_type {
            ColumnType::NamedEnum {
                enum_id,
                array_dims: 0,
            } => self
                .enums
                .get(enum_id.as_str())
                .map(|named_enum| {
                    named_enum
                        .values
                        .iter()
                        .map(|value| value.name.as_str())
                        .collect()
                })
                .unwrap_or_default(),
            ColumnType::Named { array_dims: 0, .. } => inline_enum_values(column)
                .unwrap_or_default()
                .iter()
                .map(String::as_str)
                .collect(),
            _ => Vec::new(),
        }
    }

    /// The checks that keep a column to its values, where its type does not.
    pub fn values_checks(&self, column: &Column) -> Vec<String> {
        let mut checks = Vec::new();
        // A dialect without inline enums gets a check that keeps the values.
        if let ColumnType::Named {
            values: Some(values),
            ..
        } = &column.column_type
            && self.sql.has_enum_types()
            && inline_enum_values(column).is_none()
        {
            checks.push(self.values_check(column, values.iter().map(String::as_str)));
        }
        if self.sql.values_become_checks() {
            let enum_values = self.enum_values(column);
            if !enum_values.is_empty() {
                checks.push(self.values_check(column, enum_values.into_iter()));
            }
        }
        checks
    }

    /// The enum of a column, when its type is a named one.
    pub fn named_enum(&self, column: &Column) -> Option<&'writer Enum> {
        match &column.column_type {
            ColumnType::NamedEnum { enum_id, .. } => self.enums.get(enum_id.as_str()).copied(),
            ColumnType::Named { .. } => None,
        }
    }

    /// The name of a column's enum type: its named enum's, or its own where enums are types.
    pub fn column_enum_type_name(&self, table: &Table, column: &Column) -> Option<String> {
        if let Some(named_enum) = self.named_enum(column) {
            return Some(self.enum_type_name(named_enum));
        }
        (self.sql.has_enum_types() && inline_enum_values(column).is_some())
            .then(|| self.inline_enum_type_name(table, column))
    }

    /// Whether the column's definition holds its checks; if not, they become table lines.
    fn writes_own_checks(&self, column: &Column) -> bool {
        if self.sql.takes_one_column_check() {
            return column.checks.len() + self.values_checks(column).len() <= 1;
        }
        if !self.sql.takes_one_unnamed_column_check() {
            return true;
        }
        match column.checks.as_slice() {
            [check] => check.name.as_deref().unwrap_or_default().is_empty(),
            _ => false,
        }
    }

    /// What stands between the parentheses of an index.
    pub fn index_parts(&self, table: &Table, index: &Index) -> String {
        index
            .parts
            .iter()
            .map(|part| match part {
                IndexPart::Expression { expression, order } => {
                    format!(
                        "{}{}",
                        self.sql.expression_part(expression),
                        order_words(*order)
                    )
                }
                IndexPart::Column {
                    column_id,
                    order,
                    length,
                } => {
                    let prefix_length = match length {
                        Some(length) if self.sql.writes_index_prefix_length() => {
                            format!("({})", javascript_number_text(*length))
                        }
                        _ => String::new(),
                    };
                    format!(
                        "{}{prefix_length}{}",
                        self.column_names(table, std::slice::from_ref(column_id)),
                        order_words(*order)
                    )
                }
            })
            .collect::<Vec<String>>()
            .join(", ")
    }

    /// The line of a column whose key stands for everything but its name and checks.
    fn key_column_definition(&self, column: &Column, key: &str) -> String {
        let mut words = vec![self.sql.quote_name(&column.name), key.to_string()];
        words.extend(column.checks.iter().map(|check| self.check_clause(check)));
        words.join(" ")
    }

    fn column_definition(&self, table: &Table, column: &Column) -> String {
        let enum_type_name = self.column_enum_type_name(table, column);
        let context = SqlColumnContext {
            named_enum: self.named_enum(column),
            enum_type_name: enum_type_name.as_deref(),
        };
        let mut words = vec![
            self.sql.quote_name(&column.name),
            self.sql.column_type(column, &context),
        ];
        let counter = self.counter_of(column);
        let has_counter = counter.is_some();
        let is_required = self.is_required(table, column);
        if self.sql.writes_null_after_counter() {
            words.extend(counter);
            words.push(if is_required { "NOT NULL" } else { "NULL" }.to_string());
        } else {
            words.extend(is_required.then(|| "NOT NULL".to_string()));
            words.extend(counter);
        }
        // A counting column takes its values from the counter, not from a default.
        if let (false, Some(default)) = (has_counter, &column.default) {
            words.push(format!("DEFAULT {}", self.sql.default_value(default)));
        }
        if column.unique && !column.primary_key && !self.is_unique_with_nulls(table, column) {
            words.push("UNIQUE".to_string());
        }
        let checks: Vec<String> = if self.writes_own_checks(column) {
            column
                .checks
                .iter()
                .map(|check| self.check_clause(check))
                .collect()
        } else {
            Vec::new()
        };
        let (checks_before_comment, checks_after_comment) =
            if self.sql.takes_one_unnamed_column_check() {
                (Vec::new(), checks)
            } else {
                (checks, Vec::new())
            };
        words.extend(checks_before_comment);
        words.extend(self.values_checks(column));
        if !column.comment.is_empty() && self.sql.comments_inline() {
            words.push(format!("COMMENT {}", self.sql.quote_text(&column.comment)));
        }
        words.extend(checks_after_comment);
        words.join(" ")
    }

    fn record_value(&self, value: &RecordValue) -> String {
        match value {
            RecordValue::Null => "NULL".to_string(),
            RecordValue::Text(text) => self.sql.quote_text(text),
            RecordValue::Number(number) => javascript_number_text(*number),
            RecordValue::Boolean(boolean) => self
                .sql
                .default_value(&ColumnDefault::Boolean { value: *boolean }),
            RecordValue::Expression { expression } => expression.clone(),
        }
    }

    fn record_statements(&self, table: &Table) -> Option<String> {
        let records = table
            .records
            .as_ref()
            .filter(|records| !records.rows.is_empty())?;
        let table_name = self.qualified_name(table.schema_id.as_ref(), &table.name);
        let rows: Vec<String> = records
            .rows
            .iter()
            .map(|row| {
                let values: Vec<String> =
                    row.iter().map(|value| self.record_value(value)).collect();
                format!("  ({})", values.join(", "))
            })
            .collect();
        let column_names = self.column_names(table, &records.columns);
        let rows_per_insert = self.sql.maximum_insert_rows().unwrap_or(rows.len());
        let mut statements: Vec<String> = rows
            .chunks(rows_per_insert)
            .map(|rows| {
                format!(
                    "INSERT INTO {table_name} ({column_names}) VALUES\n{};",
                    rows.join(",\n")
                )
            })
            .collect();
        let has_counter_values = table.columns.iter().any(|column| {
            records.columns.contains(&column.id) && self.counter_of(column).is_some()
        });
        if has_counter_values && let Some((on, off)) = self.sql.counter_switch(&table_name) {
            statements.insert(0, on);
            statements.push(off);
        }
        Some(statements.join("\n"))
    }

    /// `[CONSTRAINT n ]FOREIGN KEY (...) REFERENCES ...`, or `None` when no key can be written.
    pub fn foreign_key_clause(&self, relationship: &Relationship) -> Option<String> {
        let from = self.tables.get(relationship.from.table_id.as_str())?;
        let to = self.tables.get(relationship.to.table_id.as_str())?;
        if relationship.kind == RelationshipKind::ManyToMany {
            return None;
        }
        let name = self.constraint_name(relationship.name.as_deref());
        let action_words = |event: &str, action: Option<ReferentialAction>| match action {
            None => String::new(),
            Some(action) => format!(" ON {event} {}", written_action_words(action, self.sql)),
        };
        let on_delete = action_words("DELETE", relationship.on_delete);
        let on_update = action_words("UPDATE", relationship.on_update);
        Some(format!(
            "{name}FOREIGN KEY ({}) REFERENCES {} ({}){on_delete}{on_update}",
            self.column_names(from, &relationship.from.column_ids),
            self.qualified_name(to.schema_id.as_ref(), &to.name),
            self.column_names(to, &relationship.to.column_ids)
        ))
    }

    /// What follows the tables for a relationship: its `ALTER TABLE`, or why it has none.
    fn foreign_key_statement(&self, relationship: &Relationship) -> Option<String> {
        let from = self.tables.get(relationship.from.table_id.as_str())?;
        let to = self.tables.get(relationship.to.table_id.as_str())?;
        if relationship.kind == RelationshipKind::ManyToMany {
            return Some(format!("-- {}", many_to_many_text(from, to)));
        }
        if self.sql.foreign_keys_in_table() {
            return None;
        }
        Some(format!(
            "ALTER TABLE {} ADD {};",
            self.table_name(from),
            self.foreign_key_clause(relationship)?
        ))
    }
}

impl DefinitionLine<'_> {
    const fn without_comment(text: String) -> Self {
        Self { text, comment: "" }
    }
}

/// Why a many-to-many relationship has no foreign key.
pub fn many_to_many_text(from: &Table, to: &Table) -> String {
    format!(
        "{} and {} are many-to-many: that needs a join table, so no foreign key is written",
        from.name, to.name
    )
}

/// A column's unique key as an index, without a name.
fn unique_index_of(column: &Column) -> Index {
    Index {
        id: column.id.clone(),
        name: None,
        kind: IndexKind::Unique,
        method: None,
        parts: vec![IndexPart::Column {
            column_id: column.id.clone(),
            order: SortOrder::Asc,
            length: None,
        }],
        comment: String::new(),
    }
}

fn is_unique_key_in_table(sql: &dyn SqlDialect, index: &Index) -> bool {
    sql.unique_keys_in_table() && index.kind == IndexKind::Unique && !has_expression_part(index)
}

/// An index without a name gets the generated one, cut to the dialect's limit (IX-05).
fn written_index_name(table: &Table, index: &Index, sql: &dyn SqlDialect) -> String {
    index.name.clone().unwrap_or_else(|| {
        shortened_name(
            &generated_index_name(table, index),
            sql.maximum_name_length(),
        )
    })
}

/// A name for each separate index, by table and index id, in document order: one that a table or
/// an earlier index has, in any letter case, gets `_2`, `_3` and so on.
fn numbered_index_names<'document>(
    document: &'document Diagram,
    sql: &dyn SqlDialect,
) -> HashMap<(&'document str, &'document str), String> {
    let tables = &document.schema.tables;
    let mut taken_names: HashSet<String> = tables
        .iter()
        .map(|table| table.name.to_lowercase())
        .collect();
    let mut names = HashMap::new();
    for table in tables {
        for index in &table.indexes {
            if index.kind == IndexKind::Primary || is_unique_key_in_table(sql, index) {
                continue;
            }
            let wanted_name = written_index_name(table, index, sql);
            let mut name = wanted_name.clone();
            let mut number = 2;
            while !taken_names.insert(name.to_lowercase()) {
                name = format!("{wanted_name}_{number}");
                number += 1;
            }
            names.insert((table.id.as_str(), index.id.as_str()), name);
        }
    }
    names
}

/// The text with each run of line breaks turned into one space, so a comment stays one line.
pub fn on_one_line(text: &str) -> String {
    let mut line = String::with_capacity(text.len());
    let mut follows_line_break = false;
    for character in text.chars() {
        let is_line_break = matches!(character, '\r' | '\n');
        if !is_line_break {
            line.push(character);
        } else if !follows_line_break {
            line.push(' ');
        }
        follows_line_break = is_line_break;
    }
    line
}

/// ` DESC` for a descending part, nothing for an ascending one.
fn order_words(order: SortOrder) -> &'static str {
    match order {
        SortOrder::Desc => " DESC",
        SortOrder::Asc => "",
    }
}

/// A copy of the diagram with every table and column comment left out, and the index comments where
/// they would be `--` lines or statements too, with those of the schemas.
fn without_comments(document: &Diagram, sql: &dyn SqlDialect) -> Diagram {
    let mut copy = document.clone();
    for table in &mut copy.schema.tables {
        table.comment = String::new();
        for column in &mut table.columns {
            column.comment = String::new();
        }
        if sql.comment_lines() || sql.has_descriptions() {
            for index in &mut table.indexes {
                index.comment = String::new();
            }
        }
    }
    for schema in &mut copy.schema.schemas {
        schema.comment = String::new();
    }
    copy
}

/// The diagram as SQL in the given dialect, with the export dialog's options.
pub fn write_sql(document: &Diagram, sql: &dyn SqlDialect, options: SqlWriteOptions) -> String {
    let copy;
    let written = if options.include_comments {
        document
    } else {
        copy = without_comments(document, sql);
        &copy
    };
    if refuses_nothing(sql) {
        return SqlWriter::new(written, sql).write(options);
    }
    let taken_document = document_without_refused(written, sql);
    let mut writer = SqlWriter::new(&taken_document, sql);
    writer.whole_document = written;
    writer.write(options)
}
