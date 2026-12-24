//! Where the tables and notes of a link with changes go when the link gives them no position
//! (PG-04.3): laid out by their relationships as Reset all positions does (CV-05.2) and placed as
//! one block beside what the link placed, as an import is (CV-06). What has a position stays.

use std::collections::HashSet;

use serde_json::{Value, json};

use crate::geometry::{DEFAULT_NOTE_SIZE, ViewOptions};
use crate::import::{ImportPlacement, import_position};
use crate::model::{Diagram, Id, Relationship, SchemaSection};
use crate::tools::tidy_positions;

/// The space between two notes stacked without a table to go under.
const NOTE_GAP: f64 = 24.0;

/// The `layout.move` that places every table and note not in `placed_ids`; `None` when all are.
pub(super) fn move_unplaced(
    document: &Diagram,
    placed_ids: &HashSet<Id>,
    view: ViewOptions,
    snap_step: Option<f64>,
) -> Option<Value> {
    let schema = &document.schema;
    let unplaced = SchemaSection {
        schemas: Vec::new(),
        enums: Vec::new(),
        tables: schema
            .tables
            .iter()
            .filter(|table| !placed_ids.contains(&table.id))
            .cloned()
            .collect(),
        relationships: schema.relationships.clone(),
        groups: schema.groups.clone(),
        notes: schema
            .notes
            .iter()
            .filter(|note| !placed_ids.contains(&note.id))
            .cloned()
            .collect(),
    };
    let mut layout = document.layout.clone();
    // A lock keeps a table where the link put it; this one was put nowhere.
    for table_layout in layout.tables.values_mut() {
        table_layout.locked = false;
    }
    for position in tidy_positions(&unplaced, &layout.clone(), view, snap_step) {
        if let Some(entry) = layout.tables.get_mut(position.id) {
            (entry.x, entry.y) = (position.x, position.y);
        } else if let Some(entry) = layout.notes.get_mut(position.id) {
            (entry.x, entry.y) = (position.x, position.y);
        }
    }
    if unplaced.tables.is_empty() {
        let mut top = 0.0;
        for note in &unplaced.notes {
            if let Some(entry) = layout.notes.get_mut(&note.id) {
                (entry.x, entry.y) = (0.0, top);
            }
            let height = layout
                .notes
                .get(&note.id)
                .map_or(DEFAULT_NOTE_SIZE.1, |entry| entry.height);
            top += height + NOTE_GAP;
        }
    }

    let table_places = unplaced.tables.iter().filter_map(|table| {
        let entry = layout.tables.get(&table.id)?;
        Some((table.id.clone(), entry.x, entry.y))
    });
    let note_places = unplaced.notes.iter().filter_map(|note| {
        let entry = layout.notes.get(&note.id)?;
        Some((note.id.clone(), entry.x, entry.y))
    });
    let places: Vec<(Id, f64, f64)> = table_places.chain(note_places).collect();
    if places.is_empty() {
        return None;
    }
    let block_left = places.iter().map(|place| place.1).fold(f64::MAX, f64::min);
    let block_top = places.iter().map(|place| place.2).fold(f64::MAX, f64::min);

    // The canvas draws a group around its members, so only an empty group takes up room itself.
    let member_group_ids = schema
        .tables
        .iter()
        .filter_map(|table| table.group_id.as_deref());
    let note_group_ids = schema
        .notes
        .iter()
        .filter_map(|note| note.group_id.as_deref());
    let leave_out: HashSet<&str> = places
        .iter()
        .map(|place| place.0.as_str())
        .chain(member_group_ids)
        .chain(note_group_ids)
        .collect();
    let block = SchemaSection {
        groups: Vec::new(),
        ..unplaced
    };
    let (x, y) = import_position(&ImportPlacement {
        document,
        schema: &block,
        layout: &layout,
        links: &links_to_placed(&schema.relationships, placed_ids),
        leave_out: &leave_out,
        view,
        snap_step,
    });
    let moves: Vec<Value> = places
        .iter()
        .map(|(id, left, top)| json!({ "id": id, "x": left - block_left + x, "y": top - block_top + y }))
        .collect();
    Some(json!({ "op": "layout.move", "moves": moves }))
}

/// The relationships between a placed table and one that is not, each turned to end at the placed
/// one, which the block goes beside.
fn links_to_placed(relationships: &[Relationship], placed_ids: &HashSet<Id>) -> Vec<Relationship> {
    relationships
        .iter()
        .filter_map(|relationship| {
            let is_from_placed = placed_ids.contains(&relationship.from.table_id);
            if is_from_placed == placed_ids.contains(&relationship.to.table_id) {
                return None;
            }
            let mut link = relationship.clone();
            if is_from_placed {
                std::mem::swap(&mut link.from, &mut link.to);
            }
            Some(link)
        })
        .collect()
}
