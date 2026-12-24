//! Sizes the core reports in the light index (`09-core-interface.md`, index.get; `geometry.ts`
//! in the TypeScript core). Table height is computed from its columns, never stored
//! (`06-data-model.md`, Layout). The header and row heights are the canvas's own (34 and 26), so
//! culling, fit to view, the lasso and the minimap see the boxes the canvas draws. With Show
//! comments (`view.set`, CO-12.3) every comment adds one line of 18 under its header or row.

use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};

use crate::defaults::DEFAULT_TABLE_WIDTH;
use crate::model::{Diagram, Group, Id, Layout, Note, SchemaSection, Table};
use crate::schema_names::{shown_schema_name, shown_schema_names};

/// A table's header height.
pub const TABLE_HEADER_HEIGHT: f64 = 34.0;
/// One column row's height.
pub const COLUMN_ROW_HEIGHT: f64 = 26.0;
/// One comment line's height, with Show comments on.
pub const COMMENT_LINE_HEIGHT: f64 = 18.0;
/// A note's size without a layout entry.
pub const DEFAULT_NOTE_SIZE: (f64, f64) = (220.0, 140.0);
/// A group's size without a layout entry.
pub const DEFAULT_GROUP_SIZE: (f64, f64) = (400.0, 300.0);
/// A note's index name is its first line, cut to this many UTF-16 code units.
const NOTE_NAME_LENGTH: usize = 40;

/// View options from `view.set` that change drawn sizes; kept for the session, not saved.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct ViewOptions {
    /// Whether comments are drawn under their headers and rows.
    pub show_comments: bool,
}

/// A table's drawn height: its header alone when collapsed or without columns.
pub fn table_height(table: &Table, is_collapsed: bool, view: ViewOptions) -> f64 {
    if is_collapsed {
        return TABLE_HEADER_HEIGHT;
    }
    let rows = table.columns.len() as f64 * COLUMN_ROW_HEIGHT;
    if !view.show_comments {
        return TABLE_HEADER_HEIGHT + rows;
    }
    let comment_lines = usize::from(!table.comment.is_empty())
        + table
            .columns
            .iter()
            .filter(|column| !column.comment.is_empty())
            .count();
    TABLE_HEADER_HEIGHT + rows + comment_lines as f64 * COMMENT_LINE_HEIGHT
}

/// A table's height with only its primary and foreign key columns, as Keys only draws it
/// (CV-22); the header alone when collapsed.
pub fn key_columns_height(
    table: &Table,
    is_collapsed: bool,
    foreign_key_columns: &HashSet<&str>,
    view: ViewOptions,
) -> f64 {
    if is_collapsed {
        return TABLE_HEADER_HEIGHT;
    }
    let comment_line = |comment: &str| {
        if view.show_comments && !comment.is_empty() {
            COMMENT_LINE_HEIGHT
        } else {
            0.0
        }
    };
    table
        .columns
        .iter()
        .filter(|column| column.primary_key || foreign_key_columns.contains(column.id.as_str()))
        .fold(
            TABLE_HEADER_HEIGHT + comment_line(&table.comment),
            |height, column| height + COLUMN_ROW_HEIGHT + comment_line(&column.comment),
        )
}

/// The columns of a table that a relationship's `from` side names: its foreign keys.
fn foreign_key_columns_of<'document>(
    document: &'document Diagram,
    table_id: &str,
) -> HashSet<&'document str> {
    document
        .schema
        .relationships
        .iter()
        .filter(|relationship| relationship.from.table_id == table_id)
        .flat_map(|relationship| relationship.from.column_ids.iter().map(String::as_str))
        .collect()
}

/// A note's index name: the first line of its text, cut to 40 characters (UTF-16 code units, as
/// JavaScript counts them).
pub fn note_index_name(content: &str) -> String {
    let first_line = content.split('\n').next().unwrap_or_default();
    let code_units: Vec<u16> = first_line.encode_utf16().take(NOTE_NAME_LENGTH).collect();
    String::from_utf16_lossy(&code_units)
}

/// What an index entry is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum IndexEntryKind {
    /// A table.
    Table,
    /// A group.
    Group,
    /// A note.
    Note,
}

/// One object of the light index (`IndexEntry` in `packages/core-protocol`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct IndexEntry {
    /// The object's id.
    pub id: Id,
    /// What the object is.
    pub kind: IndexEntryKind,
    /// Its name (a note's first line).
    pub name: String,
    /// The schema shown before a table's name; `None` in the default schema, in a dialect
    /// without schemas and for groups and notes (DB-09.3).
    pub schema_name: Option<String>,
    /// Left edge.
    pub x: f64,
    /// Top edge.
    pub y: f64,
    /// Width.
    pub w: f64,
    /// Height as drawn.
    pub h: f64,
    /// The group it is in, if any.
    pub group_id: Option<Id>,
    /// Its color, if any.
    pub color: Option<String>,
    /// Whether it is collapsed.
    pub collapsed: bool,
    /// Whether it is locked in place.
    pub locked: bool,
    /// A table's column count; 0 for groups and notes.
    pub column_count: usize,
    /// A table's height with key columns only; 0 for groups and notes.
    pub keys_h: f64,
}

/// The index entry of a table, group or note; `None` for other ids and for missing objects. For
/// many ids, use [`IndexEntries`]: this one looks the object up in every list.
pub fn index_entry_for(document: &Diagram, id: &str, view: ViewOptions) -> Option<IndexEntry> {
    let schema = &document.schema;
    if let Some(table) = schema.tables.iter().find(|table| table.id == id) {
        let foreign_key_columns = foreign_key_columns_of(document, id);
        return Some(table_index_entry(
            &document.layout,
            table,
            shown_schema_name(document, table.schema_id.as_deref()),
            view,
            &foreign_key_columns,
        ));
    }
    if let Some(group) = schema.groups.iter().find(|group| group.id == id) {
        return Some(group_index_entry(&document.layout, group));
    }
    schema
        .notes
        .iter()
        .find(|note| note.id == id)
        .map(|note| note_index_entry(&document.layout, note))
}

/// The index entries of many ids at once: each object, and each table's foreign key columns, is
/// found once, where [`index_entry_for`] searches every list for each id (a 5,000-table diagram
/// made `index.get`, `viewport.set` and `render.get` quadratic). An id finds what
/// `index_entry_for` finds: the first table with it, else the first group, else the first note.
#[derive(Debug)]
pub struct IndexEntries<'document> {
    layout: &'document Layout,
    view: ViewOptions,
    tables: HashMap<&'document str, &'document Table>,
    groups: HashMap<&'document str, &'document Group>,
    notes: HashMap<&'document str, &'document Note>,
    foreign_key_columns: HashMap<&'document str, HashSet<&'document str>>,
    schema_names: HashMap<&'document str, &'document str>,
}

impl<'document> IndexEntries<'document> {
    /// Finds every object of `document` once, for entries in `view`.
    pub fn new(document: &'document Diagram, view: ViewOptions) -> Self {
        Self {
            schema_names: shown_schema_names(document),
            ..Self::of(&document.schema, &document.layout, view)
        }
    }

    /// As `new`, for objects that are not a diagram yet (a parsed import's): no schema names.
    pub fn of(
        schema: &'document SchemaSection,
        layout: &'document Layout,
        view: ViewOptions,
    ) -> Self {
        fn first_by_id<'object, Object>(
            objects: &'object [Object],
            id_of: impl Fn(&'object Object) -> &'object str,
        ) -> HashMap<&'object str, &'object Object> {
            let mut by_id = HashMap::with_capacity(objects.len());
            for object in objects {
                by_id.entry(id_of(object)).or_insert(object);
            }
            by_id
        }
        let mut foreign_key_columns: HashMap<&str, HashSet<&str>> = HashMap::new();
        for relationship in &schema.relationships {
            foreign_key_columns
                .entry(relationship.from.table_id.as_str())
                .or_default()
                .extend(relationship.from.column_ids.iter().map(String::as_str));
        }
        Self {
            layout,
            view,
            tables: first_by_id(&schema.tables, |table| table.id.as_str()),
            groups: first_by_id(&schema.groups, |group| group.id.as_str()),
            notes: first_by_id(&schema.notes, |note| note.id.as_str()),
            foreign_key_columns,
            schema_names: HashMap::new(),
        }
    }

    /// The entry `index_entry_for` gives for `id`.
    pub fn entry_for(&self, id: &str) -> Option<IndexEntry> {
        if let Some(table) = self.tables.get(id) {
            let no_foreign_keys = HashSet::new();
            let foreign_key_columns = self.foreign_key_columns.get(id).unwrap_or(&no_foreign_keys);
            return Some(table_index_entry(
                self.layout,
                table,
                table
                    .schema_id
                    .as_deref()
                    .and_then(|schema_id| self.schema_names.get(schema_id).copied()),
                self.view,
                foreign_key_columns,
            ));
        }
        if let Some(group) = self.groups.get(id) {
            return Some(group_index_entry(self.layout, group));
        }
        self.notes
            .get(id)
            .map(|note| note_index_entry(self.layout, note))
    }
}

fn table_index_entry(
    layout: &Layout,
    table: &Table,
    schema_name: Option<&str>,
    view: ViewOptions,
    foreign_key_columns: &HashSet<&str>,
) -> IndexEntry {
    let id = table.id.as_str();
    let layout = layout.tables.get(id);
    let is_collapsed = layout.is_some_and(|layout| layout.collapsed);
    IndexEntry {
        id: id.to_string(),
        kind: IndexEntryKind::Table,
        name: table.name.clone(),
        schema_name: schema_name.map(str::to_string),
        x: layout.map_or(0.0, |layout| layout.x),
        y: layout.map_or(0.0, |layout| layout.y),
        w: layout.map_or(DEFAULT_TABLE_WIDTH, |layout| layout.width),
        h: table_height(table, is_collapsed, view),
        group_id: table.group_id.clone(),
        color: table.color.clone(),
        collapsed: is_collapsed,
        locked: layout.is_some_and(|layout| layout.locked),
        column_count: table.columns.len(),
        keys_h: key_columns_height(table, is_collapsed, foreign_key_columns, view),
    }
}

fn group_index_entry(layout: &Layout, group: &Group) -> IndexEntry {
    let id = group.id.as_str();
    let layout = layout.groups.get(id);
    let is_collapsed = layout.is_some_and(|layout| layout.collapsed);
    IndexEntry {
        id: id.to_string(),
        kind: IndexEntryKind::Group,
        name: group.name.clone(),
        schema_name: None,
        x: layout.map_or(0.0, |layout| layout.x),
        y: layout.map_or(0.0, |layout| layout.y),
        w: layout.map_or(DEFAULT_GROUP_SIZE.0, |layout| layout.width),
        h: if is_collapsed {
            TABLE_HEADER_HEIGHT
        } else {
            layout.map_or(DEFAULT_GROUP_SIZE.1, |layout| layout.height)
        },
        group_id: None,
        color: group.color.clone(),
        collapsed: is_collapsed,
        locked: false,
        column_count: 0,
        keys_h: 0.0,
    }
}

fn note_index_entry(layout: &Layout, note: &Note) -> IndexEntry {
    let id = note.id.as_str();
    let layout = layout.notes.get(id);
    IndexEntry {
        id: id.to_string(),
        kind: IndexEntryKind::Note,
        name: note_index_name(&note.content),
        schema_name: None,
        x: layout.map_or(0.0, |layout| layout.x),
        y: layout.map_or(0.0, |layout| layout.y),
        w: layout.map_or(DEFAULT_NOTE_SIZE.0, |layout| layout.width),
        h: layout.map_or(DEFAULT_NOTE_SIZE.1, |layout| layout.height),
        group_id: note.group_id.clone(),
        color: Some(note.color.clone()),
        collapsed: false,
        locked: false,
        column_count: 0,
        keys_h: 0.0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn note_names_are_the_first_line_cut_to_forty_code_units() {
        assert_eq!(note_index_name("Todo\nmore"), "Todo");
        assert_eq!(note_index_name(&"a".repeat(50)).len(), 40);
    }
}
