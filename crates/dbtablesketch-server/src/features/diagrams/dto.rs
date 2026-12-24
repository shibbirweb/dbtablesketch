//! The diagram endpoints' wire shapes (decision D7). The documents themselves travel as the
//! request body and as raw JSON in `DiagramBody`, never re-serialized.

use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use super::repository::DiagramListEntry;
use crate::error::AppError;
use crate::features::sharing::dto::DiagramAccessBody;

/// `POST /api/diagrams`'s 201 answer (SV-06.1).
#[derive(Debug, Serialize)]
pub struct CreatedDiagramBody {
    /// The document's `id`.
    pub id: String,
    /// The stored revision, 1.
    pub revision: i64,
    /// When the diagram was created, as RFC 3339 text.
    pub updated_at: String,
}

/// `PUT /api/diagrams/{diagram_id}`'s 200 answer (SV-06.3).
#[derive(Debug, Serialize)]
pub struct SavedDiagramBody {
    /// The new revision.
    pub revision: i64,
    /// When the diagram was saved, as RFC 3339 text.
    pub updated_at: String,
    /// `visibility` and `share_id`, so a tab learns of a change made in another one (SH-04.2).
    #[serde(flatten)]
    pub access: DiagramAccessBody,
}

/// `GET /api/diagrams/{diagram_id}`'s 200 answer (SV-06.2): the document as the stored JSON text.
#[derive(Debug, Serialize)]
pub struct DiagramBody {
    /// The stored revision.
    pub revision: i64,
    /// When the diagram was last saved, as RFC 3339 text.
    pub updated_at: String,
    /// `visibility` and `share_id` (SH-01.1).
    #[serde(flatten)]
    pub access: DiagramAccessBody,
    /// The document exactly as it was last saved.
    pub document: Box<RawValue>,
}

/// One diagram in `GET /api/diagrams`'s 200 answer (SV-06.6, SV-06.12): the fields the list
/// shows, never the document.
#[derive(Debug, Serialize)]
pub struct DiagramListItemBody {
    /// The document's `id`.
    pub id: String,
    /// The diagram's name.
    pub name: String,
    /// The diagram's description, empty when it has none.
    pub description: String,
    /// The diagram's SQL dialect, `postgresql` for example.
    pub dialect: String,
    /// The stored revision.
    pub revision: i64,
    /// How many tables the diagram has.
    pub table_count: i64,
    /// When the diagram was created, as RFC 3339 text.
    pub created_at: String,
    /// When the diagram was last saved, as RFC 3339 text.
    pub updated_at: String,
    /// The revision the stored thumbnail was made from; `null` without a thumbnail.
    pub thumbnail_revision: Option<i64>,
    /// Whether the signed-in user marked the diagram as a favorite.
    pub is_favorite: bool,
    /// `visibility` and `share_id` (SH-01.1).
    #[serde(flatten)]
    pub access: DiagramAccessBody,
}

impl DiagramListItemBody {
    /// The list item of a stored diagram.
    pub fn from_entry(entry: DiagramListEntry) -> Result<Self, AppError> {
        Ok(Self {
            id: entry.id,
            name: entry.list_fields.name,
            description: entry.list_fields.description,
            dialect: entry.list_fields.dialect,
            revision: entry.revision,
            table_count: entry.list_fields.table_count,
            created_at: wire_time(entry.created_at)?,
            updated_at: wire_time(entry.updated_at)?,
            thumbnail_revision: entry.thumbnail_revision,
            is_favorite: entry.is_favorite,
            access: entry.access.into(),
        })
    }
}

/// `PUT /api/diagrams/{diagram_id}`'s query: the revision the save started from.
#[derive(Debug, Deserialize)]
pub struct SaveQuery {
    /// The revision the editor opened or last saved.
    pub base_revision: i64,
}

/// `PUT /api/diagrams/{diagram_id}/thumbnail`'s query: the revision the thumbnail was made from.
#[derive(Debug, Deserialize)]
pub struct ThumbnailQuery {
    /// The diagram's revision the editor rendered the thumbnail from.
    pub revision: i64,
}

/// A time as the API writes it, RFC 3339 text.
pub fn wire_time(time: OffsetDateTime) -> Result<String, AppError> {
    time.format(&Rfc3339).map_err(AppError::internal)
}
