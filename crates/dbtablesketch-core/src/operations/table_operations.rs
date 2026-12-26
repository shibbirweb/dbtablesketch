//! Table operations (`table-operations.ts` in the TypeScript core). Deleting a table removes its
//! relationships and layout entries (`09-core-interface.md`, Operations).

use std::collections::{HashMap, HashSet};

use serde_json::{Map, Value, json};

use super::delete_objects::delete_table;
use super::{Operation, OperationContext};
use crate::defaults::{DEFAULT_TABLE_WIDTH, build_table, name_key};
use crate::document_lookup::{
    ids_in_table, owned_ids, require_enum_reference, require_group_reference,
    require_schema_reference, require_table, require_unused_ids,
};
use crate::field_checks::{
    TABLE_FIELD_CHECKS, is_finite_number, is_non_empty_text, with_field_changes,
};
use crate::identity_columns::complete_identity;
use crate::model::{Diagram, Id, IndexPart, Table, TableLayout};
use crate::protocol::{CoreFailure, ErrorCode, next_table_color};

/// A duplicate without a position lands this far right of and below its source.
const DUPLICATE_OFFSET: f64 = 40.0;

fn tables(document: &mut Diagram) -> &mut Vec<Table> {
    &mut document.schema.tables
}

fn table_layouts(document: &mut Diagram) -> &mut std::collections::BTreeMap<Id, TableLayout> {
    &mut document.layout.tables
}

/// The name itself when free in its schema, otherwise `<name>_copy`, `<name>_copy_2`, ...
/// (SE-03.1).
pub fn unique_table_name(document: &Diagram, schema_id: Option<&str>, name: &str) -> String {
    TakenNames::in_schema(document, schema_id).unique_name(schema_id, name)
}

/// The names of one kind of object taken in each schema (by `name_key`), for naming many new
/// ones: a paste of hundreds of tables found the taken names again for each one. Add each new
/// object's name. Groups have no schema.
#[derive(Debug, Default)]
pub struct TakenNames {
    by_schema: HashMap<Option<String>, HashSet<String>>,
}

impl TakenNames {
    /// The table names taken in every schema of `document`.
    pub fn of(document: &Diagram) -> Self {
        let mut taken_names = Self::default();
        for table in &document.schema.tables {
            taken_names.add(table.schema_id.as_deref(), &table.name);
        }
        taken_names
    }

    /// The table names taken in one schema of `document` (enough for one name).
    fn in_schema(document: &Diagram, schema_id: Option<&str>) -> Self {
        let mut taken_names = Self::default();
        for table in &document.schema.tables {
            if table.schema_id.as_deref() == schema_id {
                taken_names.add(schema_id, &table.name);
            }
        }
        taken_names
    }

    /// Marks `name` as taken in `schema_id`.
    pub fn add(&mut self, schema_id: Option<&str>, name: &str) {
        self.by_schema
            .entry(schema_id.map(str::to_string))
            .or_default()
            .insert(name_key(name));
    }

    fn is_taken(&self, schema_id: Option<&str>, candidate: &str) -> bool {
        self.by_schema
            .get(&schema_id.map(str::to_string))
            .is_some_and(|taken| taken.contains(&name_key(candidate)))
    }

    /// `name`, or `<name>_copy`, `<name>_copy_2`, ... when it is taken.
    pub fn unique_name(&self, schema_id: Option<&str>, name: &str) -> String {
        if !self.is_taken(schema_id, name) {
            return name.to_string();
        }
        (1..)
            .map(|attempt| {
                if attempt == 1 {
                    format!("{name}_copy")
                } else {
                    format!("{name}_copy_{attempt}")
                }
            })
            .find(|candidate| !self.is_taken(schema_id, candidate))
            .expect("an unused copy name is always found")
    }

    /// Always a copy's name: `<name>_copy`, then `<name>_copy_2`, ... (SE-03.1, a paste in the
    /// editor; `copyTableName`).
    pub fn copy_name(&self, schema_id: Option<&str>, name: &str) -> String {
        let copy_name = format!("{name}_copy");
        if !self.is_taken(schema_id, &copy_name) {
            return copy_name;
        }
        (2..)
            .map(|attempt| format!("{name}_copy_{attempt}"))
            .find(|candidate| !self.is_taken(schema_id, candidate))
            .expect("an unused copy name is always found")
    }
}

/// A position from an operation, or `None` when it is left out; anything but finite `x` and `y`
/// fails with `invalid_op`.
pub fn require_position(
    value: Option<&Value>,
    place: &str,
) -> Result<Option<(f64, f64)>, CoreFailure> {
    let Some(value) = value else {
        return Ok(None);
    };
    match (value.get("x"), value.get("y")) {
        (Some(x), Some(y)) if value.is_object() && is_finite_number(x) && is_finite_number(y) => {
            Ok(Some((x.as_f64().unwrap_or(0.0), y.as_f64().unwrap_or(0.0))))
        }
        _ => Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            format!("{place}: position needs finite x and y"),
        )),
    }
}

/// Index parts and records of a new table may only name the table's own columns.
fn require_own_column_references(table: &Table, place: &str) -> Result<(), CoreFailure> {
    let column_ids: HashSet<&str> = table
        .columns
        .iter()
        .map(|column| column.id.as_str())
        .collect();
    let unknown_column = |message: String, column_id: &str| {
        CoreFailure::with_details(
            ErrorCode::InvalidOp,
            message,
            Map::from_iter([("id".to_string(), json!(column_id))]),
        )
    };
    for index in &table.indexes {
        for part in &index.parts {
            if let IndexPart::Column { column_id, .. } = part
                && !column_ids.contains(column_id.as_str())
            {
                return Err(unknown_column(
                    format!(
                        "{place}: index {} names a column the table does not have",
                        index.id
                    ),
                    column_id,
                ));
            }
        }
    }
    let record_columns = table.records.iter().flat_map(|records| &records.columns);
    for column_id in record_columns {
        if !column_ids.contains(column_id.as_str()) {
            return Err(unknown_column(
                format!("{place}: records name a column the table does not have"),
                column_id,
            ));
        }
    }
    Ok(())
}

fn require_table_references(
    document: &Diagram,
    table: &Table,
    place: &str,
) -> Result<(), CoreFailure> {
    require_schema_reference(document, table.schema_id.as_deref())?;
    require_group_reference(document, table.group_id.as_deref())?;
    for column in &table.columns {
        require_enum_reference(document, column)?;
    }
    require_own_column_references(table, place)
}

/// Inserts a new table at the end with its layout entry and reports what it touched.
fn insert_table(context: &mut OperationContext<'_>, table: Table, layout: TableLayout) {
    let touched = owned_ids(ids_in_table(&table));
    let group_id = table.group_id.clone();
    let table_id = table.id.clone();
    let end = context.document.schema.tables.len();
    context
        .recorder
        .insert_at(context.document, tables, end, table);
    context
        .recorder
        .set_entry(context.document, table_layouts, table_id, layout);
    context.change.touch(touched.iter().map(String::as_str));
    context.change.touch(group_id.as_deref());
    context.change.mark_schema_changed();
}

/// `table.add { table, position? }`.
pub struct TableAdd;

impl Operation for TableAdd {
    fn name(&self) -> &'static str {
        "table.add"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let given = operation.get("table");
        let mut table = build_table(given, "table.add", &document.settings.default_column_type)?;
        for column in &mut table.columns {
            complete_identity(column, document.dialect);
        }
        // A new table without a color takes the diagram's default table color (TB-04.3, DM-05).
        if !given.is_some_and(|given| given.get("color").is_some()) {
            let default_color = &document.settings.default_table_color;
            table.color = Some(if default_color == "auto" {
                let existing = document.schema.tables.iter();
                next_table_color(existing.map(|table| table.color.as_deref())).to_string()
            } else {
                default_color.clone()
            });
        }
        let (x, y) =
            require_position(operation.get("position"), "table.add")?.unwrap_or((0.0, 0.0));
        require_unused_ids(document, ids_in_table(&table))?;
        require_table_references(document, &table, "table.add")?;
        let layout = TableLayout {
            x,
            y,
            width: DEFAULT_TABLE_WIDTH,
            collapsed: false,
            locked: false,
        };
        insert_table(context, table, layout);
        Ok(())
    }
}

/// `table.update { id, set }` (name, comment, color, alias, schema).
pub struct TableUpdate;

impl Operation for TableUpdate {
    fn name(&self) -> &'static str {
        "table.update"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let table_position = require_table(document, operation.get("id"))?;
        let updated = with_field_changes(
            &document.schema.tables[table_position],
            operation.get("set"),
            &TABLE_FIELD_CHECKS,
            "table.update",
        )?;
        require_schema_reference(document, updated.schema_id.as_deref())?;
        let table_id = updated.id.clone();
        context.recorder.replace(
            context.document,
            move |document| &mut document.schema.tables[table_position],
            updated,
        );
        context.change.touch([table_id.as_str()]);
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `table.duplicate { id, new_id, id_map, position? }`: a copy with new ids, named like a
/// paste, in the same schema and group, 40 right and below its source unless placed.
/// Relationships are not copied.
pub struct TableDuplicate;

impl Operation for TableDuplicate {
    fn name(&self) -> &'static str {
        "table.duplicate"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let source_position = require_table(document, operation.get("id"))?;
        let source = &document.schema.tables[source_position];
        let Some(id_map) = operation.get("id_map").and_then(Value::as_object) else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                "table.duplicate needs id_map from every column, index and check id to a new id",
            ));
        };
        let new_id_for = |old_id: &str| -> Result<Id, CoreFailure> {
            match id_map.get(old_id) {
                Some(new_id) if is_non_empty_text(new_id) => {
                    Ok(new_id.as_str().unwrap_or_default().to_string())
                }
                _ => Err(CoreFailure::with_details(
                    ErrorCode::InvalidOp,
                    format!("table.duplicate: id_map has no new id for {old_id}"),
                    Map::from_iter([("id".to_string(), json!(old_id))]),
                )),
            }
        };
        let Some(new_table_id) = operation
            .get("new_id")
            .filter(|new_id| is_non_empty_text(new_id))
            .and_then(Value::as_str)
        else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                "table.duplicate needs new_id",
            ));
        };
        let mut copy = source.clone();
        copy.id = new_table_id.to_string();
        copy.name = unique_table_name(document, source.schema_id.as_deref(), &source.name);
        for column in &mut copy.columns {
            column.id = new_id_for(&column.id)?;
            for check in &mut column.checks {
                check.id = new_id_for(&check.id)?;
            }
        }
        for index in &mut copy.indexes {
            index.id = new_id_for(&index.id)?;
            for part in &mut index.parts {
                if let IndexPart::Column { column_id, .. } = part {
                    *column_id = new_id_for(column_id)?;
                }
            }
        }
        for check in &mut copy.checks {
            check.id = new_id_for(&check.id)?;
        }
        if let Some(records) = &mut copy.records {
            for column_id in &mut records.columns {
                *column_id = new_id_for(column_id)?;
            }
        }
        require_unused_ids(document, ids_in_table(&copy))?;
        let source_layout =
            document
                .layout
                .tables
                .get(&source.id)
                .cloned()
                .unwrap_or(TableLayout {
                    x: 0.0,
                    y: 0.0,
                    width: DEFAULT_TABLE_WIDTH,
                    collapsed: false,
                    locked: false,
                });
        let (x, y) = require_position(operation.get("position"), "table.duplicate")?.unwrap_or((
            source_layout.x + DUPLICATE_OFFSET,
            source_layout.y + DUPLICATE_OFFSET,
        ));
        // A copy is never locked (TB-14.1), whatever its source.
        let layout = TableLayout {
            x,
            y,
            locked: false,
            ..source_layout
        };
        insert_table(context, copy, layout);
        Ok(())
    }
}

/// `table.delete { id }`, with its relationships and layout.
pub struct TableDelete;

impl Operation for TableDelete {
    fn name(&self) -> &'static str {
        "table.delete"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let table_position = require_table(context.document, operation.get("id"))?;
        delete_table(context, table_position);
        Ok(())
    }
}
