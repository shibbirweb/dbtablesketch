//! The sharing endpoints' wire shapes (decision D21).

use serde::{Deserialize, Serialize};
use serde_json::Value;
use serde_json::value::RawValue;

use super::repository::{DiagramAccess, SharedDiagram};
use crate::error::AppError;
use crate::features::diagrams::dto::wire_time;

/// `PUT /api/diagrams/{diagram_id}/visibility`'s body.
#[derive(Debug, Deserialize)]
pub struct VisibilityRequest {
    /// `private` or `public`; any JSON value is read, so a wrong one has its own error code.
    #[serde(default)]
    pub visibility: Value,
}

/// A diagram's visibility and share id: the owner's answer to a change, and part of a diagram's
/// own answers (SH-01.1).
#[derive(Debug, Serialize)]
pub struct DiagramAccessBody {
    /// `private` or `public`.
    pub visibility: &'static str,
    /// The public diagram's share id; `null` while it is private.
    pub share_id: Option<String>,
}

impl From<DiagramAccess> for DiagramAccessBody {
    fn from(access: DiagramAccess) -> Self {
        Self {
            visibility: access.visibility.as_str(),
            share_id: access.share_id.map(|share_id| share_id.as_str().to_owned()),
        }
    }
}

/// `GET /api/shared/{share_id}`'s 200 answer (SH-01.2). It goes to strangers: nothing about the
/// owner, and no id beside the ones in the document.
#[derive(Debug, Serialize)]
pub struct SharedDiagramBody {
    /// The stored revision.
    pub revision: i64,
    /// When the diagram was last saved, as RFC 3339 text.
    pub updated_at: String,
    /// The document exactly as it was last saved.
    pub document: Box<RawValue>,
}

impl SharedDiagramBody {
    /// The answer for a public diagram.
    pub fn from_shared(shared: SharedDiagram) -> Result<Self, AppError> {
        Ok(Self {
            revision: shared.revision,
            updated_at: wire_time(shared.updated_at)?,
            document: RawValue::from_string(shared.document).map_err(AppError::internal)?,
        })
    }
}
