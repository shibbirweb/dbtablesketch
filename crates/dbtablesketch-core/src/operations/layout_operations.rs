//! Layout operations (`layout-operations.ts` in the TypeScript core): positions, sizes,
//! collapsing, locking and the shape of relationship lines. They change only the layout section,
//! so they never mark the schema as changed (`06-data-model.md`, Principles).
//!
//! A layout entry the file did not have is created with its defaults first, as the TypeScript
//! core does; each change writes the whole entry through the recorder, so undo puts back the old
//! entry or removes the new one.

use std::collections::BTreeMap;

use serde_json::{Map, Value, json};

use super::{Operation, OperationContext};
use crate::defaults::DEFAULT_TABLE_WIDTH;
use crate::document_lookup::{ObjectKind, collect_object_ids, require_relationship};
use crate::field_checks::is_finite_number;
use crate::geometry::{DEFAULT_GROUP_SIZE, DEFAULT_NOTE_SIZE};
use crate::model::{
    Bend, Diagram, GroupLayout, Id, NoteLayout, RelationshipLayout, RelationshipRoute, RouteSide,
    TableLayout,
};
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};

/// The kinds of objects with a layout entry of their own.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum LayoutKind {
    Table,
    Group,
    Note,
}

/// `{ id }` for a failure's details; an id left out leaves the details empty, as JSON drops an
/// undefined field.
fn id_details(id: Option<&Value>) -> Map<String, Value> {
    id.map(|id| ("id".to_string(), id.clone()))
        .into_iter()
        .collect()
}

/// The kind of object an id names, when it has a position and a size (`layoutKindOf`).
fn layout_kind_of(document: &Diagram, id: Option<&Value>) -> Result<LayoutKind, CoreFailure> {
    let kind = id
        .and_then(Value::as_str)
        .and_then(|id| collect_object_ids(document).get(id).copied());
    match kind {
        Some(ObjectKind::Table) => Ok(LayoutKind::Table),
        Some(ObjectKind::Group) => Ok(LayoutKind::Group),
        Some(ObjectKind::Note) => Ok(LayoutKind::Note),
        Some(other) => Err(CoreFailure::with_details(
            ErrorCode::InvalidOp,
            format!("A {} has no position or size of its own", other.name()),
            id_details(id),
        )),
        None => Err(CoreFailure::with_details(
            ErrorCode::NotFound,
            format!("Object {} does not exist", javascript_text(id)),
            id_details(id),
        )),
    }
}

fn table_layouts(document: &mut Diagram) -> &mut BTreeMap<Id, TableLayout> {
    &mut document.layout.tables
}

fn group_layouts(document: &mut Diagram) -> &mut BTreeMap<Id, GroupLayout> {
    &mut document.layout.groups
}

fn note_layouts(document: &mut Diagram) -> &mut BTreeMap<Id, NoteLayout> {
    &mut document.layout.notes
}

fn relationship_layouts(document: &mut Diagram) -> &mut BTreeMap<Id, RelationshipLayout> {
    &mut document.layout.relationships
}

/// The layout a table gets when the file had none.
pub fn default_table_layout() -> TableLayout {
    TableLayout {
        x: 0.0,
        y: 0.0,
        width: DEFAULT_TABLE_WIDTH,
        collapsed: false,
        locked: false,
    }
}

fn default_group_layout() -> GroupLayout {
    GroupLayout {
        x: 0.0,
        y: 0.0,
        width: DEFAULT_GROUP_SIZE.0,
        height: DEFAULT_GROUP_SIZE.1,
        collapsed: false,
    }
}

fn default_note_layout() -> NoteLayout {
    NoteLayout {
        x: 0.0,
        y: 0.0,
        width: DEFAULT_NOTE_SIZE.0,
        height: DEFAULT_NOTE_SIZE.1,
    }
}

/// Changes an object's layout entry (created from `default` when the file had none) and writes
/// it back through the recorder.
fn change_layout_entry<Entry: Clone + 'static>(
    context: &mut OperationContext<'_>,
    locate: fn(&mut Diagram) -> &mut BTreeMap<Id, Entry>,
    id: &str,
    default: fn() -> Entry,
    change: impl FnOnce(&mut Entry),
) {
    let mut entry = locate(context.document)
        .get(id)
        .cloned()
        .unwrap_or_else(default);
    change(&mut entry);
    context
        .recorder
        .set_entry(context.document, locate, id.to_string(), entry);
}

/// A width or height: a number above 0 (`requireSize`).
fn require_size(value: Option<&Value>, field: &str) -> Result<f64, CoreFailure> {
    value
        .filter(|value| is_finite_number(value))
        .and_then(Value::as_f64)
        .filter(|size| *size > 0.0)
        .ok_or_else(|| {
            CoreFailure::with_details(
                ErrorCode::InvalidOp,
                format!("{field} must be a number above 0"),
                Map::from_iter([("field".to_string(), json!(field))]),
            )
        })
}

/// The ids and the flag of `layout.collapse` and `layout.lock`; `None` when either is missing.
fn ids_and_flag<'operation>(
    operation: &'operation Map<String, Value>,
    flag: &str,
) -> Option<(&'operation Vec<Value>, bool)> {
    let ids = operation.get("ids").and_then(Value::as_array)?;
    let flag = operation.get(flag).and_then(Value::as_bool)?;
    Some((ids, flag))
}

/// A number as JavaScript's `Math.round` gives it: halves round up, toward positive infinity.
fn javascript_round(value: f64) -> f64 {
    (value + 0.5).floor()
}

fn route_side(value: Option<&Value>) -> Option<RouteSide> {
    match value.and_then(Value::as_str) {
        Some("left") => Some(RouteSide::Left),
        Some("right") => Some(RouteSide::Right),
        _ => None,
    }
}

fn number_list(value: Option<&Value>) -> Option<Vec<f64>> {
    value
        .and_then(Value::as_array)?
        .iter()
        .map(|number| {
            Some(number)
                .filter(|number| is_finite_number(number))?
                .as_f64()
        })
        .collect()
}

/// A route as the file stores it, whole numbers as the design preview keeps them, or a failure
/// when it is not one: two sides, left or right, and one horizontal run fewer than vertical runs
/// (`checkedRoute`).
fn checked_route(route: &Value, relationship_id: &str) -> Result<RelationshipRoute, CoreFailure> {
    let checked = (|| {
        let from_side = route_side(route.get("from_side"))?;
        let to_side = route_side(route.get("to_side"))?;
        let vertical_xs = number_list(route.get("vertical_xs"))?;
        let horizontal_ys = number_list(route.get("horizontal_ys"))?;
        if horizontal_ys.len() != vertical_xs.len().saturating_sub(1) {
            return None;
        }
        Some(RelationshipRoute {
            from_side,
            to_side,
            vertical_xs: vertical_xs.into_iter().map(javascript_round).collect(),
            horizontal_ys: horizontal_ys.into_iter().map(javascript_round).collect(),
        })
    })();
    checked.ok_or_else(|| {
        CoreFailure::with_details(
            ErrorCode::InvalidOp,
            "layout.route: route must be null or from_side and to_side (left or right), vertical_xs and one fewer horizontal_ys",
            Map::from_iter([("id".to_string(), json!(relationship_id))]),
        )
    })
}

/// Puts a line back on its automatic route: removes its bend and its route, keeping a reversed
/// flow; an entry left with nothing is removed (`resetLine`).
fn reset_line(context: &mut OperationContext<'_>, relationship_id: &str) {
    let Some(entry) = context.document.layout.relationships.get(relationship_id) else {
        return;
    };
    if entry.flow_reversed {
        let entry = RelationshipLayout {
            bend: None,
            route: None,
            flow_reversed: true,
        };
        context.recorder.set_entry(
            context.document,
            relationship_layouts,
            relationship_id.to_string(),
            entry,
        );
    } else {
        context
            .recorder
            .remove_entry(context.document, relationship_layouts, relationship_id);
    }
}

/// The shape a line takes: a bend or a route, never both.
enum LineShape {
    Bend(Bend),
    Route(RelationshipRoute),
}

/// Sets one shape of a line and removes the other (`placeLineShape`).
fn place_line_shape(context: &mut OperationContext<'_>, relationship_id: &str, shape: LineShape) {
    let mut entry = context
        .document
        .layout
        .relationships
        .get(relationship_id)
        .cloned()
        .unwrap_or(RelationshipLayout {
            bend: None,
            route: None,
            flow_reversed: false,
        });
    match shape {
        LineShape::Bend(bend) => {
            entry.route = None;
            entry.bend = Some(bend);
        }
        LineShape::Route(route) => {
            entry.bend = None;
            entry.route = Some(route);
        }
    }
    context.recorder.set_entry(
        context.document,
        relationship_layouts,
        relationship_id.to_string(),
        entry,
    );
}

/// The relationship an operation names, with the ids a change to its line touches: the line is
/// drawn from its tables, so touching them brings it into `changed.upserted` (`touchLine`).
fn line_of(
    context: &OperationContext<'_>,
    operation: &Map<String, Value>,
) -> Result<[Id; 3], CoreFailure> {
    let position = require_relationship(context.document, operation.get("id"))?;
    let relationship = &context.document.schema.relationships[position];
    Ok([
        relationship.id.clone(),
        relationship.from.table_id.clone(),
        relationship.to.table_id.clone(),
    ])
}

/// `layout.move { moves: [{ id, x, y }] }`: tables, groups and notes.
pub struct LayoutMove;

impl Operation for LayoutMove {
    fn name(&self) -> &'static str {
        "layout.move"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let Some(moves) = operation.get("moves").and_then(Value::as_array) else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                "layout.move: moves must be a list",
            ));
        };
        for placement in moves {
            let position = placement
                .as_object()
                .zip(placement.get("x").filter(|x| is_finite_number(x)))
                .zip(placement.get("y").filter(|y| is_finite_number(y)));
            let Some(((_, x), y)) = position else {
                return Err(CoreFailure::new(
                    ErrorCode::InvalidOp,
                    "layout.move: every move needs an id and finite x and y",
                ));
            };
            let (x, y) = (x.as_f64().unwrap_or(0.0), y.as_f64().unwrap_or(0.0));
            let id_value = placement.get("id");
            let kind = layout_kind_of(context.document, id_value)?;
            let id = id_value.and_then(Value::as_str).unwrap_or_default();
            match kind {
                LayoutKind::Table => {
                    change_layout_entry(
                        context,
                        table_layouts,
                        id,
                        default_table_layout,
                        |entry| {
                            entry.x = x;
                            entry.y = y;
                        },
                    );
                }
                LayoutKind::Group => {
                    change_layout_entry(
                        context,
                        group_layouts,
                        id,
                        default_group_layout,
                        |entry| {
                            entry.x = x;
                            entry.y = y;
                        },
                    );
                }
                LayoutKind::Note => {
                    change_layout_entry(context, note_layouts, id, default_note_layout, |entry| {
                        entry.x = x;
                        entry.y = y;
                    });
                }
            }
            context.change.touch([id]);
        }
        Ok(())
    }
}

/// `layout.resize { id, width, height? }`: a table's width, or a group's or note's size.
pub struct LayoutResize;

impl Operation for LayoutResize {
    fn name(&self) -> &'static str {
        "layout.resize"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let id_value = operation.get("id");
        let kind = layout_kind_of(context.document, id_value)?;
        let id = id_value.and_then(Value::as_str).unwrap_or_default();
        let width = require_size(operation.get("width"), "width")?;
        let height = match operation.get("height") {
            None => None,
            Some(_) if kind == LayoutKind::Table => {
                return Err(CoreFailure::with_details(
                    ErrorCode::InvalidOp,
                    "A table's height comes from its columns",
                    id_details(id_value),
                ));
            }
            Some(height) => Some(require_size(Some(height), "height")?),
        };
        match kind {
            LayoutKind::Table => {
                change_layout_entry(context, table_layouts, id, default_table_layout, |entry| {
                    entry.width = width;
                });
            }
            LayoutKind::Group => {
                change_layout_entry(context, group_layouts, id, default_group_layout, |entry| {
                    entry.width = width;
                    entry.height = height.unwrap_or(entry.height);
                });
            }
            LayoutKind::Note => {
                change_layout_entry(context, note_layouts, id, default_note_layout, |entry| {
                    entry.width = width;
                    entry.height = height.unwrap_or(entry.height);
                });
            }
        }
        context.change.touch([id]);
        Ok(())
    }
}

/// `layout.collapse { ids, collapsed }`: tables and groups.
pub struct LayoutCollapse;

impl Operation for LayoutCollapse {
    fn name(&self) -> &'static str {
        "layout.collapse"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let Some((ids, collapsed)) = ids_and_flag(operation, "collapsed") else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                "layout.collapse needs a list of ids and collapsed",
            ));
        };
        for id_value in ids {
            let kind = layout_kind_of(context.document, Some(id_value))?;
            let id = id_value.as_str().unwrap_or_default();
            match kind {
                LayoutKind::Note => {
                    return Err(CoreFailure::with_details(
                        ErrorCode::InvalidOp,
                        "A note cannot be collapsed",
                        id_details(Some(id_value)),
                    ));
                }
                LayoutKind::Table => {
                    change_layout_entry(
                        context,
                        table_layouts,
                        id,
                        default_table_layout,
                        |entry| {
                            entry.collapsed = collapsed;
                        },
                    );
                }
                LayoutKind::Group => {
                    change_layout_entry(
                        context,
                        group_layouts,
                        id,
                        default_group_layout,
                        |entry| {
                            entry.collapsed = collapsed;
                        },
                    );
                }
            }
            context.change.touch([id]);
        }
        Ok(())
    }
}

/// `layout.lock { ids, locked }`: tables only.
pub struct LayoutLock;

impl Operation for LayoutLock {
    fn name(&self) -> &'static str {
        "layout.lock"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let Some((ids, locked)) = ids_and_flag(operation, "locked") else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                "layout.lock needs a list of ids and locked",
            ));
        };
        for id_value in ids {
            let kind = layout_kind_of(context.document, Some(id_value))?;
            if kind != LayoutKind::Table {
                let kind_name = if kind == LayoutKind::Group {
                    "group"
                } else {
                    "note"
                };
                return Err(CoreFailure::with_details(
                    ErrorCode::InvalidOp,
                    format!("Only tables can be locked, not a {kind_name}"),
                    id_details(Some(id_value)),
                ));
            }
            let id = id_value.as_str().unwrap_or_default();
            change_layout_entry(context, table_layouts, id, default_table_layout, |entry| {
                entry.locked = locked;
            });
            context.change.touch([id]);
        }
        Ok(())
    }
}

/// `layout.bend { id, bend }`: a bent line, or `null` for the automatic route.
pub struct LayoutBend;

impl Operation for LayoutBend {
    fn name(&self) -> &'static str {
        "layout.bend"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let line = line_of(context, operation)?;
        let relationship_id = line[0].as_str();
        let bend = operation.get("bend");
        let offset = |field: &str| {
            bend.filter(|bend| bend.is_object())
                .and_then(|bend| bend.get(field))
                .filter(|value| is_finite_number(value))
                .and_then(Value::as_f64)
        };
        if bend.is_some_and(Value::is_null) {
            reset_line(context, relationship_id);
        } else if let (Some(dx), Some(dy)) = (offset("dx"), offset("dy")) {
            place_line_shape(context, relationship_id, LineShape::Bend(Bend { dx, dy }));
        } else {
            return Err(CoreFailure::with_details(
                ErrorCode::InvalidOp,
                "layout.bend: bend must be null or finite dx and dy",
                Map::from_iter([("id".to_string(), json!(relationship_id))]),
            ));
        }
        context.change.touch(line.iter().map(String::as_str));
        Ok(())
    }
}

/// `layout.route { id, route }`: a line drawn along its own runs, or `null` for the automatic
/// route.
pub struct LayoutRoute;

impl Operation for LayoutRoute {
    fn name(&self) -> &'static str {
        "layout.route"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let line = line_of(context, operation)?;
        let relationship_id = line[0].as_str();
        match operation.get("route") {
            Some(Value::Null) => reset_line(context, relationship_id),
            route => {
                let route = checked_route(route.unwrap_or(&Value::Null), relationship_id)?;
                place_line_shape(context, relationship_id, LineShape::Route(route));
            }
        }
        context.change.touch(line.iter().map(String::as_str));
        Ok(())
    }
}

/// `layout.flow { id, reversed }`: which way the line's flow runs.
pub struct LayoutFlow;

impl Operation for LayoutFlow {
    fn name(&self) -> &'static str {
        "layout.flow"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let line = line_of(context, operation)?;
        let relationship_id = line[0].as_str();
        let Some(reversed) = operation.get("reversed").and_then(Value::as_bool) else {
            return Err(CoreFailure::with_details(
                ErrorCode::InvalidOp,
                "layout.flow: reversed must be true or false",
                Map::from_iter([("id".to_string(), json!(relationship_id))]),
            ));
        };
        let entry = context
            .document
            .layout
            .relationships
            .get(relationship_id)
            .cloned();
        match entry {
            _ if reversed => {
                let mut entry = entry.unwrap_or(RelationshipLayout {
                    bend: None,
                    route: None,
                    flow_reversed: false,
                });
                entry.flow_reversed = true;
                context.recorder.set_entry(
                    context.document,
                    relationship_layouts,
                    relationship_id.to_string(),
                    entry,
                );
            }
            Some(mut entry) if entry.bend.is_some() || entry.route.is_some() => {
                entry.flow_reversed = false;
                context.recorder.set_entry(
                    context.document,
                    relationship_layouts,
                    relationship_id.to_string(),
                    entry,
                );
            }
            Some(_) => {
                context.recorder.remove_entry(
                    context.document,
                    relationship_layouts,
                    relationship_id,
                );
            }
            None => {}
        }
        context.change.touch(line.iter().map(String::as_str));
        Ok(())
    }
}
