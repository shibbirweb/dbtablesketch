//! The sample rows of a table, in its body or at the top of the text.

use std::collections::HashSet;
use std::ops::Range;

use super::super::syntax_view::{
    NameSyntax, RecordRowSyntax, RecordsSyntax, SyntaxView, TableSyntax, visible_range,
};
use super::super::write_dbml::{record_row, record_value, records_columns, records_lines};
use super::Editing;
use super::table_parts::block_place;
use super::tables::{BodyPlace, ObjectLine, arrange_lines};
use super::text_changes::bytes;
use crate::model::{Id, RecordValue, Records, Table};

/// Whether `after` is `before` without the values of some columns.
fn is_without_columns(before: &Records, after: &Records) -> bool {
    let kept_places: Vec<usize> = before
        .columns
        .iter()
        .enumerate()
        .filter(|(_, id)| after.columns.contains(id))
        .map(|(place, _)| place)
        .collect();
    let kept_columns = kept_places.iter().map(|place| &before.columns[*place]);
    kept_columns.eq(&after.columns)
        && before.rows.len() == after.rows.len()
        && before.rows.iter().zip(&after.rows).all(|(row, new_row)| {
            kept_places
                .iter()
                .map(|place| row.get(*place))
                .eq(new_row.iter().map(Some))
        })
}

/// Whether the rows can be changed one by one: they stand in one block, over the same columns.
fn can_edit_rows(
    in_body: &[RecordsSyntax],
    top_records: &[RecordsSyntax],
    before: &Records,
    after: &Records,
) -> bool {
    let mut blocks = in_body.iter().chain(top_records);
    let first_block = blocks.next();
    before.columns == after.columns
        && blocks.next().is_none()
        && first_block.is_some_and(|block| block.rows().count() == before.rows.len())
}

impl Editing<'_> {
    pub(super) fn edit_records(
        &mut self,
        syntax: &TableSyntax,
        top_records: &[RecordsSyntax],
        before: &Table,
        after: &Table,
        place: &mut BodyPlace,
    ) {
        let in_body: Vec<RecordsSyntax> = syntax.records().collect();
        let known_ids: HashSet<&Id> = after.columns.iter().map(|column| &column.id).collect();
        let new_records = after.records.as_ref().filter(|records| {
            !records.columns.is_empty() && records.columns.iter().all(|id| known_ids.contains(id))
        });
        let blocks = || in_body.iter().chain(top_records);
        match (&before.records, new_records) {
            (Some(old), Some(new)) if is_without_columns(old, new) => {
                for records in blocks() {
                    self.edit_records_columns(records, before, after, new);
                }
            }
            (Some(old), Some(new)) if can_edit_rows(&in_body, top_records, old, new) => {
                for records in blocks() {
                    self.edit_records_columns(records, before, after, new);
                    self.edit_rows(records, old, new);
                }
            }
            (None, None) => {}
            (_, new) => {
                for records in blocks() {
                    let line = bytes(records.syntax().text_range());
                    place.gone_lines.insert(line.start);
                    self.changes.delete_lines(line);
                }
                if let Some(new) = new {
                    self.add_section(place, 4, &records_lines(after, new));
                }
            }
        }
    }

    /// Takes the columns that are gone out of one block, and lets a block without a list of
    /// columns say which ones it means when the table's are not the same any more.
    fn edit_records_columns(
        &mut self,
        syntax: &RecordsSyntax,
        before: &Table,
        after: &Table,
        records: &Records,
    ) {
        let written = syntax.columns();
        let column_ids: Vec<Option<&Id>> = match syntax.column_names() {
            Some(names) => names
                .iter()
                .map(|name| {
                    let mut columns = before.columns.iter();
                    let column = columns.find(|column| column.name == name.text);
                    column.map(|column| &column.id)
                })
                .collect(),
            None => before
                .columns
                .iter()
                .map(|column| Some(&column.id))
                .collect(),
        };
        let is_gone: Vec<bool> = column_ids
            .iter()
            .map(|id| id.is_some_and(|id| !records.columns.contains(id)))
            .collect();
        if !is_gone.contains(&false) {
            let line = bytes(syntax.syntax().text_range());
            self.changes.delete_lines(line);
            return;
        }
        match &written {
            Some(list) => {
                let names: Vec<Range<usize>> = list
                    .syntax()
                    .children()
                    .filter_map(NameSyntax::cast)
                    .map(|name| bytes(name.range()))
                    .collect();
                self.changes.remove_items(&names, &is_gone);
            }
            None => {
                let kept: Vec<Id> = column_ids
                    .iter()
                    .flatten()
                    .filter(|id| records.columns.contains(id))
                    .map(|id| (*id).clone())
                    .collect();
                let is_same_list = kept
                    .iter()
                    .eq(after.columns.iter().map(|column| &column.id));
                // The keyword is the first word of the block.
                let keyword = bytes(visible_range(syntax.syntax()));
                if !is_same_list {
                    let columns = records_columns(after, &kept);
                    self.changes
                        .insert(keyword.start + "records".len(), format!(" {columns}"));
                }
            }
        }
        if !is_gone.contains(&true) {
            return;
        }
        for row in syntax.rows() {
            let values = row.values();
            let places: Option<Vec<Range<usize>>> = values
                .iter()
                .map(|value| Some(bytes(value.as_ref()?.range())))
                .collect();
            let is_gone_in_row: Vec<bool> = is_gone.iter().copied().take(values.len()).collect();
            if let Some(places) = places.filter(|_| is_gone_in_row.contains(&false)) {
                self.changes.remove_items(&places, &is_gone_in_row);
                continue;
            }
            // A value that is left out has no place of its own, and a row needs one value.
            let kept = is_gone.iter().enumerate().filter(|(_, is_gone)| !**is_gone);
            let kept: Vec<&str> = kept
                .map(|(place, _)| match values.get(place) {
                    Some(Some(value)) => &self.changes.text[bytes(value.range())],
                    _ => "null",
                })
                .collect();
            let row_text = kept.join(", ");
            self.changes.replace(bytes(row.range()), row_text);
        }
    }

    /// Changes the values that differ. Rows have no ids: those that are the same at the start and
    /// at the end stay, and the ones between are the same rows with other values, in their order.
    fn edit_rows(&mut self, syntax: &RecordsSyntax, before: &Records, after: &Records) {
        let Some(mut place) = block_place(syntax.syntax()) else {
            return;
        };
        let (old_rows, new_rows) = (&before.rows, &after.rows);
        let pairs = old_rows.iter().zip(new_rows);
        let same_at_start = pairs.take_while(|(old, new)| old == new).count();
        let old_rest = old_rows[same_at_start..].iter().rev();
        let pairs = old_rest.zip(new_rows[same_at_start..].iter().rev());
        let same_at_end = pairs.take_while(|(old, new)| old == new).count();
        let old_end = old_rows.len() - same_at_end;
        let new_end = new_rows.len() - same_at_end;
        let mut lines: Vec<ObjectLine> = Vec::new();
        for (number, row) in syntax.rows().enumerate() {
            lines.push((number.to_string(), bytes(row.syntax().text_range())));
            if (same_at_start..old_end.min(new_end)).contains(&number) {
                self.edit_row(&row, &old_rows[number], &new_rows[number], after);
            }
        }
        let ids: Vec<Id> = (0..new_rows.len())
            .map(|number| {
                if number >= new_end {
                    (number - new_end + old_end).to_string()
                } else if number < old_end {
                    number.to_string()
                } else {
                    format!("new {number}")
                }
            })
            .collect();
        let new_line = |id: &Id| {
            let number = id.strip_prefix("new ").and_then(|text| text.parse().ok());
            let row = number.and_then(|number: usize| new_rows.get(number));
            row.map_or_else(String::new, |row| record_row(after, row))
        };
        let ids: Vec<&Id> = ids.iter().collect();
        let empty_place = place.first_line_end();
        arrange_lines(
            &mut self.changes,
            &mut place,
            &lines,
            &ids,
            empty_place,
            &new_line,
        );
    }

    fn edit_row(
        &mut self,
        syntax: &RecordRowSyntax,
        before: &[RecordValue],
        after: &[RecordValue],
        records: &Records,
    ) {
        let values = syntax.values();
        let differing = (0..records.columns.len()).filter(|at| before.get(*at) != after.get(*at));
        let edits: Option<Vec<(Range<usize>, String)>> = differing
            .map(|at| {
                let value = values.get(at)?.as_ref()?;
                Some((bytes(value.range()), record_value(after.get(at)?)))
            })
            .collect();
        // A value that is left out has no place of its own.
        let whole_row = || vec![(bytes(syntax.range()), record_row(records, after))];
        for (range, value) in edits.unwrap_or_else(whole_row) {
            self.changes.replace(range, value);
        }
    }
}
