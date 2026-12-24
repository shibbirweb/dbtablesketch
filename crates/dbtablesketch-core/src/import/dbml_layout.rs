//! Where the objects of a DBML text stand before `import.apply` places them.
//!
//! `import.apply` lays the tables out by their relationships (CV-06.3) and leaves the groups and
//! the notes where the import put them. So the height that layout will have is worked out here,
//! and the notes stand below it (D7 of the dbml-import plan).

use std::collections::{BTreeMap, HashMap};

use super::import_layout::import_layout;
use crate::defaults::DEFAULT_TABLE_WIDTH;
use crate::geometry::{
    DEFAULT_GROUP_SIZE, DEFAULT_NOTE_SIZE, TABLE_HEADER_HEIGHT, ViewOptions, table_height,
};
use crate::model::{GroupLayout, Layout, NoteLayout, SchemaSection};
use crate::tools::tidy_layout::{
    BLOCK_GAP_Y, GROUP_HEADER_HEIGHT, GROUP_PADDING, Links, TABLE_GAP_Y, add_link,
    columns_by_reference,
};

/// The space around notes and empty groups.
const LAYOUT_GAP: f64 = 80.0;

/// The import layout: the tables on the grid the SQL import has too, the notes below the place
/// the tables get, and the groups without a table below the notes.
pub(crate) fn dbml_layout(schema: &SchemaSection) -> Layout {
    let mut layout = import_layout(&schema.tables);
    if schema.groups.is_empty() && schema.notes.is_empty() {
        return layout;
    }
    let group_places: HashMap<&str, usize> = schema
        .groups
        .iter()
        .enumerate()
        .map(|(place, group)| (group.id.as_str(), place))
        .collect();
    // A block is a group, or a table without one, as in the tidy layout.
    let mut has_tables = vec![false; schema.groups.len()];
    let mut block_of_table = Vec::with_capacity(schema.tables.len());
    for (index, table) in schema.tables.iter().enumerate() {
        let group_place = table.group_id.as_deref();
        let group_place = group_place.and_then(|group_id| group_places.get(group_id));
        if let Some(&group_place) = group_place {
            has_tables[group_place] = true;
        }
        block_of_table.push(group_place.map_or(schema.groups.len() + index, |place| *place));
    }

    let mut top = tidy_height(schema, &block_of_table);
    let (note_width, note_height) = DEFAULT_NOTE_SIZE;
    let per_row = ((schema.notes.len() as f64).sqrt().ceil() as usize).max(1);
    for row in schema.notes.chunks(per_row) {
        for (column, note) in row.iter().enumerate() {
            let note_layout = NoteLayout {
                x: column as f64 * (note_width + LAYOUT_GAP),
                y: top,
                width: note_width,
                height: note_height,
            };
            layout.notes.insert(note.id.clone(), note_layout);
        }
        top += note_height + LAYOUT_GAP;
    }
    let mut next_empty_x = 0.0;
    for (group, has_tables) in schema.groups.iter().zip(has_tables) {
        // The canvas draws a group around its tables. Its own place only has to be inside the
        // import, so it stands in the corner, no larger than a group of one table.
        let (mut x, mut y) = (0.0, 0.0);
        let (mut width, mut height) = (
            DEFAULT_TABLE_WIDTH + GROUP_PADDING * 2.0,
            GROUP_HEADER_HEIGHT + TABLE_HEADER_HEIGHT + GROUP_PADDING * 2.0,
        );
        if !has_tables {
            (width, height) = DEFAULT_GROUP_SIZE;
            (x, y) = (next_empty_x, top);
            next_empty_x += width + LAYOUT_GAP;
        }
        let group_layout = GroupLayout {
            x,
            y,
            width,
            height,
            collapsed: false,
        };
        layout.groups.insert(group.id.clone(), group_layout);
    }
    layout
}

/// The height the tidy layout gives the tables, with the gap below them; `0` without tables.
/// Comments count as shown, so what is below is free of the tables with and without them.
fn tidy_height(schema: &SchemaSection, block_of_table: &[usize]) -> f64 {
    if schema.tables.is_empty() {
        return 0.0;
    }
    let table_places: HashMap<&str, usize> = schema
        .tables
        .iter()
        .enumerate()
        .map(|(place, table)| (table.id.as_str(), place))
        .collect();
    let block_count = schema.groups.len() + schema.tables.len();
    let mut references_inside = Links::new();
    let mut block_references = Links::new();
    for relationship in &schema.relationships {
        let place_of = |table_id: &str| table_places.get(table_id).copied();
        let (Some(from), Some(to)) = (
            place_of(&relationship.from.table_id),
            place_of(&relationship.to.table_id),
        ) else {
            continue;
        };
        let (from_block, to_block) = (block_of_table[from], block_of_table[to]);
        if from_block == to_block {
            add_link(&mut references_inside, from, to);
        } else {
            add_link(&mut block_references, from_block, to_block);
        }
    }
    let every_view = ViewOptions {
        show_comments: true,
    };
    let table_indexes: Vec<usize> = (0..schema.tables.len()).collect();
    let table_columns = columns_by_reference(&table_indexes, &references_inside);
    let mut stacks = Stacks::default();
    for (index, table) in schema.tables.iter().enumerate() {
        let column = (block_of_table[index], table_columns[&index]);
        stacks.add(column, table_height(table, false, every_view), TABLE_GAP_Y);
    }
    let mut block_heights = vec![0.0; block_count];
    for ((block, _), stack_height) in stacks.heights {
        block_heights[block] = stack_height.max(block_heights[block]);
    }
    // In the order the blocks are met in, which decides where a cycle is cut.
    let mut blocks = Vec::new();
    let mut is_met = vec![false; block_count];
    for &block in block_of_table {
        if !is_met[block] {
            is_met[block] = true;
            blocks.push(block);
        }
    }
    let block_columns = columns_by_reference(&blocks, &block_references);
    let mut block_stacks = Stacks::default();
    for block in blocks {
        let frame_height = if block < schema.groups.len() {
            GROUP_HEADER_HEIGHT + GROUP_PADDING * 2.0
        } else {
            0.0
        };
        let height = block_heights[block] + frame_height;
        block_stacks.add((0, block_columns[&block]), height, BLOCK_GAP_Y);
    }
    block_stacks.heights.into_values().fold(0.0, f64::max) + LAYOUT_GAP
}

/// The heights of what stands on top of each other, by block and column.
#[derive(Default)]
struct Stacks {
    heights: BTreeMap<(usize, usize), f64>,
}

impl Stacks {
    fn add(&mut self, column: (usize, usize), height: f64, gap: f64) {
        let stack_height = self.heights.entry(column).or_insert(-gap);
        *stack_height += gap + height;
    }
}
