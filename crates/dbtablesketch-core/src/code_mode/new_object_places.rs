//! Where the objects a text adds go on the canvas: together, laid out by their relationships as an
//! import is, beside the tables they belong to and on top of nothing. Nothing else moves.

use std::collections::{HashMap, HashSet};

use super::LayoutChange;
use crate::defaults::DEFAULT_TABLE_WIDTH;
use crate::geometry::{TABLE_HEADER_HEIGHT, ViewOptions};
use crate::import::{ImportPlacement, dbml_layout, import_position};
use crate::model::{Diagram, GroupLayout, Id, Layout, SchemaSection, Table};
use crate::tools::tidy_positions;

/// Adds to `places` where every table, group and note of `document` without a place goes. The
/// document already has the text's schema.
pub fn place_new_objects(
    document: &Diagram,
    view: ViewOptions,
    snap_step: Option<f64>,
    places: &mut LayoutChange,
) {
    let (schema, layout) = (&document.schema, &document.layout);
    let is_new = |table: &&Table| !layout.tables.contains_key(&table.id);
    let mut new_tables: Vec<Table> = schema.tables.iter().filter(is_new).cloned().collect();
    let new_table_ids: HashSet<Id> = new_tables.iter().map(|table| table.id.clone()).collect();

    // A new group around a table that is there stands where that table is: the canvas draws it
    // around its tables, wherever its own place is.
    let mut table_in_group: HashMap<&Id, &Table> = HashMap::new();
    for table in schema.tables.iter().filter(|table| !is_new(table)) {
        if let Some(group_id) = &table.group_id {
            table_in_group.entry(group_id).or_insert(table);
        }
    }
    let mut new_groups = Vec::new();
    for group in &schema.groups {
        if layout.groups.contains_key(&group.id) {
            continue;
        }
        let member = table_in_group.get(&group.id);
        if let Some(place) = member.and_then(|table| layout.tables.get(&table.id)) {
            let group_layout = GroupLayout {
                x: place.x,
                y: place.y,
                width: DEFAULT_TABLE_WIDTH,
                height: TABLE_HEADER_HEIGHT,
                collapsed: false,
            };
            places.groups.push((group.id.clone(), Some(group_layout)));
        } else {
            new_groups.push(group.clone());
        }
    }
    let new_notes = schema.notes.iter();
    let new_notes = new_notes.filter(|note| !layout.notes.contains_key(&note.id));
    let new_notes: Vec<_> = new_notes.cloned().collect();
    if new_tables.is_empty() && new_groups.is_empty() && new_notes.is_empty() {
        return;
    }

    // What the new tables belong to: the tables they refer to or are referred to by, else those
    // in their group.
    let mut beside_table_ids: HashSet<&str> = HashSet::new();
    let mut relationships = Vec::new();
    for relationship in &schema.relationships {
        let (from, to) = (&relationship.from.table_id, &relationship.to.table_id);
        match (new_table_ids.contains(from), new_table_ids.contains(to)) {
            (true, true) => relationships.push(relationship.clone()),
            (true, false) => drop(beside_table_ids.insert(to)),
            (false, true) => drop(beside_table_ids.insert(from)),
            (false, false) => {}
        }
    }
    if beside_table_ids.is_empty() {
        let their_groups: HashSet<&Id> = new_tables
            .iter()
            .filter_map(|table| table.group_id.as_ref())
            .collect();
        let neighbors = schema.tables.iter().filter(|table| {
            !new_table_ids.contains(&table.id)
                && table
                    .group_id
                    .as_ref()
                    .is_some_and(|id| their_groups.contains(id))
        });
        beside_table_ids.extend(neighbors.map(|table| table.id.as_str()));
    }

    let in_block: HashSet<Id> = new_groups.iter().map(|group| group.id.clone()).collect();
    for table in &mut new_tables {
        // The layout knows only the groups that are placed with the tables.
        table
            .group_id
            .take_if(|group_id| !in_block.contains(group_id));
    }
    let block = SchemaSection {
        schemas: Vec::new(),
        enums: Vec::new(),
        tables: new_tables,
        relationships,
        groups: new_groups,
        notes: new_notes,
    };
    let mut block_layout = dbml_layout(&block);
    let positions = tidy_positions(&block, &block_layout, view, snap_step);
    for position in positions {
        if let Some(table_layout) = block_layout.tables.get_mut(position.id) {
            (table_layout.x, table_layout.y) = (position.x, position.y);
        }
    }
    let table_ids = block.tables.iter().map(|table| table.id.as_str());
    // The canvas draws a group around its members, so only an empty one takes up room itself.
    let drawn_groups = schema.tables.iter().map(|table| table.group_id.as_deref());
    let drawn_groups: HashSet<&str> = drawn_groups
        .chain(schema.notes.iter().map(|note| note.group_id.as_deref()))
        .flatten()
        .collect();
    let groups = schema.groups.iter().map(|group| group.id.as_str());
    let group_ids =
        groups.filter(|id| drawn_groups.contains(id) || !layout.groups.contains_key(*id));
    let note_ids = block.notes.iter().map(|note| note.id.as_str());
    let leave_out: HashSet<&str> = table_ids.chain(group_ids).chain(note_ids).collect();
    let (left, top) = import_position(&ImportPlacement {
        document,
        schema: &block,
        layout: &block_layout,
        beside_table_ids: &beside_table_ids,
        leave_out: &leave_out,
        view,
        snap_step,
    });
    let (block_left, block_top) = corner_of(&block_layout);
    let (right_by, down_by) = (left - block_left, top - block_top);
    for (id, mut place) in block_layout.tables {
        place.x += right_by;
        place.y += down_by;
        places.tables.push((id, Some(place)));
    }
    for (id, mut place) in block_layout.groups {
        place.x += right_by;
        place.y += down_by;
        places.groups.push((id, Some(place)));
    }
    for (id, mut place) in block_layout.notes {
        place.x += right_by;
        place.y += down_by;
        places.notes.push((id, Some(place)));
    }
}

/// The top left corner of everything in `layout`.
fn corner_of(layout: &Layout) -> (f64, f64) {
    let tables = layout.tables.values().map(|place| (place.x, place.y));
    let groups = layout.groups.values().map(|place| (place.x, place.y));
    let notes = layout.notes.values().map(|place| (place.x, place.y));
    let corners = tables.chain(groups).chain(notes);
    corners
        .reduce(|(left, top), (x, y)| (left.min(x), top.min(y)))
        .unwrap_or_default()
}
