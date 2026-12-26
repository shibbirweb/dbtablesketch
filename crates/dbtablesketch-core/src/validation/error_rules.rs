//! Errors: the document is inconsistent (06-data-model.md, Validation; `error-rules.ts` in the
//! TypeScript core).

use std::collections::{HashMap, HashSet};

use crate::document_lookup::{ObjectKind, collect_object_ids};
use crate::identity_columns::{has_identity_columns, identity_columns};
use crate::model::{ColumnType, Diagram, Id, IndexKind, IndexPart, RelationshipKind, Table};
use crate::schema_names::{has_schemas, schema_keys_by_id, shown_table_name};

use super::cascade_tree::{CascadeConflict, CascadeTree, refuses_cascade_paths};
use super::{Issue, Severity, ValidationRule, check_label, check_object_ids, checks_of, name_key};

/// Groups items by a key, keeping the order in which each key first appears (a JavaScript `Map`).
fn group_in_first_seen_order<'item, Item>(
    items: impl IntoIterator<Item = &'item Item>,
    key_of: impl Fn(&Item) -> String,
) -> Vec<Vec<&'item Item>>
where
    Item: 'item,
{
    let mut positions: HashMap<String, usize> = HashMap::new();
    let mut groups: Vec<Vec<&Item>> = Vec::new();
    for item in items {
        let key = key_of(item);
        if let Some(&position) = positions.get(&key) {
            groups[position].push(item);
        } else {
            positions.insert(key, groups.len());
            groups.push(vec![item]);
        }
    }
    groups
}

/// A reference to an id that does not exist, or to an object of another kind.
pub struct MissingReference;

impl ValidationRule for MissingReference {
    fn code(&self) -> &'static str {
        "missing_reference"
    }

    fn severity(&self) -> Severity {
        Severity::Error
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let ids = collect_object_ids(document);
        let is_kind = |id: &str, kind: ObjectKind| ids.get(id) == Some(&kind);
        let mut issues = Vec::new();
        // The ids start with the table the owner belongs to, when there is one, so the panel can
        // locate the issue and the table shows its badge.
        let mut report = |object_ids: Vec<Id>, missing_id: &str, what: String| {
            issues.push(Issue::new(
                self.code(),
                format!("{what} points to {missing_id}, which does not exist"),
                object_ids,
            ));
        };
        for named_enum in &document.schema.enums {
            if let Some(schema_id) = &named_enum.schema_id
                && !is_kind(schema_id, ObjectKind::Schema)
            {
                report(
                    vec![named_enum.id.clone()],
                    schema_id,
                    format!("Enum {}'s schema", named_enum.name),
                );
            }
        }
        for table in &document.schema.tables {
            if let Some(schema_id) = &table.schema_id
                && !is_kind(schema_id, ObjectKind::Schema)
            {
                report(
                    vec![table.id.clone()],
                    schema_id,
                    format!("Table {}'s schema", shown_table_name(document, table)),
                );
            }
            if let Some(group_id) = &table.group_id
                && !is_kind(group_id, ObjectKind::Group)
            {
                report(
                    vec![table.id.clone()],
                    group_id,
                    format!("Table {}'s group", shown_table_name(document, table)),
                );
            }
            let column_ids: HashSet<&str> = table
                .columns
                .iter()
                .map(|column| column.id.as_str())
                .collect();
            for column in &table.columns {
                if let ColumnType::NamedEnum { enum_id, .. } = &column.column_type
                    && !is_kind(enum_id, ObjectKind::Enum)
                {
                    report(
                        vec![table.id.clone(), column.id.clone()],
                        enum_id,
                        format!(
                            "Column {}.{}'s enum",
                            shown_table_name(document, table),
                            column.name
                        ),
                    );
                }
            }
            for index in &table.indexes {
                for part in &index.parts {
                    if let IndexPart::Column { column_id, .. } = part
                        && !column_ids.contains(column_id.as_str())
                    {
                        report(
                            vec![table.id.clone(), index.id.clone()],
                            column_id,
                            format!("An index of table {}", shown_table_name(document, table)),
                        );
                    }
                }
            }
            let record_columns = table.records.iter().flat_map(|records| &records.columns);
            for column_id in record_columns {
                if !column_ids.contains(column_id.as_str()) {
                    report(
                        vec![table.id.clone()],
                        column_id,
                        format!("Table {}'s records", shown_table_name(document, table)),
                    );
                }
            }
        }
        // Found once: a scan of every table for each relationship took most of validating a large
        // diagram, which every change waits for.
        let mut tables_by_id: HashMap<&Id, &Table> = HashMap::new();
        for table in &document.schema.tables {
            tables_by_id.entry(&table.id).or_insert(table);
        }
        for relationship in &document.schema.relationships {
            let mut relationship_ids = vec![relationship.id.clone()];
            for end in [&relationship.from, &relationship.to] {
                if is_kind(&end.table_id, ObjectKind::Table)
                    && !relationship_ids[1..].contains(&end.table_id)
                {
                    relationship_ids.push(end.table_id.clone());
                }
            }
            for end in [&relationship.from, &relationship.to] {
                let Some(table) = tables_by_id.get(&end.table_id) else {
                    report(
                        relationship_ids.clone(),
                        &end.table_id,
                        "A relationship".to_string(),
                    );
                    continue;
                };
                for column_id in &end.column_ids {
                    if !table.columns.iter().any(|column| column.id == *column_id) {
                        report(
                            relationship_ids.clone(),
                            column_id,
                            "A relationship".to_string(),
                        );
                    }
                }
            }
        }
        for note in &document.schema.notes {
            if let Some(group_id) = &note.group_id
                && !is_kind(group_id, ObjectKind::Group)
            {
                report(
                    vec![note.id.clone()],
                    group_id,
                    "A note's group".to_string(),
                );
            }
        }
        issues
    }
}

/// Two tables of one schema with the same name, ignoring case. A dialect without schemas writes the
/// names alone, so there every table counts (DB-09.4, DB-09.7).
pub struct DuplicateTableName;

impl ValidationRule for DuplicateTableName {
    fn code(&self) -> &'static str {
        "duplicate_table_name"
    }

    fn severity(&self) -> Severity {
        Severity::Error
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let schema_keys = schema_keys_by_id(document.dialect, &document.schema.schemas);
        let by_name = group_in_first_seen_order(&document.schema.tables, |table: &Table| {
            let schema_id = table.schema_id.as_deref();
            let schema_key =
                schema_id
                    .filter(|_| has_schemas(document.dialect))
                    .map_or("", |schema_id| {
                        let known_key = schema_keys.get(schema_id);
                        known_key.map_or(schema_id, String::as_str)
                    });
            format!("{schema_key}\u{0}{}", name_key(&table.name))
        });
        by_name
            .into_iter()
            .filter(|tables| tables.len() > 1)
            .map(|tables| {
                Issue::new(
                    self.code(),
                    format!(
                        "{} tables are named {}",
                        tables.len(),
                        shown_table_name(document, tables[0])
                    ),
                    tables.iter().map(|table| table.id.clone()).collect(),
                )
            })
            .collect()
    }
}

/// Two columns of one table with the same name, ignoring case.
pub struct DuplicateColumnName;

impl ValidationRule for DuplicateColumnName {
    fn code(&self) -> &'static str {
        "duplicate_column_name"
    }

    fn severity(&self) -> Severity {
        Severity::Error
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let mut issues = Vec::new();
        for table in &document.schema.tables {
            let by_name =
                group_in_first_seen_order(&table.columns, |column| name_key(&column.name));
            for columns in by_name.into_iter().filter(|columns| columns.len() > 1) {
                let mut object_ids = vec![table.id.clone()];
                object_ids.extend(columns.iter().map(|column| column.id.clone()));
                issues.push(Issue::new(
                    self.code(),
                    format!(
                        "Table {} has {} columns named {}",
                        shown_table_name(document, table),
                        columns.len(),
                        columns[0].name
                    ),
                    object_ids,
                ));
            }
        }
        issues
    }
}

/// A table that flags primary key columns and has a primary index too, or more than one of them.
pub struct MultiplePrimaryKeys;

impl ValidationRule for MultiplePrimaryKeys {
    fn code(&self) -> &'static str {
        "multiple_primary_keys"
    }

    fn severity(&self) -> Severity {
        Severity::Error
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        document
            .schema
            .tables
            .iter()
            .filter_map(|table| {
                let flagged = table
                    .columns
                    .iter()
                    .filter(|column| column.primary_key)
                    .map(|column| column.id.clone());
                let primary_indexes = table
                    .indexes
                    .iter()
                    .filter(|index| index.kind == IndexKind::Primary)
                    .map(|index| index.id.clone());
                let key_ids: Vec<Id> = flagged.chain(primary_indexes).collect();
                if key_ids.len() <= 1 {
                    return None;
                }
                let mut object_ids = vec![table.id.clone()];
                object_ids.extend(key_ids);
                Some(Issue::new(
                    self.code(),
                    format!(
                        "Table {} defines its primary key more than once",
                        shown_table_name(document, table)
                    ),
                    object_ids,
                ))
            })
            .collect()
    }
}

/// A table with more than one identity column, which SQL Server refuses (CO-07.4).
pub struct MultipleIdentityColumns;

impl ValidationRule for MultipleIdentityColumns {
    fn code(&self) -> &'static str {
        "multiple_identity_columns"
    }

    fn severity(&self) -> Severity {
        Severity::Error
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        if !has_identity_columns(document.dialect) {
            return Vec::new();
        }
        let mut issues = Vec::new();
        for table in &document.schema.tables {
            let mut object_ids = vec![table.id.clone()];
            object_ids.extend(identity_columns(table).map(|column| column.id.clone()));
            let column_count = object_ids.len() - 1;
            if column_count > 1 {
                issues.push(Issue::new(
                    self.code(),
                    format!(
                        "Table {} has {column_count} identity columns, which SQL Server refuses",
                        shown_table_name(document, table)
                    ),
                    object_ids,
                ));
            }
        }
        issues
    }
}

/// A relationship whose ends list a different number of columns.
pub struct RelationshipColumnCount;

impl ValidationRule for RelationshipColumnCount {
    fn code(&self) -> &'static str {
        "relationship_column_count"
    }

    fn severity(&self) -> Severity {
        Severity::Error
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let table_ids: HashSet<&str> = document
            .schema
            .tables
            .iter()
            .map(|table| table.id.as_str())
            .collect();
        document
            .schema
            .relationships
            .iter()
            .filter(|relationship| {
                relationship.from.column_ids.len() != relationship.to.column_ids.len()
            })
            .map(|relationship| {
                let mut object_ids = vec![relationship.id.clone()];
                if table_ids.contains(relationship.from.table_id.as_str()) {
                    object_ids.push(relationship.from.table_id.clone());
                }
                Issue::new(
                    self.code(),
                    format!(
                        "Relationship {} links {} columns to {}",
                        relationship.name.as_deref().unwrap_or(&relationship.id),
                        relationship.from.column_ids.len(),
                        relationship.to.column_ids.len()
                    ),
                    object_ids,
                )
            })
            .collect()
    }
}

/// Foreign keys the database refuses because their action would reach a table twice. They are
/// taken in document order, as a script creates them, so each problem is listed once, on the key
/// that closes it.
pub struct MultipleCascadePaths;

impl ValidationRule for MultipleCascadePaths {
    fn code(&self) -> &'static str {
        "multiple_cascade_paths"
    }

    fn severity(&self) -> Severity {
        Severity::Error
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        if !refuses_cascade_paths(document.dialect) {
            return Vec::new();
        }
        let tables = &document.schema.tables;
        let table_positions: HashMap<&str, usize> = tables
            .iter()
            .enumerate()
            .map(|(position, table)| (table.id.as_str(), position))
            .collect();
        let mut cascades = CascadeTree::new(tables.len());
        let mut issues = Vec::new();
        for relationship in &document.schema.relationships {
            let (Some(&referencing), Some(&referenced)) = (
                table_positions.get(relationship.from.table_id.as_str()),
                table_positions.get(relationship.to.table_id.as_str()),
            ) else {
                continue;
            };
            if relationship.kind == RelationshipKind::ManyToMany {
                continue;
            }
            let conflict = cascades.join(
                referenced,
                referencing,
                relationship.on_delete,
                relationship.on_update,
            );
            let Some(CascadeConflict {
                start,
                reached,
                is_circle,
            }) = conflict
            else {
                continue;
            };
            let start_name = shown_table_name(document, &tables[start]);
            let reached_name = shown_table_name(document, &tables[reached]);
            let problem = if !is_circle {
                format!("{reached_name} is reached from {start_name} by two cascading foreign keys")
            } else if start == reached {
                format!("{reached_name} is reached from itself by a cascading foreign key")
            } else {
                format!(
                    "{reached_name} and {start_name} reach each other by cascading foreign keys"
                )
            };
            issues.push(Issue::new(
                self.code(),
                format!("{problem}, which SQL Server refuses"),
                vec![relationship.id.clone(), relationship.from.table_id.clone()],
            ));
        }
        issues
    }
}

/// A check without an expression (CO-20.7).
pub struct EmptyCheck;

impl ValidationRule for EmptyCheck {
    fn code(&self) -> &'static str {
        "empty_check"
    }

    fn severity(&self) -> Severity {
        Severity::Error
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let mut issues = Vec::new();
        for table in &document.schema.tables {
            for (column_id, check) in checks_of(table) {
                if !check.expression.trim().is_empty() {
                    continue;
                }
                issues.push(Issue::new(
                    self.code(),
                    format!("{} has no expression", check_label(document, table, check)),
                    check_object_ids(table, column_id, check),
                ));
            }
        }
        issues
    }
}

/// Two checks of one table with the same name, ignoring case, its columns' checks among them
/// (CO-20.7).
pub struct DuplicateCheckName;

impl ValidationRule for DuplicateCheckName {
    fn code(&self) -> &'static str {
        "duplicate_check_name"
    }

    fn severity(&self) -> Severity {
        Severity::Error
    }

    fn check(&self, document: &Diagram) -> Vec<Issue> {
        let mut issues = Vec::new();
        for table in &document.schema.tables {
            let named_checks: Vec<(&str, &Id)> = checks_of(table)
                .filter_map(|(_, check)| Some((check.name.as_deref()?.trim(), &check.id)))
                .filter(|(name, _)| !name.is_empty())
                .collect();
            let by_name = group_in_first_seen_order(&named_checks, |(name, _)| name_key(name));
            for checks in by_name.into_iter().filter(|checks| checks.len() > 1) {
                let mut object_ids = vec![table.id.clone()];
                object_ids.extend(checks.iter().map(|(_, check_id)| (*check_id).clone()));
                issues.push(Issue::new(
                    self.code(),
                    format!(
                        "Table {} has {} checks named {}",
                        shown_table_name(document, table),
                        checks.len(),
                        checks[0].0
                    ),
                    object_ids,
                ));
            }
        }
        issues
    }
}
