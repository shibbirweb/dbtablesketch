//! Positions and sizes on the canvas, keyed by object id.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::Id;

/// Positions and sizes on the canvas, keyed by object id.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Layout {
    /// Every table's place.
    pub tables: BTreeMap<Id, TableLayout>,
    /// Every group's place.
    pub groups: BTreeMap<Id, GroupLayout>,
    /// Every note's place.
    pub notes: BTreeMap<Id, NoteLayout>,
    /// Only relationships whose line was dragged (RL-09.2), shaped by hand (RL-12) or whose
    /// flow was reversed (RL-04.2).
    pub relationships: BTreeMap<Id, RelationshipLayout>,
}

/// A table's place on the canvas.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TableLayout {
    /// The left edge, in canvas units.
    pub x: f64,
    /// The top edge, in canvas units.
    pub y: f64,
    /// The width, in canvas units.
    pub width: f64,
    /// Whether only the header shows.
    pub collapsed: bool,
    /// Whether the table stays where it is (TB-14, format version 3).
    pub locked: bool,
}

/// A group's place on the canvas.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GroupLayout {
    /// The left edge, in canvas units.
    pub x: f64,
    /// The top edge, in canvas units.
    pub y: f64,
    /// The width, in canvas units.
    pub width: f64,
    /// The height, in canvas units.
    pub height: f64,
    /// Whether only the header shows.
    pub collapsed: bool,
}

/// A note's place on the canvas.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct NoteLayout {
    /// The left edge, in canvas units.
    pub x: f64,
    /// The top edge, in canvas units.
    pub y: f64,
    /// The width, in canvas units.
    pub width: f64,
    /// The height, in canvas units.
    pub height: f64,
}

/// The point a dragged line is routed through, from the automatic route's middle.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Bend {
    /// The horizontal offset, in canvas units.
    pub dx: f64,
    /// The vertical offset, in canvas units.
    pub dy: f64,
}

/// A table side a line leaves or enters by.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RouteSide {
    /// The left side.
    Left,
    /// The right side.
    Right,
}

/// A line shaped by hand (RL-12, format version 4): the sides it leaves and enters by, the x of
/// each vertical run and the y of each horizontal run between them (one fewer), in absolute
/// canvas units.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RelationshipRoute {
    /// The side of the `from` table the line leaves by.
    pub from_side: RouteSide,
    /// The side of the `to` table the line enters by.
    pub to_side: RouteSide,
    /// The x of each vertical run.
    pub vertical_xs: Vec<f64>,
    /// The y of each horizontal run.
    pub horizontal_ys: Vec<f64>,
}

/// A relationship line's layout entry: at least one of its fields, and never both a bend and a
/// route.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RelationshipLayout {
    /// The point the line is routed through (RL-09.2), if it was dragged.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bend: Option<Bend>,
    /// The line's shape (RL-12), if it was shaped by hand.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub route: Option<RelationshipRoute>,
    /// Whether the line's dashes flow from the referenced column to the foreign key (RL-04.2).
    /// The file holds only `true`; the key is left out otherwise.
    #[serde(default, skip_serializing_if = "is_false")]
    pub flow_reversed: bool,
}

fn is_false(value: &bool) -> bool {
    !*value
}
