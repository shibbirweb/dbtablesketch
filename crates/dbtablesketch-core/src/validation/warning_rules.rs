//! Warnings: valid, but probably a mistake (06-data-model.md, Validation; `warning-rules.ts` in
//! the TypeScript core). `unknown_type` reads the type catalog (CO-03.3).

use std::collections::{HashMap, HashSet};

use crate::column_type_text::column_type_text;
use crate::model::{
    Column, ColumnType, Diagram, Dialect, IndexKind, IndexPart, Relationship, RelationshipEnd,
    RelationshipKind, Table,
};
use crate::operations::check_expressions::unknown_column_names;
use crate::schema_names::{has_schemas, shown_table_name};
use crate::type_catalog::{
    TypeAttribute, find_catalog_type, is_known_type_name, sqlite_affinity, takes_any_type_name,
};

use super::{
    Issue, Severity, SuggestedLink, ValidationRule, check_label, check_object_ids, checks_of,
    name_key,
};

/// The longest identifier each dialect accepts; SQLite has no limit.
fn identifier_limit(dialect: Dialect) -> Option<usize> {
    match dialect {
        Dialect::Mysql | Dialect::Mariadb => Some(64),
        Dialect::Postgresql => Some(63),
        Dialect::Sqlserver => Some(128),
        Dialect::Sqlite => None,
    }
}

/// The name a relationship has in messages: its name, or its id when it has none.
fn relationship_label(relationship: &Relationship) -> &str {
    relationship.name.as_deref().unwrap_or(&relationship.id)
}

/// One end of a relationship with its table and columns found.
struct ResolvedEnd<'document> {
    table: &'document Table,
    columns: Vec<&'document Column>,
}

/// A relationship whose two ends both exist (`resolveEnds`).
struct ResolvedRelationship<'document> {
    relationship: &'document Relationship,
    from: ResolvedEnd<'document>,
    to: ResolvedEnd<'document>,
}

/// The relationships whose tables and columns all exist, with them found.
fn resolve_ends(document: &Diagram) -> Vec<ResolvedRelationship<'_>> {
    let tables: HashMap<&str, &Table> = document
        .schema
        .tables
        .iter()
        .map(|table| (table.id.as_str(), table))
        .collect();
    let resolve = |end: &RelationshipEnd| -> Option<ResolvedEnd<'_>> {
        let table = *tables.get(end.table_id.as_str())?;
        let columns = end
            .column_ids
            .iter()
            .map(|column_id| table.columns.iter().find(|column| column.id == *column_id))
            .collect::<Option<Vec<_>>>()?;
        Some(ResolvedEnd { table, columns })
    };
    document
        .schema
        .relationships
        .iter()
        .filter_map(|relationship| {
            Some(ResolvedRelationship {
                relationship,
                from: resolve(&relationship.from)?,
                to: resolve(&relationship.to)?,
            })
        })
        .collect()
}

/// A table with no primary key column and no primary index.
pub struct TableWithoutPrimaryKey;

impl ValidationRule for TableWithoutPrimaryKey {
    fn code(&self) -> &'static str {
        "table_without_primary_key"
    }

    fn severity(&self) -> Severity {
        Severity::Warning
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        document
            .schema
            .tables
            .iter()
            .filter(|table| {
                !table.columns.iter().any(|column| column.primary_key)
                    && !table
                        .indexes
                        .iter()
                        .any(|index| index.kind == IndexKind::Primary)
            })
            .map(|table| {
                Issue::new(
                    self.code(),
                    format!("{} has no primary key", shown_table_name(document, table)),
                    vec![table.id.clone()],
                )
            })
            .collect()
    }
}

/// The type a column means, for comparing a foreign key with its target: the catalog's name for
/// a name or an alias (`int` is PostgreSQL's `integer`), the name itself for a custom type, the
/// affinity in a dialect that takes any type name (SQLite), a named enum by its id, each with its
/// array dimensions (`canonicalTypeName`).
fn canonical_type_name(dialect: Dialect, column: &Column) -> String {
    let (name, array_dimensions) = match &column.column_type {
        ColumnType::NamedEnum {
            enum_id,
            array_dims,
        } => (format!("enum:{enum_id}"), *array_dims),
        ColumnType::Named {
            name, array_dims, ..
        } => (compared_type_name(dialect, name), *array_dims),
    };
    format!("{name}{}", "[]".repeat(array_dimensions as usize))
}

fn compared_type_name(dialect: Dialect, type_name: &str) -> String {
    if takes_any_type_name(dialect) {
        return sqlite_affinity(type_name).name().to_string();
    }
    find_catalog_type(dialect, type_name)
        .map_or_else(|| name_key(type_name), |found| found.name.to_string())
}

/// A foreign key column whose type differs from the column it points at.
pub struct ForeignKeyTypeMismatch;

impl ValidationRule for ForeignKeyTypeMismatch {
    fn code(&self) -> &'static str {
        "foreign_key_type_mismatch"
    }

    fn severity(&self) -> Severity {
        Severity::Warning
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let mut issues = Vec::new();
        for ResolvedRelationship {
            relationship,
            from,
            to,
        } in resolve_ends(document)
        {
            for (position, column) in from.columns.iter().enumerate() {
                let Some(target) = to.columns.get(position) else {
                    continue;
                };
                if canonical_type_name(document.dialect, column)
                    == canonical_type_name(document.dialect, target)
                {
                    continue;
                }
                issues.push(Issue::new(
                    self.code(),
                    format!(
                        "{}.{} and {}.{} have different types",
                        shown_table_name(document, from.table),
                        column.name,
                        shown_table_name(document, to.table),
                        target.name
                    ),
                    vec![
                        relationship.id.clone(),
                        from.table.id.clone(),
                        column.id.clone(),
                        target.id.clone(),
                    ],
                ));
            }
        }
        issues
    }
}

/// Whether the columns are a primary key or unique: one flagged column, or an index other than a
/// plain one over exactly these columns (`isUniqueKey`).
fn is_unique_key(table: &Table, columns: &[&Column]) -> bool {
    if let [column] = columns
        && (column.primary_key || column.unique)
    {
        return true;
    }
    let wanted: HashSet<&str> = columns.iter().map(|column| column.id.as_str()).collect();
    table.indexes.iter().any(|index| {
        index.kind != IndexKind::Index
            && index.parts.len() == wanted.len()
            && index.parts.iter().all(|part| match part {
                IndexPart::Column { column_id, .. } => wanted.contains(column_id.as_str()),
                IndexPart::Expression { .. } => false,
            })
    })
}

/// A relationship that points at columns that are not a primary key or unique.
pub struct RelationshipTargetNotUnique;

impl ValidationRule for RelationshipTargetNotUnique {
    fn code(&self) -> &'static str {
        "relationship_target_not_unique"
    }

    fn severity(&self) -> Severity {
        Severity::Warning
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        resolve_ends(document)
            .into_iter()
            .filter(|resolved| {
                resolved.relationship.kind != RelationshipKind::ManyToMany
                    && !is_unique_key(resolved.to.table, &resolved.to.columns)
            })
            .map(|ResolvedRelationship { relationship, to, .. }| {
                let mut object_ids = vec![relationship.id.clone(), to.table.id.clone()];
                object_ids.extend(to.columns.iter().map(|column| column.id.clone()));
                Issue::new(
                    self.code(),
                    format!(
                        "Relationship {} points to columns of {} that are not a primary key or unique",
                        relationship_label(relationship),
                        shown_table_name(document, to.table)
                    ),
                    object_ids,
                )
            })
            .collect()
    }
}

/// A relationship whose `from_optional` disagrees with whether its foreign key is nullable.
pub struct OptionalMismatch;

impl ValidationRule for OptionalMismatch {
    fn code(&self) -> &'static str {
        "optional_mismatch"
    }

    fn severity(&self) -> Severity {
        Severity::Warning
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        resolve_ends(document)
            .into_iter()
            .filter_map(|ResolvedRelationship { relationship, from, .. }| {
                let is_nullable = from.columns.iter().any(|column| column.nullable);
                if relationship.kind == RelationshipKind::ManyToMany
                    || is_nullable == relationship.from_optional
                {
                    return None;
                }
                let label = relationship_label(relationship);
                let message = if relationship.from_optional {
                    format!(
                        "Relationship {label} is optional, but its foreign key in {} is not nullable",
                        shown_table_name(document, from.table)
                    )
                } else {
                    format!(
                        "Relationship {label} is required, but its foreign key in {} is nullable",
                        shown_table_name(document, from.table)
                    )
                };
                // No table yet: the online shop's products would get a badge the design preview
                // does not draw, which changes its selected header (CV-19.4).
                let mut object_ids = vec![relationship.id.clone()];
                object_ids.extend(from.columns.iter().map(|column| column.id.clone()));
                Some(Issue::new(self.code(), message, object_ids))
            })
            .collect()
    }
}

/// An index name longer than the dialect accepts.
pub struct IndexNameTooLong;

impl ValidationRule for IndexNameTooLong {
    fn code(&self) -> &'static str {
        "index_name_too_long"
    }

    fn severity(&self) -> Severity {
        Severity::Warning
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let Some(limit) = identifier_limit(document.dialect) else {
            return Vec::new();
        };
        let mut issues = Vec::new();
        for table in &document.schema.tables {
            for index in &table.indexes {
                // JavaScript counts a name's length in UTF-16 code units.
                let Some(name) = index
                    .name
                    .as_deref()
                    .filter(|name| name.encode_utf16().count() > limit)
                else {
                    continue;
                };
                issues.push(Issue::new(
                    self.code(),
                    format!(
                        "Index {name} in table {} is longer than {limit} characters",
                        shown_table_name(document, table)
                    ),
                    vec![table.id.clone(), index.id.clone()],
                ));
            }
        }
        issues
    }
}

/// A column type the dialect's catalog does not know, kept as a custom type and worded as the
/// design preview's custom type issue. Named enums are always known.
pub struct UnknownType;

impl ValidationRule for UnknownType {
    fn code(&self) -> &'static str {
        "unknown_type"
    }

    fn severity(&self) -> Severity {
        Severity::Warning
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let no_enum_names = HashMap::new();
        let mut issues = Vec::new();
        for table in &document.schema.tables {
            for column in &table.columns {
                let ColumnType::Named { name, .. } = &column.column_type else {
                    continue;
                };
                if is_known_type_name(document.dialect, name) {
                    continue;
                }
                issues.push(Issue::new(
                    self.code(),
                    format!(
                        "{}.{} uses {}, which is not a {} type; it is kept as a custom type",
                        shown_table_name(document, table),
                        column.name,
                        column_type_text(&column.column_type, &no_enum_names),
                        document.dialect.display_name()
                    ),
                    vec![table.id.clone(), column.id.clone()],
                ));
            }
        }
        issues
    }
}

/// How many values a column chooses from, or `None` for a column that takes none: a named enum's
/// values, or the column's own (MySQL `enum` and `set`, which the catalog marks as taking values).
fn column_enum_value_count(document: &Diagram, column_type: &ColumnType) -> Option<usize> {
    match column_type {
        ColumnType::NamedEnum { enum_id, .. } => document
            .schema
            .enums
            .iter()
            .find(|candidate| candidate.id == *enum_id)
            .map(|named_enum| named_enum.values.len()),
        ColumnType::Named {
            values: Some(values),
            ..
        } => Some(values.len()),
        ColumnType::Named { name, .. } => find_catalog_type(document.dialect, name)
            .filter(|found| found.is_supported(TypeAttribute::Values))
            .map(|_| 0),
    }
}

/// A column whose enum has no values yet (CO-09.6), worded as the design preview words it.
pub struct EnumWithoutValues;

impl ValidationRule for EnumWithoutValues {
    fn code(&self) -> &'static str {
        "enum_without_values"
    }

    fn severity(&self) -> Severity {
        Severity::Warning
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let mut issues = Vec::new();
        for table in &document.schema.tables {
            for column in &table.columns {
                if column_enum_value_count(document, &column.column_type) != Some(0) {
                    continue;
                }
                let mut object_ids = vec![table.id.clone(), column.id.clone()];
                if let ColumnType::NamedEnum { enum_id, .. } = &column.column_type {
                    object_ids.push(enum_id.clone());
                }
                issues.push(Issue::new(
                    self.code(),
                    format!(
                        "{}.{} is an enum with no values yet",
                        shown_table_name(document, table),
                        column.name
                    ),
                    object_ids,
                ));
            }
        }
        issues
    }
}

/// A primary key column as the design preview's key type reads it (`keyTypeOf`): flagged, or any
/// part of the table's primary index, so each column of a composite primary key counts.
fn is_primary_key_column(table: &Table, column: &Column) -> bool {
    column.primary_key
        || table.indexes.iter().any(|index| {
            index.kind == IndexKind::Primary
                && index.parts.iter().any(|part| {
                    matches!(part, IndexPart::Column { column_id, .. } if *column_id == column.id)
                })
        })
}

/// A primary key, a unique column or the only column of a unique index (the preview's key type).
fn is_unique_column(table: &Table, column: &Column) -> bool {
    is_primary_key_column(table, column)
        || column.unique
        || table.indexes.iter().any(|index| {
            index.kind == IndexKind::Unique
                && matches!(
                    index.parts.as_slice(),
                    [IndexPart::Column { column_id, .. }] if *column_id == column.id
                )
        })
}

/// Every column that is the `from` end of a relationship: the diagram's foreign key columns.
fn foreign_key_column_ids(document: &Diagram) -> HashSet<&str> {
    document
        .schema
        .relationships
        .iter()
        .flat_map(|relationship| &relationship.from.column_ids)
        .map(String::as_str)
        .collect()
}

/// The `<name>` of a `<name>_id` column, as JavaScript's `/^(.+)_id$/` reads it: at least one
/// character, none of them a line break.
fn id_column_base_name(column_name: &str) -> Option<&str> {
    column_name.strip_suffix("_id").filter(|base_name| {
        !base_name.is_empty()
            && !base_name
                .chars()
                .any(|character| matches!(character, '\n' | '\r' | '\u{2028}' | '\u{2029}'))
    })
}

/// The key column a `<name>_id` column most likely points at, as the design preview finds it
/// (`suggestedLinkTarget`): the primary key of the first other table named `<name>`, `<name>s`,
/// `<name>es` or `<name>` with a final `y` as `ies`, or of the same table for `parent_id`.
fn suggested_link_target<'document>(
    document: &'document Diagram,
    table: &'document Table,
    column: &Column,
    linked_column_ids: &HashSet<&str>,
) -> Option<(&'document Table, &'document Column)> {
    let base_name = id_column_base_name(&column.name)?;
    if is_primary_key_column(table, column) || linked_column_ids.contains(column.id.as_str()) {
        return None;
    }
    let with_ies = match base_name.strip_suffix('y') {
        Some(stem) => format!("{stem}ies"),
        None => base_name.to_string(),
    };
    let candidate_names = [
        base_name.to_string(),
        format!("{base_name}s"),
        format!("{base_name}es"),
        with_ies,
    ];
    // `parent_id` is the usual self-reference (a tree of categories, comments, ...).
    let target_table = if base_name == "parent" {
        table
    } else {
        document.schema.tables.iter().find(|candidate| {
            candidate.id != table.id && candidate_names.contains(&candidate.name)
        })?
    };
    let target_column = target_table
        .columns
        .iter()
        .find(|candidate| is_primary_key_column(target_table, candidate))?;
    Some((target_table, target_column))
}

/// A `<name>_id` column with no relationship whose target the preview would link it to
/// (EX-12.4).
pub struct IdColumnWithoutRelationship;

impl ValidationRule for IdColumnWithoutRelationship {
    fn code(&self) -> &'static str {
        "id_column_without_relationship"
    }

    fn severity(&self) -> Severity {
        Severity::Warning
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let linked_column_ids = foreign_key_column_ids(document);
        let mut issues = Vec::new();
        for table in &document.schema.tables {
            for column in &table.columns {
                let Some((target_table, target_column)) =
                    suggested_link_target(document, table, column, &linked_column_ids)
                else {
                    continue;
                };
                issues.push(Issue {
                    suggested_link: Some(SuggestedLink {
                        table_id: target_table.id.clone(),
                        column_id: target_column.id.clone(),
                    }),
                    ..Issue::new(
                        self.code(),
                        format!(
                            "{}.{} looks like a foreign key but has no relationship",
                            shown_table_name(document, table),
                            column.name
                        ),
                        vec![table.id.clone(), column.id.clone()],
                    )
                });
            }
        }
        issues
    }
}

/// A column is indexed when it is a primary key, unique, or the first part of an index.
fn is_indexed(table: &Table, column: &Column) -> bool {
    is_unique_column(table, column)
        || table.indexes.iter().any(|index| {
            matches!(
                index.parts.first(),
                Some(IndexPart::Column { column_id, .. }) if *column_id == column.id
            )
        })
}

/// A foreign key column that no index starts with, listed once per column (EX-12.4).
pub struct ForeignKeyWithoutIndex;

impl ValidationRule for ForeignKeyWithoutIndex {
    fn code(&self) -> &'static str {
        "foreign_key_without_index"
    }

    fn severity(&self) -> Severity {
        Severity::Warning
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let linked_column_ids = foreign_key_column_ids(document);
        let mut issues = Vec::new();
        for table in &document.schema.tables {
            for column in &table.columns {
                if !linked_column_ids.contains(column.id.as_str()) || is_indexed(table, column) {
                    continue;
                }
                issues.push(Issue::new(
                    self.code(),
                    format!(
                        "{}.{} is a foreign key without an index",
                        shown_table_name(document, table),
                        column.name
                    ),
                    vec![table.id.clone(), column.id.clone()],
                ));
            }
        }
        issues
    }
}

/// A one-to-one relationship whose `from` column is neither a primary key nor unique, as the
/// design preview checks it: by the column's key type, so a unique index of that column alone
/// counts and one of several columns does not (EX-12.4).
pub struct OneToOneNotUnique;

impl ValidationRule for OneToOneNotUnique {
    fn code(&self) -> &'static str {
        "one_to_one_not_unique"
    }

    fn severity(&self) -> Severity {
        Severity::Warning
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        resolve_ends(document)
            .into_iter()
            .filter_map(
                |ResolvedRelationship {
                     relationship, from, ..
                 }| {
                    let column = from.columns.first()?;
                    if relationship.kind != RelationshipKind::OneToOne
                        || is_unique_column(from.table, column)
                    {
                        return None;
                    }
                    Some(Issue::new(
                        self.code(),
                        format!(
                            "{}.{} is one-to-one but not unique",
                            shown_table_name(document, from.table),
                            column.name
                        ),
                        vec![
                            from.table.id.clone(),
                            column.id.clone(),
                            relationship.id.clone(),
                        ],
                    ))
                },
            )
            .collect()
    }
}

/// A check that names a column its table does not have, on the table or on one of its columns,
/// listed once per name (CO-20.6).
/// Only a name where nothing but a column can stand is listed.
pub struct CheckUnknownColumn;

impl ValidationRule for CheckUnknownColumn {
    fn code(&self) -> &'static str {
        "check_unknown_column"
    }

    fn severity(&self) -> Severity {
        Severity::Warning
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let mut issues = Vec::new();
        for table in &document.schema.tables {
            for (column_id, check) in checks_of(table) {
                for name in unknown_column_names(document.dialect, table, &check.expression) {
                    issues.push(Issue::new(
                        self.code(),
                        format!(
                            "{} names {name}, which is no column of the table",
                            check_label(document, table, check)
                        ),
                        check_object_ids(table, column_id, check),
                    ));
                }
            }
        }
        issues
    }
}

/// A table in a schema of a dialect that has none: the file keeps the schema, the export writes the
/// table's name alone (DB-09.7).
pub struct SchemaNotExported;

impl ValidationRule for SchemaNotExported {
    fn code(&self) -> &'static str {
        "schema_not_exported"
    }

    fn severity(&self) -> Severity {
        Severity::Warning
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        if has_schemas(document.dialect) {
            return Vec::new();
        }
        let schemas = &document.schema.schemas;
        let tables = document.schema.tables.iter();
        tables
            .filter_map(|table| {
                let schema_id = table.schema_id.as_ref()?;
                let namespace = schemas.iter().find(|found| found.id == *schema_id)?;
                Some(Issue::new(
                    self.code(),
                    format!(
                        "{} is in the schema {}, which {} does not have; it is exported without it",
                        table.name,
                        namespace.name,
                        document.dialect.display_name()
                    ),
                    vec![table.id.clone()],
                ))
            })
            .collect()
    }
}
