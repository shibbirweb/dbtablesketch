//! The version endpoints' wire shapes. A version's document travels as raw JSON in
//! `VersionWithDocumentBody`, never re-serialized.

use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;

use super::repository::{StoredVersion, VersionListEntry};
use crate::error::AppError;
use crate::features::diagrams::dto::wire_time;

/// `POST /api/diagrams/{diagram_id}/versions`'s body (VH-01.3). A missing name counts as empty.
#[derive(Debug, Deserialize)]
pub struct TagVersionRequest {
    /// The version's name.
    #[serde(default)]
    pub name: String,
    /// The version's note; left out or `null` when it has none.
    #[serde(default)]
    pub note: Option<String>,
    /// The revision just saved, which the version is a copy of.
    pub revision: i64,
}

/// A version without its document: tagging's 201 answer (VH-01.3) and one entry of the list
/// (VH-02.2).
#[derive(Debug, Serialize)]
pub struct VersionBody {
    /// The version's id, a UUID v7.
    pub version_id: String,
    /// The version's name.
    pub name: String,
    /// The version's note, empty when it has none.
    pub note: String,
    /// The diagram's revision the version was tagged from.
    pub revision: i64,
    /// When the version was tagged, as RFC 3339 text.
    pub created_at: String,
    /// The name the author has now; `null` when their account was deleted.
    pub author: Option<String>,
}

impl VersionBody {
    /// The wire shape of a listed version.
    pub fn from_entry(entry: VersionListEntry) -> Result<Self, AppError> {
        Ok(Self {
            version_id: entry.id,
            name: entry.name,
            note: entry.note,
            revision: entry.revision,
            created_at: wire_time(entry.created_at)?,
            author: entry.author_name,
        })
    }
}

/// `GET /api/diagrams/{diagram_id}/versions/{version_id}`'s 200 answer (VH-03.3): the list's
/// fields and the document as the stored JSON text.
#[derive(Debug, Serialize)]
pub struct VersionWithDocumentBody {
    /// The fields the list has.
    #[serde(flatten)]
    pub version: VersionBody,
    /// The document exactly as it was tagged.
    pub document: Box<RawValue>,
}

impl VersionWithDocumentBody {
    /// The wire shape of a stored version.
    pub fn from_stored(stored: StoredVersion) -> Result<Self, AppError> {
        Ok(Self {
            version: VersionBody::from_entry(stored.entry)?,
            document: RawValue::from_string(stored.document).map_err(AppError::internal)?,
        })
    }
}
