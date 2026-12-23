//! The columns a foreign key joins (`foreign-key-columns.ts` in the TypeScript core), for a
//! referenced table in the input (`sql/schema_builder.rs`) and for one on the canvas
//! ([`super::links_to_diagram`], IM-13), so both follow the same rules and say the same in the
//! import log.

use super::ImportedForeignKey;
use crate::defaults::name_key;
use crate::model::{
    Column, Id, IndexKind, IndexPart, Relationship, RelationshipEnd, RelationshipKind, Table,
};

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

/// The log line of a statement that refers to a table nobody has.
pub fn missing_table_message(what: &str, schema_name: Option<&str>, table_name: &str) -> String {
    let written_name = match schema_name {
        Some(schema) if !schema.is_empty() => format!("{schema}.{table_name}"),
        _ => table_name.to_string(),
    };
    format!("{what} refers to table {written_name}, which is not defined; it was not imported")
}

/// The relationship a foreign key makes between two tables, or why it makes none. Its id is
/// empty: the caller gives it one.
pub fn relationship_between(
    from: &Table,
    target: &Table,
    foreign_key: &ImportedForeignKey,
) -> Result<Relationship, String> {
    let mut missing: Vec<&str> = foreign_key
        .missing_from_columns
        .iter()
        .map(String::as_str)
        .collect();
    let to_columns: Vec<&Column> = match &foreign_key.to_columns {
        Some(column_names) => column_names
            .iter()
            .filter_map(|column_name| {
                let column = find_column(target, column_name);
                if column.is_none() {
                    missing.push(column_name);
                }
                column
            })
            .collect(),
        None => primary_key_columns(target),
    };
    let between = format!("Foreign key from {} to {}", from.name, target.name);
    if !missing.is_empty() || to_columns.is_empty() {
        let listed = if missing.is_empty() {
            "no primary key".to_string()
        } else {
            missing.join(", ")
        };
        return Err(format!(
            "{between} names columns that do not exist ({listed}); it was not imported"
        ));
    }
    let from_column_ids = &foreign_key.from_column_ids;
    if from_column_ids.len() != to_columns.len() {
        return Err(format!(
            "{between} has {} columns on one side and {} on the other; it was not imported",
            from_column_ids.len(),
            to_columns.len()
        ));
    }
    Ok(Relationship {
        id: Id::new(),
        name: foreign_key.name.clone(),
        kind: if is_unique_key(from, from_column_ids) {
            RelationshipKind::OneToOne
        } else {
            RelationshipKind::ManyToOne
        },
        from: RelationshipEnd {
            table_id: from.id.clone(),
            column_ids: from_column_ids.clone(),
        },
        to: RelationshipEnd {
            table_id: target.id.clone(),
            column_ids: to_columns.iter().map(|column| column.id.clone()).collect(),
        },
        from_optional: from
            .columns
            .iter()
            .any(|column| column.nullable && from_column_ids.contains(&column.id)),
        to_optional: false,
        on_delete: foreign_key.on_delete,
        on_update: foreign_key.on_update,
        color: None,
        comment: String::new(),
    })
}
