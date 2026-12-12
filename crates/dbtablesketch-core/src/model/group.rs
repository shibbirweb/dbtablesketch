//! Groups of tables and notes.

use serde::{Deserialize, Serialize};

use super::{Color, Id};

/// A named area that holds tables and notes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Group {
    /// The group's id.
    pub id: Id,
    /// The group's name.
    pub name: String,
    /// The group's color, or `None` for the default.
    #[serde(deserialize_with = "Option::deserialize")]
    pub color: Option<Color>,
    /// A free text comment.
    pub comment: String,
}
