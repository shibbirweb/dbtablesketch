//! Where the imported tables stand before `import.apply` places them.

use std::collections::BTreeMap;

use crate::defaults::DEFAULT_TABLE_WIDTH;
use crate::geometry::{ViewOptions, table_height};
use crate::model::{Layout, Table, TableLayout};

/// The space between imported tables in the import layout (IM-05.6).
const LAYOUT_GAP: f64 = 80.0;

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
