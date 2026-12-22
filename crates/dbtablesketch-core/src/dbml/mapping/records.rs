//! Sample rows, from the `Records` blocks at the top and in tables.

use std::collections::{BTreeMap, HashMap, HashSet};

use super::super::syntax_view::{NamedSyntax, RecordsSyntax, SyntaxView, ValueSyntax};
use super::tables::default_value;
use super::{MappedTable, Mapping};
use crate::model::{ColumnDefault, Id, RecordValue, Records};

impl Mapping {
    /// Gives every table the rows of its blocks, in the order of the text.
    pub(super) fn add_records(
        &self,
        tables: &mut [MappedTable],
        blocks_at_the_top: impl Iterator<Item = RecordsSyntax>,
    ) {
        let mut blocks_by_table: BTreeMap<usize, Vec<RecordsSyntax>> = BTreeMap::new();
        for (place, mapped_table) in tables.iter().enumerate() {
            let blocks: Vec<RecordsSyntax> = mapped_table.syntax.records().collect();
            if !blocks.is_empty() {
                blocks_by_table.insert(place, blocks);
            }
        }
        for block in blocks_at_the_top {
            let place = block
                .name()
                .and_then(|name| self.table_lookup.find(name.parts()));
            if let Some(place) = place {
                blocks_by_table.entry(place).or_default().push(block);
            }
        }
        for (place, mut blocks) in blocks_by_table {
            blocks.sort_by_key(|block| block.syntax().text_range().start());
            if let Some(mapped_table) = tables.get_mut(place) {
                mapped_table.table.records = joined_records(mapped_table, &blocks);
            }
        }
    }
}

/// The rows of a table's blocks over the columns of all of them; `None` when they name no column
/// of the table.
fn joined_records(mapped_table: &MappedTable, blocks: &[RecordsSyntax]) -> Option<Records> {
    let mut columns: Vec<Id> = Vec::new();
    let mut column_places: HashMap<Id, usize> = HashMap::new();
    let mut rows: Vec<Vec<RecordValue>> = Vec::new();
    for block in blocks {
        // Where each value of a row goes; a column that is missing or named twice takes its
        // values along.
        let mut value_places: Vec<Option<usize>> = Vec::new();
        let mut places_in_block: HashSet<usize> = HashSet::new();
        for column_id in block_column_ids(mapped_table, block) {
            let place = column_id.map(|column_id| {
                *column_places.entry(column_id.clone()).or_insert_with(|| {
                    columns.push(column_id);
                    columns.len() - 1
                })
            });
            value_places.push(place.filter(|place| places_in_block.insert(*place)));
        }
        if places_in_block.is_empty() {
            continue;
        }
        for row_syntax in block.rows() {
            let mut row = vec![RecordValue::Null; columns.len()];
            for (value, place) in row_syntax.values().iter().zip(&value_places) {
                let cell = place.and_then(|place| row.get_mut(place));
                if let (Some(value), Some(cell)) = (value, cell) {
                    *cell = record_value(value);
                }
            }
            rows.push(row);
        }
    }
    if columns.is_empty() {
        return None;
    }
    // A later block can have added columns.
    for row in &mut rows {
        row.resize(columns.len(), RecordValue::Null);
    }
    Some(Records { columns, rows })
}

/// The columns of a block's header, `None` for one the table does not have. A block in a table
/// can leave them out and then has all of the table's.
fn block_column_ids(mapped_table: &MappedTable, block: &RecordsSyntax) -> Vec<Option<Id>> {
    match block.column_names() {
        Some(column_names) => column_names
            .iter()
            .map(|column_name| mapped_table.column_ids.get(column_name).cloned())
            .collect(),
        None if block.name().is_none() => mapped_table
            .table
            .columns
            .iter()
            .map(|column| Some(column.id.clone()))
            .collect(),
        None => Vec::new(),
    }
}

/// A value reads as a column's default does.
fn record_value(value: &ValueSyntax) -> RecordValue {
    match default_value(value) {
        Some(ColumnDefault::String { value }) => RecordValue::Text(value),
        Some(ColumnDefault::Number { value }) => RecordValue::Number(value),
        Some(ColumnDefault::Boolean { value }) => RecordValue::Boolean(value),
        Some(ColumnDefault::Expression { value }) => RecordValue::Expression { expression: value },
        Some(ColumnDefault::Null) | None => RecordValue::Null,
    }
}
