//! Sticky notes.

use serde::{Deserialize, Serialize};

use super::Id;

/// One of the note palette's names (SN-02).
pub type NoteColor = String;

/// The text size of a note.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FontSize {
    /// Small.
    S,
    /// Medium.
    M,
    /// Large.
    L,
    /// Extra large.
    Xl,
}

/// A sticky note on the canvas.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Note {
    /// The note's id.
    pub id: Id,
    /// The note's name, if any.
    #[serde(deserialize_with = "Option::deserialize")]
    pub name: Option<String>,
    /// The note's text.
    pub content: String,
    /// The note's palette color.
    pub color: NoteColor,
    /// The text size.
    pub font_size: FontSize,
    /// The group the note is in, if any.
    #[serde(deserialize_with = "Option::deserialize")]
    pub group_id: Option<Id>,
}
