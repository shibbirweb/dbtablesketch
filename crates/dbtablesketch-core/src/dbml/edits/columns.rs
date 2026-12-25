//! A column's line: its name, its type and its settings.

use std::collections::HashSet;
use std::ops::Range;

use super::super::dbml_text::{dbml_expression, dbml_name, dbml_string};
use super::super::syntax_tree::NodeView;
use super::super::syntax_view::{
    ColumnSyntax, NamedSyntax, SettingSyntax, SyntaxView, SyntaxWithSettings, settings_of,
    visible_range,
};
use super::super::write_dbml::{default_value, has_name};
use super::Editing;
use super::text_changes::{TextChanges, bytes};
use crate::model::{Check, Column, ColumnType, Id, IndexKind, IndexPart, Table};

/// The changes of one `[...]`: which settings go and which come.
pub(super) struct SettingEdits<'settings, 'tree> {
    settings: &'settings [SettingSyntax<'tree>],
    is_removed: Vec<bool>,
    added: Vec<String>,
}

impl<'settings, 'tree> SettingEdits<'settings, 'tree> {
    pub(super) fn new(settings: &'settings [SettingSyntax<'tree>]) -> Self {
        Self {
            settings,
            is_removed: vec![false; settings.len()],
            added: Vec::new(),
        }
    }

    pub(super) fn has(&self, names: &[&str]) -> bool {
        let mut settings = self.settings.iter();
        settings.any(|setting| names.contains(&setting.name()))
    }

    pub(super) fn remove_where(&mut self, is_unwanted: impl Fn(&SettingSyntax) -> bool) {
        for (setting, is_removed) in self.settings.iter().zip(&mut self.is_removed) {
            *is_removed |= is_unwanted(setting);
        }
    }

    pub(super) fn add(&mut self, setting: String) {
        self.added.push(setting);
    }

    /// Adds or takes away a setting without a value; the first name is the one written.
    pub(super) fn set_flag(&mut self, names: &[&str], is_wanted: bool) {
        if !is_wanted {
            self.remove_where(|setting| names.contains(&setting.name()));
        } else if !self.has(names) {
            self.add(names[0].to_owned());
        }
    }

    /// Gives a setting another value, both as they are written; `None` is no setting.
    pub(super) fn set_value(
        &mut self,
        changes: &mut TextChanges,
        name: &str,
        before: Option<String>,
        after: Option<String>,
    ) {
        if before == after {
            return;
        }
        let Some(after) = after else {
            self.remove_where(|setting| setting.name() == name);
            return;
        };
        // The last one of a name counts.
        let written = self.settings.iter().rfind(|setting| setting.name() == name);
        match written.and_then(|setting| setting.value()) {
            Some(value) => changes.replace(bytes(value.range()), after),
            None => {
                self.remove_where(|setting| setting.name() == name);
                self.add(format!("{name}: {after}"));
            }
        }
    }

    /// Makes the changes in the settings of `node`. Without a list there, a new one goes to
    /// `list_place`.
    pub(super) fn make(self, changes: &mut TextChanges, node: NodeView, list_place: usize) {
        let added = self.added.join(", ");
        let Some(list) = settings_of(node) else {
            if !added.is_empty() {
                changes.insert(list_place, format!(" [{added}]"));
            }
            return;
        };
        let items: Vec<Range<usize>> = self
            .settings
            .iter()
            .map(|setting| bytes(setting.range()))
            .collect();
        let last_kept = self.is_removed.iter().rposition(|is_removed| !is_removed);
        match (last_kept, added.is_empty()) {
            (Some(place), false) => {
                changes.insert(items[place].end, format!(", {added}"));
                changes.remove_items(&items, &self.is_removed);
            }
            (Some(_), true) => changes.remove_items(&items, &self.is_removed),
            // An emptied list goes with the space before it, one that was empty stays.
            (None, true) if items.is_empty() => {}
            (None, true) => {
                let range = bytes(visible_range(list));
                let before = changes.text[..range.start].trim_end_matches([' ', '\t']);
                changes.replace(before.len()..range.end, "");
            }
            (None, false) => {
                let range = bytes(visible_range(list));
                changes.replace(range, format!("[{added}]"));
            }
        }
    }
}

/// `text` as a note has it, `None` for an empty one.
pub(super) fn written_note(text: &str) -> Option<String> {
    (!text.is_empty()).then(|| dbml_string(text))
}

/// The columns of a table's primary key index, which are never null.
fn key_column_ids(table: &Table) -> HashSet<&Id> {
    let keys = table.indexes.iter();
    keys.filter(|index| index.kind == IndexKind::Primary)
        .flat_map(|index| &index.parts)
        .filter_map(|part| match part {
            IndexPart::Column { column_id, .. } => Some(column_id),
            IndexPart::Expression { .. } => None,
        })
        .collect()
}

impl Editing<'_> {
    /// Changes the lines of the columns that stay. `moved_settings` are the places of the `ref`
    /// settings that go.
    pub(super) fn edit_columns(
        &mut self,
        columns: &[ColumnSyntax],
        before: &Table,
        after: &Table,
        moved_settings: &HashSet<usize>,
    ) {
        let key_ids = key_column_ids(after);
        let are_keys_same = key_ids == key_column_ids(before);
        for (syntax, column) in columns.iter().zip(&before.columns) {
            let Some(new_column) = after.columns.iter().find(|found| found.id == column.id) else {
                continue;
            };
            let settings = syntax.settings();
            let is_moved =
                |setting: &SettingSyntax| moved_settings.contains(&bytes(setting.range()).start);
            let new_refs = self.writer.ref_settings(&after.id, &new_column.id);
            let is_same = column == new_column && are_keys_same && new_refs.is_empty();
            if is_same && !settings.iter().any(is_moved) {
                continue;
            }
            if column.name != new_column.name
                && let Some(name) = syntax.name()
            {
                self.changes
                    .replace(bytes(name.range()), dbml_name(&new_column.name));
            }
            self.edit_column_type(syntax, (before, column), (after, new_column));
            let mut edits = SettingEdits::new(&settings);
            edits.remove_where(is_moved);
            let is_key = new_column.primary_key || key_ids.contains(&new_column.id);
            self.edit_column_settings(&mut edits, column, new_column, is_key);
            new_refs.into_iter().for_each(|setting| edits.add(setting));
            let list_place = syntax
                .column_type()
                .map_or(syntax.range(), |column_type| column_type.range());
            edits.make(&mut self.changes, syntax.syntax(), bytes(list_place).end);
        }
    }

    fn edit_column_type(
        &mut self,
        syntax: &ColumnSyntax,
        (table_before, before): (&Table, &Column),
        (table, after): (&Table, &Column),
    ) {
        // An enum that only got another name was followed.
        let is_same_enum = before.column_type == after.column_type
            && matches!(before.column_type, ColumnType::NamedEnum { .. });
        if is_same_enum {
            return;
        }
        let written_type = self.writer.column_type(table, after);
        if self.before_writer.column_type(table_before, before) != written_type
            && let Some(column_type) = syntax.column_type()
        {
            self.changes
                .replace(bytes(column_type.range()), written_type);
        }
    }

    fn edit_column_settings(
        &mut self,
        edits: &mut SettingEdits,
        before: &Column,
        after: &Column,
        is_key: bool,
    ) {
        edits.set_flag(&["pk", "primary key"], after.primary_key);
        let counts = after.auto_increment || after.identity.is_some();
        edits.set_flag(&["increment"], counts);
        // A key is never null, whatever its line says.
        if !is_key && after.nullable {
            edits.remove_where(|setting| setting.name() == "not null");
        } else if !is_key && !edits.has(&["not null"]) {
            let written_null = edits
                .settings
                .iter()
                .find(|setting| setting.name() == "null");
            match written_null {
                Some(setting) => self.changes.replace(bytes(setting.range()), "not null"),
                None => edits.add("not null".to_owned()),
            }
        }
        edits.set_flag(&["unique"], after.unique);
        edits.set_value(
            &mut self.changes,
            "default",
            before.default.as_ref().map(default_value),
            after.default.as_ref().map(default_value),
        );
        self.edit_column_checks(edits, before, after);
        edits.set_value(
            &mut self.changes,
            "note",
            written_note(&before.comment),
            written_note(&after.comment),
        );
    }

    /// The checks without a name; one with a name stands in the table's block.
    fn edit_column_checks(&mut self, edits: &mut SettingEdits, before: &Column, after: &Column) {
        let is_setting = |check: &&Check| !has_name(check);
        let mut known: HashSet<&Id> = HashSet::new();
        let settings = edits.settings;
        let written = settings.iter().enumerate().filter_map(|(place, setting)| {
            let is_check = setting.name() == "check";
            Some((place, setting.value().filter(|_| is_check)?))
        });
        for ((place, value), check) in written.zip(before.checks.iter().filter(is_setting)) {
            let new_check = after.checks.iter().find(|found| found.id == check.id);
            match new_check.filter(is_setting) {
                Some(new_check) => {
                    known.insert(&new_check.id);
                    if new_check.expression != check.expression {
                        self.changes
                            .replace(bytes(value.range()), dbml_expression(&new_check.expression));
                    }
                }
                None => edits.is_removed[place] = true,
            }
        }
        for check in after.checks.iter().filter(is_setting) {
            if !known.contains(&check.id) {
                edits.add(format!("check: {}", dbml_expression(&check.expression)));
            }
        }
    }
}
