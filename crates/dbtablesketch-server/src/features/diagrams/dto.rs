//! The diagram endpoints' wire shapes (decision D7). The documents themselves travel as the
//! request body and as raw JSON in `DiagramBody`, never re-serialized.

use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::error::AppError;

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
}

/// `GET /api/diagrams/{diagram_id}`'s 200 answer (SV-06.2): the document as the stored JSON text.
#[derive(Debug, Serialize)]
pub struct DiagramBody {
    /// The stored revision.
    pub revision: i64,
    /// When the diagram was last saved, as RFC 3339 text.
    pub updated_at: String,
    /// The document exactly as it was last saved.
    pub document: Box<RawValue>,
}

/// `PUT /api/diagrams/{diagram_id}`'s query: the revision the save started from.
#[derive(Debug, Deserialize)]
pub struct SaveQuery {
    /// The revision the editor opened or last saved.
    pub base_revision: i64,
}

/// A time as the API writes it, RFC 3339 text.
pub fn wire_time(time: OffsetDateTime) -> Result<String, AppError> {
    time.format(&Rfc3339).map_err(AppError::internal)
}
