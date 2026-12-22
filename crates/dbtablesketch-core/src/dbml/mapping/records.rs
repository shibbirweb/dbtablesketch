//! Sample rows, from the `Records` blocks at the top and in tables.

use std::collections::{BTreeMap, HashMap, HashSet};

use rowan::TextRange;

use super::super::syntax_view::{
    NamedSyntax, RecordRowSyntax, RecordsSyntax, SyntaxView, ValueSyntax,
};
use super::tables::default_value;
use super::{MappedTable, Mapping, MappingProblemKind};
use crate::model::{ColumnDefault, Id, RecordValue, Records};

impl Mapping {
    /// Gives every table the rows of its blocks, in the order of the text.
    pub(super) fn add_records<'tree>(
        &mut self,
        tables: &mut [MappedTable],
        blocks_at_the_top: impl Iterator<Item = RecordsSyntax<'tree>>,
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
                .and_then(|name| self.find_table(&name.written_parts()));
            if let Some(place) = place {
                blocks_by_table.entry(place).or_default().push(block);
            }
        }
        for (place, mut blocks) in blocks_by_table {
            blocks.sort_by_key(|block| block.syntax().text_range().start());
            if let Some(mapped_table) = tables.get_mut(place) {
                mapped_table.table.records = self.joined_records(mapped_table, &blocks);
            }
        }
    }

    /// The rows of a table's blocks over the columns of all of them; `None` when they name no column
    /// of the table.
    fn joined_records(
        &mut self,
        mapped_table: &MappedTable,
        blocks: &[RecordsSyntax],
    ) -> Option<Records> {
        let mut columns: Vec<Id> = Vec::new();
        let mut column_places: HashMap<Id, usize> = HashMap::new();
        let mut rows: Vec<Vec<RecordValue>> = Vec::new();
        for block in blocks {
            // Where each value of a row goes; a column that is missing or named twice takes its
            // values along.
            let mut value_places: Vec<Option<usize>> = Vec::new();
            let mut places_in_block: HashSet<usize> = HashSet::new();
            for (column_id, name_range) in self.block_columns(mapped_table, block) {
                let place = column_id.map(|column_id| {
                    *column_places.entry(column_id.clone()).or_insert_with(|| {
                        columns.push(column_id);
                        columns.len() - 1
                    })
                });
                let is_named_before = place.is_some_and(|place| !places_in_block.insert(place));
                if is_named_before && let Some(range) = name_range {
                    self.report(range, MappingProblemKind::ColumnNamedTwice);
                }
                value_places.push(place.filter(|_| !is_named_before));
            }
            for row_syntax in block.rows() {
                self.check_row(&row_syntax, value_places.len());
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

    /// Reports the values of a row that no column takes and those that cannot be read.
    fn check_row(&mut self, row: &RecordRowSyntax, column_count: usize) {
        let values = row.values();
        for value in values.iter().flatten() {
            if default_value(value).is_none() {
                let kind = if value.is_written_as_number() {
                    MappingProblemKind::ValueTooLarge
                } else {
                    MappingProblemKind::UnreadableValue
                };
                self.report(value.range(), kind);
            }
        }
        // Records without columns are reported as such. A comma at a row's end adds no value.
        let extra_values = values.iter().skip(column_count).flatten();
        let extra_range = extra_values.map(SyntaxView::range).reduce(TextRange::cover);
        if let Some(range) = extra_range
            && column_count > 0
        {
            let value_count = values
                .iter()
                .rposition(Option::is_some)
                .map_or(0, |last_place| last_place + 1);
            self.report(
                range,
                MappingProblemKind::TooManyValues {
                    value_count,
                    column_count,
                },
            );
        }
    }

    /// The columns of a block's header with their places in the text, without an id for one the
    /// table does not have. A block in a table can leave them out and then has all of the table's.
    fn block_columns(
        &mut self,
        mapped_table: &MappedTable,
        block: &RecordsSyntax,
    ) -> Vec<(Option<Id>, Option<TextRange>)> {
        let written_columns = block.column_names();
        if written_columns.is_none() && block.name().is_none() {
            return mapped_table
                .table
                .columns
                .iter()
                .map(|column| (Some(column.id.clone()), None))
                .collect();
        }
        let written_columns = written_columns.unwrap_or_default();
        if written_columns.is_empty() {
            self.report(
                block.header_range(),
                MappingProblemKind::RecordsWithoutColumns,
            );
        }
        written_columns
            .iter()
            .map(|column| (self.find_column(mapped_table, column), Some(column.range)))
            .collect()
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
