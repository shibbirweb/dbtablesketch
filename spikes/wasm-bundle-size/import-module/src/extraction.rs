// Copied from spikes/sqlparser-coverage/src/extraction.rs on origin/spike/sqlparser-coverage (spike #306, commit 88494fc), unchanged.
//! Part 2: tables, columns, relationships, indexes, comments and enums read out of the statements
//! sqlparser-rs parsed, counted the way the diagram model keeps them.
//!
//! Index counting rule of the model (from `real-dumps.test.ts` and `SqlSchemaBuilder.addIndex`):
//! a one-column primary key becomes the column's primary key flag, a one-column unique key (B-tree,
//! no prefix length) the column's unique flag; every other key or index is an index, and an index
//! with the same kind and parts as one the table already has is not added again.

use std::collections::{BTreeMap, BTreeSet};

use sqlparser::ast::{
    AlterTableOperation, ColumnDef, ColumnOption, CommentObject, CreateIndex, CreateTable,
    CreateTableOptions, DataType, Expr, FunctionArg, FunctionArgExpr, FunctionArguments,
    IndexColumn, IndexType, ObjectName, ObjectNamePart, SqlOption, Statement, TableConstraint,
    UserDefinedTypeRepresentation, Value,
};

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum IndexKind {
    Index,
    Unique,
    Primary,
}

impl IndexKind {
    fn name(self) -> &'static str {
        match self {
            IndexKind::Index => "index",
            IndexKind::Unique => "unique",
            IndexKind::Primary => "primary",
        }
    }
}

/// One part of an index as the model keeps it: a column (with a MySQL prefix length) or an
/// expression.
#[derive(Clone, PartialEq, Eq)]
enum IndexPart {
    Column {
        name: String,
        has_prefix_length: bool,
    },
    Expression(String),
}

impl IndexPart {
    fn display_name(&self) -> String {
        match self {
            IndexPart::Column { name, .. } => name.clone(),
            IndexPart::Expression(expression) => expression.to_lowercase(),
        }
    }
}

struct ExtractedIndex {
    kind: IndexKind,
    parts: Vec<IndexPart>,
}

struct ExtractedColumn {
    name: String,
    comment: Option<String>,
    is_enum_column: bool,
}

struct ExtractedTable {
    columns: Vec<ExtractedColumn>,
    /// The written primary key's columns, a flag or an index, for a foreign key that names none.
    primary_key_columns: Vec<String>,
    indexes: Vec<ExtractedIndex>,
    comment: Option<String>,
}

/// A foreign key as written; resolved once every table is read, since `pg_dump` writes them last.
struct WrittenRelationship {
    from_table: String,
    from_columns: Vec<String>,
    to_table: String,
    /// Empty when the statement names no columns: the referenced table's primary key.
    to_columns: Vec<String>,
}

/// What the extraction read from one dump, with the names the differences list compares.
pub struct ExtractedDump {
    pub table_names: Vec<String>,
    pub column_names: Vec<String>,
    pub relationship_names: Vec<String>,
    pub index_names: Vec<String>,
    pub commented_table_names: Vec<String>,
    pub commented_column_names: Vec<String>,
    pub enum_names: Vec<String>,
    pub enum_column_count: usize,
    /// Statements and keys that named a table or column the extraction does not have.
    pub lost_references: Vec<String>,
}

#[derive(Default)]
struct DumpModel {
    is_mysql: bool,
    tables: BTreeMap<String, ExtractedTable>,
    relationships: Vec<WrittenRelationship>,
    enums: BTreeSet<String>,
    lost_references: Vec<String>,
}

pub fn extract(statements: &[Statement], is_mysql: bool) -> ExtractedDump {
    let mut model = DumpModel {
        is_mysql,
        ..DumpModel::default()
    };
    for statement in statements {
        model.read_statement(statement);
    }
    model.finish()
}

/// Lower case, as the TypeScript side writes its names for the comparison.
fn identifier(value: &str) -> String {
    value.to_lowercase()
}

impl DumpModel {
    /// The table's key: its qualified name in lower case, without PostgreSQL's default `public`
    /// schema (the TypeScript importer leaves it out too).
    fn table_key(&self, name: &ObjectName) -> String {
        let parts: Vec<String> = name
            .0
            .iter()
            .map(|part| match part {
                ObjectNamePart::Identifier(ident) => identifier(&ident.value),
                ObjectNamePart::Function(function) => identifier(&function.name.value),
            })
            .collect();
        if !self.is_mysql && parts.len() == 2 && parts[0] == "public" {
            return parts[1].clone();
        }
        parts.join(".")
    }

    fn read_statement(&mut self, statement: &Statement) {
        match statement {
            Statement::CreateTable(create_table) => self.read_create_table(create_table),
            Statement::AlterTable(alter_table) => {
                let table_key = self.table_key(&alter_table.name);
                for operation in &alter_table.operations {
                    self.read_alter_table_operation(&table_key, operation);
                }
            }
            Statement::CreateIndex(create_index) => self.read_create_index(create_index),
            Statement::Comment {
                object_type,
                object_name,
                comment,
                ..
            } => self.read_comment(*object_type, object_name, comment.as_deref()),
            Statement::CreateType {
                name,
                representation: Some(UserDefinedTypeRepresentation::Enum { .. }),
            } => {
                let enum_key = self.table_key(name);
                self.enums.insert(enum_key);
            }
            _ => {}
        }
    }

    fn read_create_table(&mut self, create_table: &CreateTable) {
        let table_key = self.table_key(&create_table.name);
        let comment = create_table
            .comment
            .as_ref()
            .map(comment_text)
            .or_else(|| table_option_comment(&create_table.table_options));
        self.tables.insert(
            table_key.clone(),
            ExtractedTable {
                columns: Vec::new(),
                primary_key_columns: Vec::new(),
                indexes: Vec::new(),
                comment,
            },
        );
        for column_def in &create_table.columns {
            self.add_column(&table_key, column_def);
        }
        for constraint in &create_table.constraints {
            self.add_constraint(&table_key, constraint);
        }
    }

    fn add_column(&mut self, table_key: &str, column_def: &ColumnDef) {
        let column_name = identifier(&column_def.name.value);
        let Some(table) = self.tables.get_mut(table_key) else {
            self.lost_references.push(format!(
                "ADD COLUMN {column_name} on unknown table {table_key}"
            ));
            return;
        };
        table.columns.push(ExtractedColumn {
            name: column_name.clone(),
            comment: None,
            is_enum_column: matches!(column_def.data_type, DataType::Enum(..)),
        });
        for option_def in &column_def.options {
            match &option_def.option {
                ColumnOption::PrimaryKey(_) => self.add_index(
                    table_key,
                    IndexKind::Primary,
                    vec![plain_column_part(&column_name)],
                    None,
                ),
                ColumnOption::Unique(unique) => self.add_index(
                    table_key,
                    IndexKind::Unique,
                    vec![plain_column_part(&column_name)],
                    unique.index_type.as_ref(),
                ),
                ColumnOption::ForeignKey(foreign_key) => {
                    let to_table = self.table_key(&foreign_key.foreign_table);
                    self.relationships.push(WrittenRelationship {
                        from_table: table_key.to_string(),
                        from_columns: vec![column_name.clone()],
                        to_table,
                        to_columns: idents(&foreign_key.referred_columns),
                    });
                }
                ColumnOption::Comment(comment) => {
                    if let Some(column) = self
                        .tables
                        .get_mut(table_key)
                        .and_then(|table| table.columns.last_mut())
                    {
                        column.comment = Some(comment.clone());
                    }
                }
                _ => {}
            }
        }
    }

    fn add_constraint(&mut self, table_key: &str, constraint: &TableConstraint) {
        match constraint {
            TableConstraint::PrimaryKey(primary_key) => {
                let parts = self.index_parts(table_key, &primary_key.columns);
                self.add_index(
                    table_key,
                    IndexKind::Primary,
                    parts,
                    primary_key.index_type.as_ref(),
                );
            }
            TableConstraint::Unique(unique) => {
                let parts = self.index_parts(table_key, &unique.columns);
                self.add_index(
                    table_key,
                    IndexKind::Unique,
                    parts,
                    unique.index_type.as_ref(),
                );
            }
            TableConstraint::Index(index) => {
                let parts = self.index_parts(table_key, &index.columns);
                self.add_index(
                    table_key,
                    IndexKind::Index,
                    parts,
                    index.index_type.as_ref(),
                );
            }
            TableConstraint::FulltextOrSpatial(index) => {
                let parts = self.index_parts(table_key, &index.columns);
                self.add_index(table_key, IndexKind::Index, parts, None);
            }
            TableConstraint::ForeignKey(foreign_key) => {
                let to_table = self.table_key(&foreign_key.foreign_table);
                self.relationships.push(WrittenRelationship {
                    from_table: table_key.to_string(),
                    from_columns: idents(&foreign_key.columns),
                    to_table,
                    to_columns: idents(&foreign_key.referred_columns),
                });
            }
            // `PRIMARY KEY USING INDEX` and `UNIQUE USING INDEX` name an index, not columns;
            // none of the 13 dumps writes one, so they are only listed.
            TableConstraint::PrimaryKeyUsingIndex(_) | TableConstraint::UniqueUsingIndex(_) => {
                self.lost_references
                    .push(format!("key USING INDEX on {table_key}, not read"));
            }
            TableConstraint::Check(_) | TableConstraint::Exclude(_) => {}
        }
    }

    fn read_alter_table_operation(&mut self, table_key: &str, operation: &AlterTableOperation) {
        match operation {
            AlterTableOperation::AddConstraint { constraint, .. } => {
                self.add_constraint(table_key, constraint);
            }
            AlterTableOperation::AddColumn { column_def, .. } => {
                self.add_column(table_key, column_def);
            }
            // `ALTER COLUMN ... ADD GENERATED ... AS IDENTITY`, `SET DEFAULT`, `OWNER TO` and
            // the rest change no count.
            _ => {}
        }
    }

    fn read_create_index(&mut self, create_index: &CreateIndex) {
        let table_key = self.table_key(&create_index.table_name);
        let kind = if create_index.unique {
            IndexKind::Unique
        } else {
            IndexKind::Index
        };
        let parts = self.index_parts(&table_key, &create_index.columns);
        self.add_index(&table_key, kind, parts, create_index.using.as_ref());
    }

    fn read_comment(
        &mut self,
        object_type: CommentObject,
        object_name: &ObjectName,
        comment: Option<&str>,
    ) {
        let comment = comment.filter(|text| !text.is_empty()).map(str::to_string);
        match object_type {
            CommentObject::Table => {
                let table_key = self.table_key(object_name);
                match self.tables.get_mut(&table_key) {
                    Some(table) => table.comment = comment,
                    None => self
                        .lost_references
                        .push(format!("COMMENT ON TABLE {table_key}")),
                }
            }
            CommentObject::Column => {
                let mut table_parts = object_name.clone();
                let Some(column_part) = table_parts.0.pop() else {
                    return;
                };
                let column_name = match column_part {
                    ObjectNamePart::Identifier(ident) => identifier(&ident.value),
                    ObjectNamePart::Function(function) => identifier(&function.name.value),
                };
                let table_key = self.table_key(&table_parts);
                let column = self.tables.get_mut(&table_key).and_then(|table| {
                    table
                        .columns
                        .iter_mut()
                        .find(|column| column.name == column_name)
                });
                match column {
                    Some(column) => column.comment = comment,
                    None => self
                        .lost_references
                        .push(format!("COMMENT ON COLUMN {table_key}.{column_name}")),
                }
            }
            _ => {}
        }
    }

    /// The parts of a key or index. A MySQL prefix (`title(10)`) parses as a function call named
    /// after the column; it is read back as the column with a prefix length. The prefix length is
    /// left out of the part's name, as the TypeScript side's names leave it out.
    fn index_parts(&self, table_key: &str, columns: &[IndexColumn]) -> Vec<IndexPart> {
        let column_names: Vec<&str> = self
            .tables
            .get(table_key)
            .map(|table| {
                table
                    .columns
                    .iter()
                    .map(|column| column.name.as_str())
                    .collect()
            })
            .unwrap_or_default();
        columns
            .iter()
            .map(|index_column| match &index_column.column.expr {
                Expr::Identifier(ident) => plain_column_part(&identifier(&ident.value)),
                Expr::Function(function) => {
                    let prefixed_column = match function.name.0.as_slice() {
                        [ObjectNamePart::Identifier(ident)] => Some(identifier(&ident.value)),
                        _ => None,
                    }
                    .filter(|name| column_names.contains(&name.as_str()))
                    .filter(|_| is_one_number_argument(&function.args));
                    match prefixed_column {
                        Some(name) => IndexPart::Column {
                            name,
                            has_prefix_length: true,
                        },
                        None => IndexPart::Expression(function.to_string()),
                    }
                }
                expression => IndexPart::Expression(expression.to_string()),
            })
            .collect()
    }

    /// Adds an index, or the key flag on the column for a one-column primary or unique key.
    fn add_index(
        &mut self,
        table_key: &str,
        kind: IndexKind,
        parts: Vec<IndexPart>,
        method: Option<&IndexType>,
    ) {
        let Some(table) = self.tables.get(table_key) else {
            self.lost_references.push(format!(
                "{} key or index on unknown table {table_key}",
                kind.name()
            ));
            return;
        };
        let known_parts: Vec<IndexPart> = parts
            .into_iter()
            .filter(|part| match part {
                IndexPart::Column { name, .. } => {
                    table.columns.iter().any(|column| &column.name == name)
                }
                IndexPart::Expression(_) => true,
            })
            .collect();
        if known_parts.is_empty() {
            return;
        }
        let table = self.tables.get_mut(table_key).expect("checked above");
        if kind == IndexKind::Primary {
            table.primary_key_columns = known_parts.iter().map(IndexPart::display_name).collect();
        }
        if let [
            IndexPart::Column {
                has_prefix_length, ..
            },
        ] = known_parts.as_slice()
        {
            let is_btree = method.is_none_or(|index_type| matches!(index_type, IndexType::BTree));
            if kind == IndexKind::Primary
                || (kind == IndexKind::Unique && !has_prefix_length && is_btree)
            {
                return;
            }
        }
        let is_same_index = table
            .indexes
            .iter()
            .any(|existing| existing.kind == kind && existing.parts == known_parts);
        if !is_same_index {
            table.indexes.push(ExtractedIndex {
                kind,
                parts: known_parts,
            });
        }
    }

    /// The primary key columns of a table, for a foreign key that names none.
    fn primary_key_columns(&self, table_key: &str) -> Vec<String> {
        self.tables
            .get(table_key)
            .map(|table| table.primary_key_columns.clone())
            .unwrap_or_default()
    }

    fn finish(mut self) -> ExtractedDump {
        let mut relationship_names = Vec::new();
        let relationships = std::mem::take(&mut self.relationships);
        for relationship in &relationships {
            if !self.tables.contains_key(&relationship.from_table) {
                self.lost_references.push(format!(
                    "foreign key from unknown table {} to {}",
                    relationship.from_table, relationship.to_table
                ));
                continue;
            }
            if !self.tables.contains_key(&relationship.to_table) {
                self.lost_references.push(format!(
                    "foreign key from {} to unknown table {}",
                    relationship.from_table, relationship.to_table
                ));
                continue;
            }
            let to_columns = if relationship.to_columns.is_empty() {
                self.primary_key_columns(&relationship.to_table)
            } else {
                relationship.to_columns.clone()
            };
            relationship_names.push(format!(
                "{}({}) -> {}({})",
                relationship.from_table,
                relationship.from_columns.join(","),
                relationship.to_table,
                to_columns.join(","),
            ));
        }
        relationship_names.sort();

        let mut column_names = Vec::new();
        let mut index_names = Vec::new();
        let mut commented_table_names = Vec::new();
        let mut commented_column_names = Vec::new();
        let mut enum_column_count = 0;
        for (table_key, table) in &self.tables {
            if table
                .comment
                .as_deref()
                .is_some_and(|text| !text.is_empty())
            {
                commented_table_names.push(table_key.clone());
            }
            for column in &table.columns {
                column_names.push(format!("{table_key}.{}", column.name));
                if column
                    .comment
                    .as_deref()
                    .is_some_and(|text| !text.is_empty())
                {
                    commented_column_names.push(format!("{table_key}.{}", column.name));
                }
                if column.is_enum_column {
                    enum_column_count += 1;
                }
            }
            for index in &table.indexes {
                let parts: Vec<String> = index.parts.iter().map(IndexPart::display_name).collect();
                index_names.push(format!(
                    "{table_key} {} ({})",
                    index.kind.name(),
                    parts.join(",")
                ));
            }
        }
        column_names.sort();
        index_names.sort();
        commented_column_names.sort();

        ExtractedDump {
            table_names: self.tables.keys().cloned().collect(),
            column_names,
            relationship_names,
            index_names,
            commented_table_names,
            commented_column_names,
            enum_names: self.enums.into_iter().collect(),
            enum_column_count,
            lost_references: self.lost_references,
        }
    }
}

fn plain_column_part(column_name: &str) -> IndexPart {
    IndexPart::Column {
        name: column_name.to_string(),
        has_prefix_length: false,
    }
}

fn idents(names: &[sqlparser::ast::Ident]) -> Vec<String> {
    names.iter().map(|ident| identifier(&ident.value)).collect()
}

fn comment_text(comment: &sqlparser::ast::CommentDef) -> String {
    match comment {
        sqlparser::ast::CommentDef::WithEq(text) | sqlparser::ast::CommentDef::WithoutEq(text) => {
            text.clone()
        }
    }
}

/// MySQL `COMMENT='...'` after the column list, which 0.64.0 keeps among the table options.
fn table_option_comment(options: &CreateTableOptions) -> Option<String> {
    let options = match options {
        CreateTableOptions::None => return None,
        CreateTableOptions::With(options)
        | CreateTableOptions::Options(options)
        | CreateTableOptions::Plain(options)
        | CreateTableOptions::TableProperties(options) => options,
    };
    options.iter().find_map(|option| match option {
        SqlOption::Comment(comment) => Some(comment_text(comment)),
        _ => None,
    })
}

fn is_one_number_argument(arguments: &FunctionArguments) -> bool {
    let FunctionArguments::List(list) = arguments else {
        return false;
    };
    matches!(
        list.args.as_slice(),
        [FunctionArg::Unnamed(FunctionArgExpr::Expr(Expr::Value(value)))]
            if matches!(value.value, Value::Number(..))
    )
}
