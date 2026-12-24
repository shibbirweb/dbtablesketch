//! Where an import goes (CV-06; `import-placement.ts`): laid out by its relationships as Reset
//! all positions lays a diagram out, and placed as one block beside the tables on the canvas it
//! links to, else right of the whole diagram. Both happen when the import is applied, since table
//! heights depend on the session's view (D12 of the import-into-diagram plan).

use std::borrow::Cow;
use std::collections::HashSet;

use super::{FIRST_IMPORT_POSITION, ParsedImport};
use crate::geometry::{IndexEntries, ViewOptions};
use crate::model::{Diagram, Layout, Relationship, SchemaSection};
use crate::tools::tidy_layout::javascript_round;
use crate::tools::tidy_positions;

/// The space between an import and what it stands beside (D13).
const IMPORT_GAP: f64 = 80.0;

/// The import's layout with its tables laid out by their relationships (CV-06.3). Our own files
/// keep their positions (IM-11.3).
pub(super) fn laid_out(
    parsed: &ParsedImport,
    view: ViewOptions,
    snap_step: Option<f64>,
) -> Cow<'_, Layout> {
    if parsed.is_our_own_file() {
        return Cow::Borrowed(&parsed.layout);
    }
    let mut layout = parsed.layout.clone();
    for position in tidy_positions(&parsed.schema, &parsed.layout, view, snap_step) {
        if let Some(table_layout) = layout.tables.get_mut(position.id) {
            (table_layout.x, table_layout.y) = (position.x, position.y);
        }
    }
    Cow::Owned(layout)
}

/// The edges of an object, or of several.
#[derive(Clone, Copy)]
struct Edges {
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
}

impl Edges {
    fn overlaps(self, other: Self) -> bool {
        self.left < other.right
            && other.left < self.right
            && self.top < other.bottom
            && other.top < self.bottom
    }
}

/// The edges of every table, group and note as the canvas draws them, by id, without `leave_out`.
fn edges_of<'schema>(
    schema: &'schema SchemaSection,
    layout: &Layout,
    view: ViewOptions,
    leave_out: &HashSet<&str>,
) -> Vec<(&'schema str, Edges)> {
    let entries = IndexEntries::of(schema, layout, view);
    let table_ids = schema.tables.iter().map(|table| &table.id);
    let group_ids = schema.groups.iter().map(|group| &group.id);
    let note_ids = schema.notes.iter().map(|note| &note.id);
    table_ids
        .chain(group_ids)
        .chain(note_ids)
        .map(String::as_str)
        .filter(|id| !leave_out.contains(id))
        .filter_map(|id| {
            let entry = entries.entry_for(id)?;
            let edges = Edges {
                left: entry.x,
                top: entry.y,
                right: entry.x + entry.w,
                bottom: entry.y + entry.h,
            };
            Some((id, edges))
        })
        .collect()
}

/// The edges around all of them; `None` without any.
fn edges_around(edges: impl Iterator<Item = Edges>) -> Option<Edges> {
    edges.reduce(|around, next| Edges {
        left: around.left.min(next.left),
        top: around.top.min(next.top),
        right: around.right.max(next.right),
        bottom: around.bottom.max(next.bottom),
    })
}

/// What decides where an import goes.
pub(crate) struct ImportPlacement<'request> {
    pub document: &'request Diagram,
    /// The imported objects.
    pub schema: &'request SchemaSection,
    /// Their layout, already laid out.
    pub layout: &'request Layout,
    /// The relationships to tables on the canvas (`links_to_diagram`).
    pub links: &'request [Relationship],
    /// What Override deletes.
    pub leave_out: &'request HashSet<&'request str>,
    pub view: ViewOptions,
    pub snap_step: Option<f64>,
}

/// Where the top left corner of the import's block goes. It moves by whole grid steps, away from
/// what it stands beside, so positions on the grid stay on it and the space is the gap or up to
/// one step more.
pub(crate) fn import_position(placement: &ImportPlacement<'_>) -> (f64, f64) {
    let view = placement.view;
    let imported = edges_of(placement.schema, placement.layout, view, &HashSet::new());
    let Some(block) = edges_around(imported.into_iter().map(|(_, edges)| edges)) else {
        return FIRST_IMPORT_POSITION;
    };
    let step = placement.snap_step.unwrap_or(1.0);
    let moved_to =
        |target: f64, from: f64, round: fn(f64) -> f64| from + round((target - from) / step) * step;
    let across = |target: f64, round: fn(f64) -> f64| moved_to(target, block.left, round);
    let down = |target: f64, round: fn(f64) -> f64| moved_to(target, block.top, round);

    let document = placement.document;
    let canvas = edges_of(
        &document.schema,
        &document.layout,
        view,
        placement.leave_out,
    );
    let Some(diagram) = edges_around(canvas.iter().map(|(_, edges)| *edges)) else {
        let (x, y) = FIRST_IMPORT_POSITION;
        return (across(x, javascript_round), down(y, javascript_round));
    };
    let linked_ids: HashSet<&str> = placement
        .links
        .iter()
        .map(|link| link.to.table_id.as_str())
        .collect();
    let is_linked = |(id, _): &&(&str, Edges)| linked_ids.contains(id);
    if let Some(linked) = edges_around(canvas.iter().filter(is_linked).map(|(_, edges)| *edges)) {
        let (width, height) = (block.right - block.left, block.bottom - block.top);
        let level_top = down(linked.top, javascript_round);
        let level_left = across(linked.left, javascript_round);
        let beside_linked = [
            (across(linked.right + IMPORT_GAP, f64::ceil), level_top),
            (level_left, down(linked.bottom + IMPORT_GAP, f64::ceil)),
            (
                across(linked.left - IMPORT_GAP - width, f64::floor),
                level_top,
            ),
            (
                level_left,
                down(linked.top - IMPORT_GAP - height, f64::floor),
            ),
        ];
        let is_free = |(x, y): &(f64, f64)| {
            let placed = Edges {
                left: *x,
                top: *y,
                right: x + width,
                bottom: y + height,
            };
            !canvas.iter().any(|(_, edges)| edges.overlaps(placed))
        };
        if let Some(free) = beside_linked.into_iter().find(is_free) {
            return free;
        }
    }
    (
        across(diagram.right + IMPORT_GAP, f64::ceil),
        down(diagram.top, javascript_round),
    )
}
