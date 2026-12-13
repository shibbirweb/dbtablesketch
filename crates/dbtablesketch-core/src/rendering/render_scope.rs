//! Render data for a set of objects, and the objects a view rectangle meets (`renderObjects` and
//! `objectsInRect` in `render-data.ts`). `render.get` renders a scope without stubs; the viewport
//! subscription renders the objects in its rectangle with stubs for far relationship ends.

use std::collections::{HashMap, HashSet};

use serde::Deserialize;

use super::object_render::{group_render, note_render};
use super::{Detail, RenderContext, RenderData, relationship_render, table_render};
use crate::geometry::{IndexEntries, IndexEntry, ViewOptions};
use crate::model::{Diagram, Id, Table};

/// A rectangle on the canvas, in diagram coordinates.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct Rect {
    /// Left edge.
    pub x: f64,
    /// Top edge.
    pub y: f64,
    /// Width, 0 or more.
    pub w: f64,
    /// Height, 0 or more.
    pub h: f64,
}

/// The objects a request covers (`Scope` in `render.ts`): the whole diagram, written `"all"`, or
/// the listed ids.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(untagged)]
pub enum Scope {
    /// Every object of the diagram.
    All(AllObjects),
    /// The listed objects.
    Ids {
        /// The objects' ids.
        ids: Vec<Id>,
    },
}

/// The text `"all"` of a scope that covers the whole diagram.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum AllObjects {
    /// `"all"`.
    All,
}

/// Whether an object's box meets the rectangle (touching edges count).
fn intersects(entry: &IndexEntry, rect: &Rect) -> bool {
    entry.x <= rect.x + rect.w
        && entry.x + entry.w >= rect.x
        && entry.y <= rect.y + rect.h
        && entry.y + entry.h >= rect.y
}

/// Render data for a set of tables, groups and notes (groups first, then tables, then notes, in
/// the diagram's order), plus every relationship touching those tables. With `with_stubs`, a
/// relationship's far table outside the set comes along as compact render data marked `stub`
/// (the canvas needs both ends to draw a line); without it, only relationships between tables in
/// the set are included (image export).
pub fn render_objects(
    context: &RenderContext<'_>,
    object_ids: &HashSet<&str>,
    detail: Detail,
    with_stubs: bool,
) -> Vec<RenderData> {
    let schema = &context.document.schema;
    let mut render = Vec::new();
    for group in &schema.groups {
        if object_ids.contains(group.id.as_str())
            && let Some(group_data) = group_render(context, &group.id)
        {
            render.push(RenderData::Group(group_data));
        }
    }
    let tables_by_id: HashMap<&str, &Table> = schema
        .tables
        .iter()
        .map(|table| (table.id.as_str(), table))
        .collect();
    for table in &schema.tables {
        if object_ids.contains(table.id.as_str()) {
            render.push(RenderData::Table(table_render(
                context, table, detail, false,
            )));
        }
    }
    for note in &schema.notes {
        if object_ids.contains(note.id.as_str())
            && let Some(note_data) = note_render(context, &note.id)
        {
            render.push(RenderData::Note(note_data));
        }
    }
    let mut stub_ids: HashSet<&str> = HashSet::new();
    for relationship in &schema.relationships {
        let from_table = relationship.from.table_id.as_str();
        let to_table = relationship.to.table_id.as_str();
        let has_from = object_ids.contains(from_table);
        let has_to = object_ids.contains(to_table);
        let is_included = if with_stubs {
            has_from || has_to
        } else {
            has_from && has_to
        };
        if !is_included {
            continue;
        }
        for far_table_id in [from_table, to_table] {
            if !object_ids.contains(far_table_id)
                && stub_ids.insert(far_table_id)
                && let Some(far_table) = tables_by_id.get(far_table_id)
            {
                render.push(RenderData::Table(table_render(
                    context,
                    far_table,
                    Detail::Compact,
                    true,
                )));
            }
        }
        render.push(RenderData::Relationship(relationship_render(
            context,
            relationship,
        )));
    }
    render
}

/// Tables, groups and notes whose box meets the rectangle, and the groups of those members.
pub fn objects_in_rect<'document>(
    document: &'document Diagram,
    rect: &Rect,
    view: ViewOptions,
) -> HashSet<&'document str> {
    let schema = &document.schema;
    let tables = schema
        .tables
        .iter()
        .map(|table| (&table.id, table.group_id.as_ref()));
    let notes = schema
        .notes
        .iter()
        .map(|note| (&note.id, note.group_id.as_ref()));
    let groups = schema.groups.iter().map(|group| (&group.id, None));
    let index_entries = IndexEntries::new(document, view);
    let mut inside = HashSet::new();
    for (id, group_id) in tables.chain(notes).chain(groups) {
        let Some(entry) = index_entries.entry_for(id) else {
            continue;
        };
        if intersects(&entry, rect) {
            inside.insert(id.as_str());
            if let Some(group_id) = group_id {
                inside.insert(group_id.as_str());
            }
        }
    }
    inside
}

/// The ids of every group, table and note, the scope `all` renders.
pub fn every_object_id(document: &Diagram) -> Vec<&Id> {
    let schema = &document.schema;
    schema
        .groups
        .iter()
        .map(|group| &group.id)
        .chain(schema.tables.iter().map(|table| &table.id))
        .chain(schema.notes.iter().map(|note| &note.id))
        .collect()
}
