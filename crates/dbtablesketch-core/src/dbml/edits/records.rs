//! The sample rows of a table, in its body or at the top of the text.

use std::collections::HashSet;
use std::ops::Range;

use super::super::syntax_view::{
    NameSyntax, RecordsSyntax, SyntaxView, TableSyntax, visible_range,
};
use super::super::write_dbml::{records_columns, records_lines};
use super::Editing;
use super::tables::BodyPlace;
use super::text_changes::bytes;
use crate::model::{Id, Records, Table};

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
            // A value that is left out has no place of its own; such a row is written anew with the
            // table when it does not say what it should.
            let values: Option<Vec<Range<usize>>> = row
                .values()
                .iter()
                .map(|value| Some(bytes(value.as_ref()?.range())))
                .collect();
            if let Some(values) = values {
                let is_gone: Vec<bool> = is_gone.iter().copied().take(values.len()).collect();
                self.changes.remove_items(&values, &is_gone);
            }
        }
    }
}
