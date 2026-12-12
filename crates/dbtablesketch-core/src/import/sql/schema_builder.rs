//! Collects what the SQL statements define (IM-05) by name, the way the statements refer to each
//! other, and builds the payload `import.apply` pastes (`sql-schema-builder.ts` in the
//! TypeScript core): foreign keys and enum types are resolved once every statement is read, so
//! their order in the input does not matter. Ids come from one counter in the order objects are
//! made, as in TypeScript, so both cores give the same ids.

use std::collections::{BTreeMap, HashMap};

use super::SqlFlavor;
use super::token_reader::QualifiedName;
use crate::defaults::{DEFAULT_TABLE_WIDTH, name_key};
use crate::geometry::{ViewOptions, table_height};
use crate::import::{ImportWarning, SkippedStatement};
use crate::model::{
    Column, ColumnType, Enum, EnumValue, Id, Index, IndexKind, IndexPart, Layout,
    ReferentialAction, Relationship, RelationshipEnd, RelationshipKind, Schema, SchemaSection,
    SortOrder, Table, TableLayout,
};

/// The space between imported tables in the import layout (IM-05.6).
const LAYOUT_GAP: f64 = 80.0;

/// A column type as written: the type, plus the name to look up when it is a named enum.
#[derive(Debug, Clone, PartialEq)]
pub struct WrittenColumnType {
    /// The type.
    pub column_type: ColumnType,
    /// The enum to look up by name, for a one-word type without params.
    pub enum_name: Option<QualifiedName>,
}

/// An index part before its column is found: a column name (with a MySQL prefix length) or an
/// expression.
#[derive(Debug, Clone, PartialEq)]
pub enum WrittenIndexPart {
    /// A column by name.
    Column {
        /// The column's name.
        column_name: String,
        /// The sort order.
        order: SortOrder,
        /// A MySQL prefix length.
        length: Option<f64>,
    },
    /// An expression.
    Expression {
        /// The expression as written.
        expression: String,
        /// The sort order.
        order: SortOrder,
    },
}

/// An index or key as written.
#[derive(Debug, Clone, PartialEq)]
pub struct WrittenIndex {
    /// Its name, if written.
    pub name: Option<String>,
    /// What it enforces.
    pub kind: IndexKind,
    /// `USING` method, `fulltext` or `spatial`.
    pub method: Option<String>,
    /// Its parts.
    pub parts: Vec<WrittenIndexPart>,
    /// Its comment.
    pub comment: String,
}

/// A foreign key as written, resolved when the payload is built.
#[derive(Debug, Clone, PartialEq)]
pub struct WrittenForeignKey {
    /// The line it is written on.
    pub line: u64,
    /// The constraint's name, if written.
    pub name: Option<String>,
    /// The referencing columns' names.
    pub from_columns: Vec<String>,
    /// The referenced table.
    pub to_table: QualifiedName,
    /// The referenced columns' names; `None` when the statement names none: the referenced
    /// table's primary key.
    pub to_columns: Option<Vec<String>>,
    /// `ON DELETE`.
    pub on_delete: Option<ReferentialAction>,
    /// `ON UPDATE`.
    pub on_update: Option<ReferentialAction>,
}

/// A table being read, with what is resolved at the end.
#[derive(Debug, Clone)]
pub struct ImportedTable {
    /// The table.
    pub table: Table,
    /// Enum types to look up once every `CREATE TYPE` is read, by column id.
    pub enum_names: HashMap<Id, QualifiedName>,
    /// Its foreign keys.
    pub foreign_keys: Vec<WrittenForeignKey>,
}

/// Collects the statements' objects.
#[derive(Debug)]
pub struct SqlSchemaBuilder {
    flavor: SqlFlavor,
    /// Warnings, in the order they were made.
    pub warnings: Vec<ImportWarning>,
    /// Skipped statements, in the order they were made.
    pub skipped: Vec<SkippedStatement>,
    schemas: Vec<Schema>,
    schema_positions: HashMap<String, usize>,
    enums: Vec<Enum>,
    enum_positions: HashMap<String, usize>,
    /// Tables in input order; a dropped or redefined table leaves `None` behind.
    tables: Vec<Option<ImportedTable>>,
    table_positions: HashMap<String, usize>,
    /// Views and materialized views passed over, so statements on them are skipped, not warned.
    skipped_views: std::collections::HashSet<String>,
    next_id: u64,
}

impl SqlSchemaBuilder {
    /// An empty builder for the flavor.
    pub fn new(flavor: SqlFlavor) -> Self {
        Self {
            flavor,
            warnings: Vec::new(),
            skipped: Vec::new(),
            schemas: Vec::new(),
            schema_positions: HashMap::new(),
            enums: Vec::new(),
            enum_positions: HashMap::new(),
            tables: Vec::new(),
            table_positions: HashMap::new(),
            skipped_views: std::collections::HashSet::new(),
            next_id: 1,
        }
    }

    /// The next id, `sql-import-<n>`.
    pub fn make_id(&mut self) -> Id {
        let id = format!("sql-import-{}", self.next_id);
        self.next_id += 1;
        id
    }

    /// Adds a warning.
    pub fn warn(&mut self, line: u64, message: String) {
        self.warnings.push(ImportWarning {
            line: Some(line),
            message,
        });
    }

    /// Lists a statement as skipped.
    pub fn skip(&mut self, line: u64, statement: String) {
        self.skipped.push(SkippedStatement {
            line: Some(line),
            statement,
        });
    }

    fn is_public_schema(&self, schema_name: &str) -> bool {
        self.flavor == SqlFlavor::PostgreSql && name_key(schema_name) == "public"
    }

    /// The schema a name lives in, made on first use; PostgreSQL's `public` is the diagram's
    /// own (`None`).
    pub fn schema_id_for(&mut self, schema_name: Option<&str>) -> Option<Id> {
        let schema_name = schema_name?;
        if self.is_public_schema(schema_name) {
            return None;
        }
        let key = name_key(schema_name);
        if let Some(&position) = self.schema_positions.get(&key) {
            return Some(self.schemas[position].id.clone());
        }
        let id = self.make_id();
        self.schema_positions.insert(key, self.schemas.len());
        self.schemas.push(Schema {
            id: id.clone(),
            name: schema_name.to_string(),
            comment: String::new(),
        });
        Some(id)
    }

    fn key(&mut self, name: &QualifiedName) -> String {
        let schema_id = self.schema_id_for(name.schema.as_deref());
        format!("{}.{}", schema_id.unwrap_or_default(), name_key(&name.name))
    }

    /// `CREATE SCHEMA`.
    pub fn add_schema(&mut self, schema_name: &str) {
        self.schema_id_for(Some(schema_name));
    }

    /// `CREATE TYPE ... AS ENUM`; a second one of the same name replaces the first in place.
    pub fn add_enum(&mut self, name: &QualifiedName, values: Vec<String>) {
        let schema_id = self.schema_id_for(name.schema.as_deref());
        let key = self.key(name);
        let named_enum = Enum {
            id: self.make_id(),
            schema_id,
            name: name.name.clone(),
            values: values
                .into_iter()
                .map(|value| EnumValue {
                    name: value,
                    comment: String::new(),
                })
                .collect(),
            comment: String::new(),
        };
        if let Some(&position) = self.enum_positions.get(&key) {
            self.enums[position] = named_enum;
        } else {
            self.enum_positions.insert(key, self.enums.len());
            self.enums.push(named_enum);
        }
    }

    /// A new empty table; a second definition of the same name replaces the first (and moves to
    /// the end).
    pub fn add_table(&mut self, name: &QualifiedName, line: u64) -> usize {
        let key = self.key(name);
        if self.table_positions.contains_key(&key) {
            self.warn(
                line,
                format!(
                    "Table {} is defined again; the later definition is kept",
                    name.name
                ),
            );
        }
        let id = self.make_id();
        let schema_id = self.schema_id_for(name.schema.as_deref());
        let imported = ImportedTable {
            table: Table {
                id,
                schema_id,
                name: name.name.clone(),
                alias: None,
                comment: String::new(),
                color: None,
                group_id: None,
                columns: Vec::new(),
                indexes: Vec::new(),
                checks: Vec::new(),
                records: None,
            },
            enum_names: HashMap::new(),
            foreign_keys: Vec::new(),
        };
        if let Some(position) = self.table_positions.remove(&key) {
            self.tables[position] = None;
        }
        let position = self.tables.len();
        self.tables.push(Some(imported));
        self.table_positions.insert(key, position);
        position
    }

    /// The table at a position [`Self::add_table`] or [`Self::find_table`] gave.
    pub fn table_mut(&mut self, position: usize) -> &mut ImportedTable {
        self.tables[position]
            .as_mut()
            .expect("a table position points at a table")
    }

    /// `DROP TABLE` of a table defined earlier in the same input.
    pub fn drop_table(&mut self, name: &QualifiedName) {
        let key = self.key(name);
        if let Some(position) = self.table_positions.remove(&key) {
            self.tables[position] = None;
        }
    }

    /// The table with this name; an unqualified name finds the only table with that name in
    /// any schema.
    pub fn find_table(&mut self, name: &QualifiedName) -> Option<usize> {
        let key = self.key(name);
        let exact = self.table_positions.get(&key).copied();
        if exact.is_some() || name.schema.is_some() {
            return exact;
        }
        let wanted = name_key(&name.name);
        let mut matches = self
            .tables
            .iter()
            .enumerate()
            .filter_map(|(position, table)| {
                table
                    .as_ref()
                    .filter(|imported| name_key(&imported.table.name) == wanted)
                    .map(|_| position)
            });
        let first = matches.next();
        if matches.next().is_some() {
            return None;
        }
        first
    }

    /// A view's key; unlike a table's, it never adds its schema to the diagram.
    fn view_key(&self, name: &QualifiedName) -> String {
        let schema_name = match name.schema.as_deref() {
            Some(schema) if !self.is_public_schema(schema) => name_key(schema),
            _ => String::new(),
        };
        format!("{schema_name}.{}", name_key(&name.name))
    }

    /// Lists a view or materialized view as skipped and remembers its name.
    pub fn skip_view(&mut self, name: &QualifiedName, line: u64, statement: String) {
        let key = self.view_key(name);
        self.skipped_views.insert(key);
        self.skip(line, statement);
    }

    /// Whether the name is a view passed over earlier, such as a materialized view with an index.
    pub fn is_skipped_view(&mut self, name: &QualifiedName) -> bool {
        self.find_table(name).is_none() && self.skipped_views.contains(&self.view_key(name))
    }

    /// Finds the table or warns that a statement refers to a table that is not defined.
    pub fn require_table(&mut self, name: &QualifiedName, line: u64, what: &str) -> Option<usize> {
        let found = self.find_table(name);
        if found.is_none() {
            let written_name = match &name.schema {
                Some(schema) if !schema.is_empty() => format!("{schema}.{}", name.name),
                _ => name.name.clone(),
            };
            self.warn(
                line,
                format!(
                    "{what} refers to table {written_name}, which is not defined; it was not imported"
                ),
            );
        }
        found
    }

    /// Adds an index, or a key flag on the column for a one-column primary key or unique key.
    pub fn add_index(&mut self, table_position: usize, written: WrittenIndex, line: u64) {
        let mut parts = Vec::new();
        let mut missing_columns = Vec::new();
        {
            let table = &self.table_mut(table_position).table;
            for part in &written.parts {
                match part {
                    WrittenIndexPart::Expression { expression, order } => {
                        parts.push(IndexPart::Expression {
                            expression: expression.clone(),
                            order: *order,
                        });
                    }
                    WrittenIndexPart::Column {
                        column_name,
                        order,
                        length,
                    } => match find_column(table, column_name) {
                        Some(column) => parts.push(IndexPart::Column {
                            column_id: column.id.clone(),
                            order: *order,
                            length: *length,
                        }),
                        None => missing_columns.push((table.name.clone(), column_name.clone())),
                    },
                }
            }
        }
        for (table_name, column_name) in missing_columns {
            self.warn(
                line,
                format!(
                    "Index on {table_name} names column {column_name}, which does not exist; that part was left out"
                ),
            );
        }
        if parts.is_empty() {
            return;
        }
        let only_column = match parts.as_slice() {
            [
                IndexPart::Column {
                    column_id, length, ..
                },
            ] => Some((column_id.clone(), length.is_some())),
            _ => None,
        };
        if written.kind != IndexKind::Index
            && let Some((column_id, has_prefix_length)) = &only_column
        {
            let table = &mut self.table_mut(table_position).table;
            if let Some(column) = table
                .columns
                .iter_mut()
                .find(|column| &column.id == column_id)
            {
                if written.kind == IndexKind::Primary {
                    column.primary_key = true;
                    column.nullable = false;
                    return;
                }
                // B-tree is the default method of both dialects, so `USING btree` still makes a
                // flag. A unique key on a column prefix stays an index.
                if written.kind == IndexKind::Unique
                    && !has_prefix_length
                    && written.method.as_deref().unwrap_or("btree") == "btree"
                {
                    column.unique = true;
                    return;
                }
            }
        }
        let index = Index {
            id: self.make_id(),
            name: written.name,
            kind: written.kind,
            method: written.method,
            parts,
            comment: written.comment,
        };
        let table = &mut self.table_mut(table_position).table;
        let is_same_index = table
            .indexes
            .iter()
            .any(|existing| existing.kind == index.kind && existing.parts == index.parts);
        let is_primary = index.kind == IndexKind::Primary;
        let column_ids: Vec<Id> = index
            .parts
            .iter()
            .filter_map(|part| match part {
                IndexPart::Column { column_id, .. } => Some(column_id.clone()),
                IndexPart::Expression { .. } => None,
            })
            .collect();
        if !is_same_index {
            table.indexes.push(index);
        }
        if is_primary {
            for column in &mut table.columns {
                if column_ids.contains(&column.id) {
                    column.nullable = false;
                }
            }
        }
    }

    /// The finished import: the schema, the import layout (IM-05.6), the warnings and the
    /// skipped statements.
    pub fn build(
        mut self,
    ) -> (
        SchemaSection,
        Layout,
        Vec<ImportWarning>,
        Vec<SkippedStatement>,
    ) {
        for position in 0..self.tables.len() {
            if let Some(mut imported) = self.tables[position].take() {
                self.resolve_enum_types(&mut imported);
                self.tables[position] = Some(imported);
            }
        }
        let relationships = self.resolve_foreign_keys();
        let tables: Vec<Table> = std::mem::take(&mut self.tables)
            .into_iter()
            .flatten()
            .map(|imported| imported.table)
            .collect();
        let layout = import_layout(&tables);
        let schema = SchemaSection {
            schemas: std::mem::take(&mut self.schemas),
            enums: std::mem::take(&mut self.enums),
            tables,
            relationships,
            groups: Vec::new(),
            notes: Vec::new(),
        };
        (schema, layout, self.warnings, self.skipped)
    }

    fn resolve_enum_types(&mut self, imported: &mut ImportedTable) {
        for column in &mut imported.table.columns {
            let Some(enum_name) = imported.enum_names.get(&column.id) else {
                continue;
            };
            let Some(enum_id) = self.find_enum(enum_name) else {
                continue;
            };
            if let ColumnType::Named { array_dims, .. } = column.column_type {
                column.column_type = ColumnType::NamedEnum {
                    enum_id,
                    array_dims,
                };
            }
        }
    }

    fn find_enum(&mut self, name: &QualifiedName) -> Option<Id> {
        let key = self.key(name);
        let exact = self
            .enum_positions
            .get(&key)
            .map(|&position| self.enums[position].id.clone());
        if exact.is_some() || name.schema.is_some() {
            return exact;
        }
        let wanted = name_key(&name.name);
        self.enums
            .iter()
            .find(|named_enum| name_key(&named_enum.name) == wanted)
            .map(|named_enum| named_enum.id.clone())
    }

    fn resolve_foreign_keys(&mut self) -> Vec<Relationship> {
        let mut relationships: Vec<Relationship> = Vec::new();
        for position in 0..self.tables.len() {
            let Some(foreign_keys) = self.tables[position]
                .as_ref()
                .map(|imported| imported.foreign_keys.clone())
            else {
                continue;
            };
            for foreign_key in &foreign_keys {
                let Some(relationship) = self.relationship_for(position, foreign_key) else {
                    continue;
                };
                // The same foreign key written twice (IM-07.1) is imported once.
                let is_seen = relationships
                    .iter()
                    .any(|seen| seen.from == relationship.from && seen.to == relationship.to);
                if !is_seen {
                    relationships.push(relationship);
                }
            }
        }
        relationships
    }

    fn table_at(&self, position: usize) -> &Table {
        &self.tables[position]
            .as_ref()
            .expect("a table position points at a table")
            .table
    }

    fn relationship_for(
        &mut self,
        from_position: usize,
        foreign_key: &WrittenForeignKey,
    ) -> Option<Relationship> {
        let from_name = self.table_at(from_position).name.clone();
        let target_position = self.require_table(
            &foreign_key.to_table,
            foreign_key.line,
            &format!("Foreign key on {from_name}"),
        )?;
        let from = self.table_at(from_position);
        let target = self.table_at(target_position);
        let from_columns: Vec<Option<&Column>> = foreign_key
            .from_columns
            .iter()
            .map(|column_name| find_column(from, column_name))
            .collect();
        let to_columns: Vec<Option<&Column>> = match &foreign_key.to_columns {
            Some(column_names) => column_names
                .iter()
                .map(|column_name| find_column(target, column_name))
                .collect(),
            None => primary_key_columns(target).into_iter().map(Some).collect(),
        };
        let mut missing: Vec<&str> = foreign_key
            .from_columns
            .iter()
            .zip(&from_columns)
            .filter(|(_, column)| column.is_none())
            .map(|(name, _)| name.as_str())
            .collect();
        if let Some(column_names) = &foreign_key.to_columns {
            missing.extend(
                column_names
                    .iter()
                    .zip(&to_columns)
                    .filter(|(_, column)| column.is_none())
                    .map(|(name, _)| name.as_str()),
            );
        }
        if !missing.is_empty() || to_columns.is_empty() {
            let listed = if missing.is_empty() {
                "no primary key".to_string()
            } else {
                missing.join(", ")
            };
            let message = format!(
                "Foreign key from {} to {} names columns that do not exist ({listed}); it was not imported",
                from.name, target.name
            );
            self.warn(foreign_key.line, message);
            return None;
        }
        if from_columns.len() != to_columns.len() {
            let message = format!(
                "Foreign key from {} to {} has {} columns on one side and {} on the other; it was not imported",
                from.name,
                target.name,
                from_columns.len(),
                to_columns.len()
            );
            self.warn(foreign_key.line, message);
            return None;
        }
        let from_columns: Vec<&Column> = from_columns.into_iter().flatten().collect();
        let from_column_ids: Vec<Id> = from_columns
            .iter()
            .map(|column| column.id.clone())
            .collect();
        let kind = if is_unique_key(from, &from_column_ids) {
            RelationshipKind::OneToOne
        } else {
            RelationshipKind::ManyToOne
        };
        let from_end = RelationshipEnd {
            table_id: from.id.clone(),
            column_ids: from_column_ids,
        };
        let to_end = RelationshipEnd {
            table_id: target.id.clone(),
            column_ids: to_columns
                .into_iter()
                .flatten()
                .map(|column| column.id.clone())
                .collect(),
        };
        let from_optional = from_columns.iter().any(|column| column.nullable);
        Some(Relationship {
            id: self.make_id(),
            name: foreign_key.name.clone(),
            kind,
            from: from_end,
            to: to_end,
            from_optional,
            to_optional: false,
            on_delete: foreign_key.on_delete,
            on_update: foreign_key.on_update,
            color: None,
            comment: String::new(),
        })
    }
}

/// The column with this name: written the same, else the same ignoring case.
pub fn find_column<'table>(table: &'table Table, column_name: &str) -> Option<&'table Column> {
    table
        .columns
        .iter()
        .find(|column| column.name == column_name)
        .or_else(|| {
            let wanted = name_key(column_name);
            table
                .columns
                .iter()
                .find(|column| name_key(&column.name) == wanted)
        })
}

/// The position of the column with this name, by the rules of [`find_column`].
pub fn find_column_position(table: &Table, column_name: &str) -> Option<usize> {
    let column = find_column(table, column_name)?;
    table
        .columns
        .iter()
        .position(|candidate| std::ptr::eq(candidate, column))
}

fn primary_key_columns(table: &Table) -> Vec<&Column> {
    let flagged: Vec<&Column> = table
        .columns
        .iter()
        .filter(|column| column.primary_key)
        .collect();
    if !flagged.is_empty() {
        return flagged;
    }
    let Some(primary) = table
        .indexes
        .iter()
        .find(|index| index.kind == IndexKind::Primary)
    else {
        return Vec::new();
    };
    primary
        .parts
        .iter()
        .filter_map(|part| match part {
            IndexPart::Column { column_id, .. } => {
                table.columns.iter().find(|column| &column.id == column_id)
            }
            IndexPart::Expression { .. } => None,
        })
        .collect()
}

/// Whether these columns are the table's primary key or a unique key (a one-to-one link).
fn is_unique_key(table: &Table, column_ids: &[Id]) -> bool {
    let mut wanted: Vec<&str> = column_ids.iter().map(String::as_str).collect();
    wanted.sort_unstable();
    if let [only_id] = column_ids
        && let Some(column) = table.columns.iter().find(|column| &column.id == only_id)
        && (column.unique || (column.primary_key && primary_key_columns(table).len() == 1))
    {
        return true;
    }
    table.indexes.iter().any(|index| {
        if index.kind == IndexKind::Index {
            return false;
        }
        let mut index_column_ids: Vec<&str> = index
            .parts
            .iter()
            .filter_map(|part| match part {
                IndexPart::Column { column_id, .. } => Some(column_id.as_str()),
                IndexPart::Expression { .. } => None,
            })
            .collect();
        index_column_ids.sort_unstable();
        index_column_ids == wanted
    })
}

/// The import layout (IM-05.6): imported tables in input order on a near-square grid, each row
/// as tall as its tallest table. `import.apply` moves the whole block beside the existing
/// objects.
pub fn import_layout(tables: &[Table]) -> Layout {
    let per_row = ((tables.len() as f64).sqrt().ceil() as usize).max(1);
    let mut layout_tables = BTreeMap::new();
    let mut top = 0.0;
    for row in tables.chunks(per_row) {
        for (column, table) in row.iter().enumerate() {
            layout_tables.insert(
                table.id.clone(),
                TableLayout {
                    x: column as f64 * (DEFAULT_TABLE_WIDTH + LAYOUT_GAP),
                    y: top,
                    width: DEFAULT_TABLE_WIDTH,
                    collapsed: false,
                    locked: false,
                },
            );
        }
        let tallest = row
            .iter()
            .map(|table| table_height(table, false, ViewOptions::default()))
            .fold(f64::NEG_INFINITY, f64::max);
        top += tallest + LAYOUT_GAP;
    }
    Layout {
        tables: layout_tables,
        groups: BTreeMap::new(),
        notes: BTreeMap::new(),
        relationships: BTreeMap::new(),
    }
}
