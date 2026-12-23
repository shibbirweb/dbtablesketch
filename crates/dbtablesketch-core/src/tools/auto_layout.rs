//! Reset all positions (`layout.auto`, CV-05.2): the operations that move every table and note to
//! the tidy layout by relationships and put every line back on its automatic route
//! (`ts-core/auto-layout.ts`). The layout is the design preview's (`tidy_layout`); this file reads
//! the document into it and turns its answer into operations. Table heights are the light
//! index's, with the session's view options (comments shown or not).

use serde_json::{Value, json};

use super::tidy_layout::{
    LayoutInput, LayoutNote, LayoutRelationship, LayoutTable, Point, javascript_round, tidy_layout,
};
use crate::defaults::DEFAULT_TABLE_WIDTH;
use crate::geometry::{DEFAULT_NOTE_SIZE, ViewOptions, table_height};
use crate::model::{Diagram, Id, Layout, SchemaSection};

/// A place the tidy layout gives an object.
pub struct ObjectPosition<'schema> {
    /// The table's or note's id.
    pub id: &'schema Id,
    /// Left edge.
    pub x: f64,
    /// Top edge.
    pub y: f64,
}

/// Where the tidy layout puts every table that is not locked (TB-14.1) and every note, rounded
/// to `snap_step` (whole units when `None`). Empty without tables. An import is laid out by it
/// too (CV-06.3).
pub fn tidy_positions<'schema>(
    schema: &'schema SchemaSection,
    layout: &Layout,
    view: ViewOptions,
    snap_step: Option<f64>,
) -> Vec<ObjectPosition<'schema>> {
    if schema.tables.is_empty() {
        return Vec::new();
    }
    let tables: Vec<LayoutTable> = schema
        .tables
        .iter()
        .map(|table| {
            let table_layout = layout.tables.get(&table.id);
            LayoutTable {
                id: table.id.clone(),
                x: table_layout.map_or(0.0, |entry| entry.x),
                y: table_layout.map_or(0.0, |entry| entry.y),
                width: table_layout.map_or(DEFAULT_TABLE_WIDTH, |entry| entry.width),
                group_id: table.group_id.clone(),
                height: table_height(
                    table,
                    table_layout.is_some_and(|entry| entry.collapsed),
                    view,
                ),
                is_locked: table_layout.is_some_and(|entry| entry.locked),
            }
        })
        .collect();
    let notes: Vec<LayoutNote> = schema
        .notes
        .iter()
        .map(|note| {
            let note_layout = layout.notes.get(&note.id);
            LayoutNote {
                id: note.id.clone(),
                x: note_layout.map_or(0.0, |entry| entry.x),
                y: note_layout.map_or(0.0, |entry| entry.y),
                width: note_layout.map_or(DEFAULT_NOTE_SIZE.0, |entry| entry.width),
                height: note_layout.map_or(DEFAULT_NOTE_SIZE.1, |entry| entry.height),
            }
        })
        .collect();
    let snap = |position: f64| match snap_step {
        Some(step) if step != 0.0 && !step.is_nan() => javascript_round(position / step) * step,
        _ => javascript_round(position),
    };
    let tidied = tidy_layout(&LayoutInput {
        tables,
        relationships: schema
            .relationships
            .iter()
            .map(|relationship| LayoutRelationship {
                from_table_id: relationship.from.table_id.clone(),
                to_table_id: relationship.to.table_id.clone(),
            })
            .collect(),
        group_ids: schema.groups.iter().map(|group| group.id.clone()).collect(),
        notes,
        snap: &snap,
    });

    let position_at = |id: &'schema Id, position: &Point| ObjectPosition {
        id,
        x: javascript_round(position.x),
        y: javascript_round(position.y),
    };
    let mut positions = Vec::new();
    for table in &schema.tables {
        let is_locked = layout
            .tables
            .get(&table.id)
            .is_some_and(|entry| entry.locked);
        if let Some(position) = tidied.table_positions.get(&table.id)
            && !is_locked
        {
            positions.push(position_at(&table.id, position));
        }
    }
    for note in &schema.notes {
        if let Some(position) = tidied.note_positions.get(&note.id) {
            positions.push(position_at(&note.id, position));
        }
    }
    positions
}

/// Moves every table and note to its place in the tidy layout and resets every line with a bend
/// or a route, as the preview's `resetAllPositions` does. Empty for a diagram with no tables.
pub fn auto_layout_operations(
    document: &Diagram,
    view: ViewOptions,
    snap_step: Option<f64>,
) -> Vec<Value> {
    let schema = &document.schema;
    let layout = &document.layout;
    if schema.tables.is_empty() {
        return Vec::new();
    }
    let moves: Vec<Value> = tidy_positions(schema, layout, view, snap_step)
        .into_iter()
        .map(|ObjectPosition { id, x, y }| json!({ "id": id, "x": x, "y": y }))
        .collect();
    let mut operations: Vec<Value> = Vec::new();
    if !moves.is_empty() {
        operations.push(json!({ "op": "layout.move", "moves": moves }));
    }
    for relationship in &schema.relationships {
        let is_shaped = layout
            .relationships
            .get(&relationship.id)
            .is_some_and(|entry| entry.bend.is_some() || entry.route.is_some());
        if is_shaped {
            operations.push(json!({ "op": "layout.route", "id": relationship.id, "route": null }));
        }
    }
    operations
}
