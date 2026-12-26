//! Render data of one table, relationship, group or note (`tableRender`, `relationshipRender`,
//! `groupRender` and `noteRender` in `render-data.ts`). Positions and sizes come from the light
//! index entry, so the canvas draws the boxes culling and the minimap see.

use super::{
    ColumnRender, Detail, GroupRender, IndexRender, NoteRender, RelationshipEndRender,
    RelationshipRender, RenderContext, TableRender,
};
use crate::geometry::{ViewOptions, index_entry_for};
use crate::identity_columns::shown_identity;
use crate::index_names::index_display_name;
use crate::model::{Relationship, RelationshipEnd, Table};

/// A table's render data at `detail`; a stub is marked so the canvas knows it stands in for a
/// table outside the view rectangle.
pub fn table_render(
    context: &RenderContext<'_>,
    table: &Table,
    detail: Detail,
    is_stub: bool,
) -> TableRender {
    let document = context.document;
    let entry = context.index_entries.entry_for(&table.id);
    let layout = document.layout.tables.get(&table.id);
    let columns = table.columns.iter().map(|column| ColumnRender {
        id: column.id.clone(),
        name: column.name.clone(),
        column_type: context.canvas_type(&column.column_type, column.unsigned),
        primary_key: context.primary_key_columns.contains(column.id.as_str()),
        foreign_key: context.foreign_key_columns.contains(column.id.as_str()),
        unique: column.unique,
        indexed: context.indexed_columns.contains(column.id.as_str()),
        nullable: column.nullable,
        has_comment: !column.comment.is_empty(),
        comment: column.comment.clone(),
        enum_values: context.enum_values_of(&column.column_type),
        auto_increment: column.auto_increment || shown_identity(column, document.dialect).is_some(),
        identity: shown_identity(column, document.dialect),
        default: column.default.clone(),
        checks: column
            .checks
            .iter()
            .map(|check| check.expression.clone())
            .collect(),
    });
    let shown_columns = match detail {
        Detail::Full => columns.collect(),
        Detail::Keys => columns
            .filter(|column| column.primary_key || column.foreign_key)
            .collect(),
        Detail::Compact => Vec::new(),
    };
    let indexes = if detail == Detail::Full {
        table
            .indexes
            .iter()
            .map(|index| IndexRender {
                id: index.id.clone(),
                name: index_display_name(table, index),
                kind: index.kind,
            })
            .collect()
    } else {
        Vec::new()
    };
    TableRender {
        id: table.id.clone(),
        name: table.name.clone(),
        schema_name: entry.as_ref().and_then(|entry| entry.schema_name.clone()),
        color: table.color.clone(),
        x: entry.as_ref().map_or(0.0, |entry| entry.x),
        y: entry.as_ref().map_or(0.0, |entry| entry.y),
        w: entry.as_ref().map_or(0.0, |entry| entry.w),
        h: entry.as_ref().map_or(0.0, |entry| entry.h),
        collapsed: layout.is_some_and(|layout| layout.collapsed),
        locked: entry.as_ref().is_some_and(|entry| entry.locked),
        column_count: table.columns.len(),
        relationship_count: context
            .relationship_counts
            .get(table.id.as_str())
            .copied()
            .unwrap_or_default(),
        has_comment: !table.comment.is_empty(),
        comment: table.comment.clone(),
        group_id: table.group_id.clone(),
        columns: shown_columns,
        indexes,
        stub: is_stub,
    }
}

/// One end of a line: its table and its first column.
fn end_render(end: &RelationshipEnd) -> RelationshipEndRender {
    RelationshipEndRender {
        table_id: end.table_id.clone(),
        column_id: end.column_ids.first().cloned(),
    }
}

/// A relationship's render data, with its bend point and hand-shaped route from the layout.
pub fn relationship_render(
    context: &RenderContext<'_>,
    relationship: &Relationship,
) -> RelationshipRender {
    let layout = context.document.layout.relationships.get(&relationship.id);
    RelationshipRender {
        id: relationship.id.clone(),
        name: relationship.name.clone(),
        relationship_kind: relationship.kind,
        from: end_render(&relationship.from),
        to: end_render(&relationship.to),
        from_optional: relationship.from_optional,
        to_optional: relationship.to_optional,
        color: relationship.color.clone(),
        bend: layout.and_then(|layout| layout.bend.clone()),
        route: layout.and_then(|layout| layout.route.clone()),
        flow_reversed: layout.is_some_and(|layout| layout.flow_reversed),
    }
}

/// A group's render data; `None` when no group has the id.
pub fn group_render(context: &RenderContext<'_>, group_id: &str) -> Option<GroupRender> {
    let document = context.document;
    let group = document
        .schema
        .groups
        .iter()
        .find(|group| group.id == group_id)?;
    let entry = index_entry_for(document, group_id, ViewOptions::default())?;
    Some(GroupRender {
        id: group.id.clone(),
        name: group.name.clone(),
        color: group.color.clone(),
        x: entry.x,
        y: entry.y,
        w: entry.w,
        h: entry.h,
        collapsed: document
            .layout
            .groups
            .get(group_id)
            .is_some_and(|layout| layout.collapsed),
    })
}

/// A note's render data; `None` when no note has the id.
pub fn note_render(context: &RenderContext<'_>, note_id: &str) -> Option<NoteRender> {
    let document = context.document;
    let note = document
        .schema
        .notes
        .iter()
        .find(|note| note.id == note_id)?;
    let entry = index_entry_for(document, note_id, ViewOptions::default())?;
    Some(NoteRender {
        id: note.id.clone(),
        content: note.content.clone(),
        color: note.color.clone(),
        font_size: note.font_size,
        x: entry.x,
        y: entry.y,
        w: entry.w,
        h: entry.h,
    })
}
