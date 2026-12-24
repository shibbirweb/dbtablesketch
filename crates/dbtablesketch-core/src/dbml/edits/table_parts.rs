//! The notes, indexes and checks of a table.

use std::collections::HashMap;
use std::ops::Range;

use super::super::dbml_text::{dbml_expression, dbml_string};
use super::super::syntax_kind::SyntaxKind;
use super::super::syntax_view::{
    CheckSyntax, IndexSyntax, NoteSyntax, SyntaxView, SyntaxWithSettings, TableSyntax, body_of,
    settings_of,
};
use super::super::write_dbml::{
    block_in_table, check_line, checks_in_block, index_columns, index_line, index_method, present,
};
use super::Editing;
use super::columns::{SettingEdits, written_note};
use super::tables::{BodyPlace, ObjectLine, arrange_lines};
use super::text_changes::bytes;
use crate::model::{Check, Id, Index, IndexKind, IndexPart, SortOrder, Table};

/// The end of the `{` line of a block in a table's body.
pub(super) fn block_place<'tree>(
    block: super::super::syntax_tree::NodeView<'tree>,
) -> Option<BodyPlace<'tree>> {
    body_of(block)?;
    let start = bytes(super::super::syntax_view::visible_range(block)).start;
    BodyPlace::of(block, start)
}

fn part_order(part: &IndexPart) -> SortOrder {
    match part {
        IndexPart::Column { order, .. } | IndexPart::Expression { order, .. } => *order,
    }
}

/// Whether two parts say the same, whatever the column's name is.
fn is_same_part(first: &IndexPart, second: &IndexPart) -> bool {
    part_order(first) == part_order(second)
        && match (first, second) {
            (
                IndexPart::Column { column_id, .. },
                IndexPart::Column {
                    column_id: other_id,
                    ..
                },
            ) => column_id == other_id,
            (
                IndexPart::Expression { expression, .. },
                IndexPart::Expression {
                    expression: other, ..
                },
            ) => dbml_expression(expression) == dbml_expression(other),
            _ => false,
        }
}

/// Which of `parts` are gone, when `left` is the others in their order.
fn gone_parts(parts: &[IndexPart], left: &[IndexPart]) -> Option<Vec<bool>> {
    let mut left = left.iter().peekable();
    let is_gone = parts
        .iter()
        .map(|part| left.next_if(|next| is_same_part(part, next)).is_none())
        .collect();
    left.next().is_none().then_some(is_gone)
}

impl Editing<'_> {
    /// Changes a comment where it stands: in the last note of the body, else in the header. Gives
    /// the text of a note that has to be added to the body.
    pub(super) fn edit_comment(
        &mut self,
        header: &mut SettingEdits,
        notes: &[NoteSyntax],
        before: &str,
        after: &str,
        place: &mut BodyPlace,
    ) -> Option<String> {
        if before == after {
            return None;
        }
        let Some(written) = written_note(after) else {
            for note in notes {
                let line = bytes(note.syntax().text_range());
                place.gone_lines.insert(line.start);
                self.changes.delete_lines(line);
            }
            header.remove_where(|setting| setting.name() == "note");
            return None;
        };
        if let Some(value) = notes.last().and_then(|note| note.value()) {
            self.changes.replace(bytes(value.range()), written);
        } else if header.has(&["note"]) {
            header.set_value(
                &mut self.changes,
                "note",
                Some(dbml_string(before)),
                Some(written),
            );
        } else {
            return Some(written);
        }
        None
    }

    pub(super) fn edit_indexes(
        &mut self,
        syntax: &TableSyntax,
        before: &Table,
        after: &Table,
        place: &mut BodyPlace,
    ) {
        let written: Vec<IndexSyntax> = syntax.indexes().collect();
        for (line, index) in written.iter().zip(&before.indexes) {
            let new_index = after.indexes.iter().find(|found| found.id == index.id);
            if let Some(new_index) = new_index.filter(|new_index| *new_index != index) {
                self.edit_index(line, index, new_index, after);
            }
        }
        let new_line = |id: &Id| {
            let index = after.indexes.iter().find(|index| index.id == *id);
            index.map_or_else(String::new, |index| index_line(after, index))
        };
        // One whose columns are all gone says nothing.
        let ids: Vec<&Id> = after
            .indexes
            .iter()
            .filter(|index| !index.parts.is_empty())
            .map(|index| &index.id)
            .collect();
        let block = syntax.index_blocks().last();
        let Some(mut block_place) = block.and_then(|block| block_place(block.syntax())) else {
            if !ids.is_empty() {
                let lines = ids.iter().map(|id| new_line(id)).collect();
                self.add_section(place, 1, &block_in_table("Indexes", lines));
            }
            return;
        };
        let lines: Vec<ObjectLine> = written
            .iter()
            .zip(&before.indexes)
            .map(|(line, index)| (index.id.clone(), bytes(line.syntax().text_range())))
            .collect();
        let empty_place = block_place.first_line_end();
        arrange_lines(
            &mut self.changes,
            &mut block_place,
            &lines,
            &ids,
            empty_place,
            &new_line,
        );
    }

    fn edit_index(&mut self, syntax: &IndexSyntax, before: &Index, after: &Index, table: &Table) {
        let parts: Vec<Range<usize>> = syntax.parts().map(|part| bytes(part.range())).collect();
        let node = bytes(syntax.range());
        let list = settings_of(syntax.syntax()).map(|list| bytes(list.text_range()));
        // The columns end before the settings, with the parenthesis when they are in some.
        let columns_text = &self.changes.text[node.start..list.map_or(node.end, |list| list.start)];
        let columns_end = node.start + columns_text.trim_end().len();
        match gone_parts(&before.parts, &after.parts) {
            Some(is_gone) if is_gone.contains(&false) && is_gone.len() == parts.len() => {
                self.changes.remove_items(&parts, &is_gone);
            }
            _ => {
                let columns = index_columns(table, after);
                self.changes.replace(node.start..columns_end, columns);
            }
        }
        let settings = syntax.settings();
        let mut edits = SettingEdits::new(&settings);
        let is_primary = after.kind == IndexKind::Primary;
        edits.set_flag(&["pk", "primary key"], is_primary);
        // A primary key may say that it is unique too.
        if !is_primary {
            edits.set_flag(&["unique"], after.kind == IndexKind::Unique);
        }
        let name = |index: &Index| present(index.name.as_ref()).map(dbml_string);
        edits.set_value(&mut self.changes, "name", name(before), name(after));
        edits.set_value(
            &mut self.changes,
            "type",
            index_method(before),
            index_method(after),
        );
        edits.set_value(
            &mut self.changes,
            "note",
            written_note(&before.comment),
            written_note(&after.comment),
        );
        edits.make(&mut self.changes, syntax.syntax(), columns_end);
    }

    /// The checks of a table's `Checks` block. Their order says nothing, so no line moves.
    pub(super) fn edit_checks(
        &mut self,
        syntax: &TableSyntax,
        before: &Table,
        after: &Table,
        place: &mut BodyPlace,
    ) {
        let written: Vec<CheckSyntax> = syntax.checks().collect();
        let new_checks: Vec<&Check> = checks_in_block(after).collect();
        if written.is_empty() && new_checks.is_empty() {
            return;
        }
        let checks_by_id: HashMap<&Id, &Check> =
            new_checks.iter().map(|check| (&check.id, *check)).collect();
        // The checks of columns come first in the schema, wherever their lines are.
        let mut known: Vec<&Check> = checks_in_block(before).collect();
        let mut lines: Vec<ObjectLine> = Vec::new();
        for line in &written {
            let settings = line.settings();
            let name = settings
                .iter()
                .rfind(|setting| setting.name() == "name")
                .and_then(|setting| setting.value()?.text());
            let expression = line.expression();
            let position = known.iter().position(|check| {
                present(check.name.as_ref()) == name.as_deref().filter(|name| !name.is_empty())
                    && Some(&check.expression) == expression.as_ref()
            });
            let Some(check) = position.map(|position| known.remove(position)) else {
                continue;
            };
            lines.push((check.id.clone(), bytes(line.syntax().text_range())));
            if let Some(new_check) = checks_by_id.get(&check.id) {
                self.edit_check(line, check, new_check);
            }
        }
        let known_ids = lines.iter().map(|(id, _)| id);
        let staying = known_ids.filter(|id| checks_by_id.contains_key(id));
        let new_ids = new_checks
            .iter()
            .map(|check| &check.id)
            .filter(|id| !lines.iter().any(|(known_id, _)| known_id == *id));
        let ids: Vec<&Id> = staying.chain(new_ids).collect();
        let new_line = |id: &Id| {
            let check = checks_by_id.get(id);
            check.map_or_else(String::new, |check| check_line(check))
        };
        let block = syntax.check_blocks().last();
        let Some(mut block_place) = block.and_then(|block| block_place(block.syntax())) else {
            let lines = ids.iter().map(|id| new_line(id)).collect();
            self.add_section(place, 2, &block_in_table("Checks", lines));
            return;
        };
        let empty_place = block_place.first_line_end();
        arrange_lines(
            &mut self.changes,
            &mut block_place,
            &lines,
            &ids,
            empty_place,
            &new_line,
        );
    }

    fn edit_check(&mut self, syntax: &CheckSyntax, before: &Check, after: &Check) {
        let expression = syntax
            .syntax()
            .tokens()
            .find(|token| token.kind == SyntaxKind::Expression)
            .map(|token| bytes(token.range));
        let Some(expression) = expression else {
            return;
        };
        if before.expression != after.expression {
            self.changes
                .replace(expression.clone(), dbml_expression(&after.expression));
        }
        let settings = syntax.settings();
        let mut edits = SettingEdits::new(&settings);
        let name = |check: &Check| present(check.name.as_ref()).map(dbml_string);
        edits.set_value(&mut self.changes, "name", name(before), name(after));
        edits.make(&mut self.changes, syntax.syntax(), expression.end);
    }
}
