//! The rules of stored diagrams (SV-06.1 to SV-06.7, SV-06.12 to SV-06.14, DM-10.1): each document
//! is read with the core before it is stored, a diagram belongs to the user who created it, a save
//! moves the revision on only from the revision stored now, a thumbnail never goes back to an older
//! revision, and a favorite is the owner's own.

use std::borrow::Cow;
use std::sync::Arc;

use axum::body::Bytes;
use axum::extract::FromRef;
use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::model::Dialect;
use time::OffsetDateTime;

use super::repository::{
    CreateOutcome, DiagramChange, DiagramListEntry, DiagramListFields, DiagramRepository,
    NewDiagram, SaveOutcome, StoredDiagram, ThumbnailOutcome,
};
use crate::error::{AppError, FieldError};
use crate::features::accounts::repository::User;
use crate::features::auth::clock::Clock;
use crate::features::sharing::repository::DiagramAccess;
use crate::state::AppState;

/// The message a missing diagram answers with; another user's diagram answers the same (SV-06.6).
pub const DIAGRAM_NOT_FOUND_MESSAGE: &str = "No diagram has this id.";

/// The one content type a thumbnail is stored with and answered with (SV-06.13, SV-06.14).
pub const THUMBNAIL_CONTENT_TYPE: &str = "image/webp";

/// The field error a thumbnail's missing, non-integer or unknown `revision` answers with.
const THUMBNAIL_REVISION_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("revision"),
    code: "thumbnail_revision_invalid",
    message: "Give the revision the thumbnail was made from, one the diagram has had.",
};

/// A leading byte order mark, which the core reads past and the stored text leaves out.
const BYTE_ORDER_MARK: char = '\u{feff}';

/// A diagram just created.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CreatedDiagram {
    /// The document's `id`.
    pub id: String,
    /// The stored revision, 1.
    pub revision: i64,
    /// When the diagram was created.
    pub updated_at: OffsetDateTime,
}

/// A diagram just saved.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SavedDiagram {
    /// The new revision.
    pub revision: i64,
    /// When the diagram was saved.
    pub updated_at: OffsetDateTime,
    /// Whether the diagram is public, and its share id then (SH-01).
    pub access: DiagramAccess,
}

/// A document read with the core and ready to store.
pub(crate) struct CheckedDocument {
    /// The document's `id`.
    pub(crate) id: String,
    /// The document as text, exactly as received but for a leading byte order mark.
    pub(crate) text: String,
    /// The fields the list shows.
    pub(crate) list_fields: DiagramListFields,
}

/// Creates, reads, saves, deletes, lists and stars the signed-in user's diagrams, with the ports it
/// needs.
#[derive(Clone)]
pub struct DiagramService {
    diagrams: Arc<dyn DiagramRepository>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for DiagramService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            diagrams: state.diagrams.clone(),
            clock: state.clock.clone(),
        }
    }
}

impl DiagramService {
    /// Stores a new diagram under its document's `id` at revision 1 (SV-06.1); an id any user's
    /// diagram has answers `diagram_exists` and changes nothing (decision D2).
    pub async fn create(&self, owner: &User, document: Bytes) -> Result<CreatedDiagram, AppError> {
        let checked_document = read_diagram_document(&document)?;
        let outcome = self
            .diagrams
            .create(NewDiagram {
                id: checked_document.id.clone(),
                owner_user_id: owner.id.clone(),
                document: checked_document.text,
                list_fields: checked_document.list_fields,
                created_at: self.clock.now(),
            })
            .await?;
        match outcome {
            CreateOutcome::Created {
                revision,
                updated_at,
            } => Ok(CreatedDiagram {
                id: checked_document.id,
                revision,
                updated_at,
            }),
            CreateOutcome::AlreadyExists => Err(AppError::DiagramExists),
        }
    }

    /// The owner's diagram with its document as it was last saved (SV-06.2); another user's
    /// diagram answers as a missing one.
    pub async fn find(&self, owner: &User, diagram_id: &str) -> Result<StoredDiagram, AppError> {
        self.diagrams
            .find(&owner.id, diagram_id)
            .await?
            .ok_or_else(diagram_not_found)
    }

    /// Saves a new version from `base_revision` (SV-06.3); an older base revision answers
    /// `revision_conflict` with the stored one and changes nothing (SV-06.4, decision D5). A
    /// document whose `id` is not `diagram_id` is not this diagram's document (decision D7).
    pub async fn save(
        &self,
        owner: &User,
        diagram_id: &str,
        base_revision: i64,
        document: Bytes,
    ) -> Result<SavedDiagram, AppError> {
        let checked_document = read_diagram_document(&document)?;
        if checked_document.id != diagram_id {
            return Err(AppError::InvalidDocument);
        }
        let outcome = self
            .diagrams
            .save(
                &owner.id,
                diagram_id,
                base_revision,
                DiagramChange {
                    document: checked_document.text,
                    list_fields: checked_document.list_fields,
                    updated_at: self.clock.now(),
                },
            )
            .await?;
        match outcome {
            SaveOutcome::Saved {
                revision,
                updated_at,
                access,
            } => Ok(SavedDiagram {
                revision,
                updated_at,
                access,
            }),
            SaveOutcome::RevisionConflict { stored_revision } => {
                Err(AppError::RevisionConflict { stored_revision })
            }
            SaveOutcome::NotFound => Err(diagram_not_found()),
        }
    }

    /// The owner's diagrams, newest `updated_at` first, with the fields the list shows and never
    /// the documents (SV-06.6, SV-06.12).
    pub async fn list(&self, owner: &User) -> Result<Vec<DiagramListEntry>, AppError> {
        self.diagrams.list(&owner.id).await
    }

    /// Stores `image` as the thumbnail of the owner's diagram at `revision` (SV-06.13). Checked in
    /// this order: the diagram is the owner's (else 404 `not_found`), the content type is
    /// `image/webp` (else 415), the body fits the route's limit (else the 413 in `image`), and the
    /// revision is one the diagram has had, from 1 to its current one (else 422). An upload for an
    /// older revision than the stored thumbnail's answers `thumbnail_outdated` and keeps it.
    pub async fn save_thumbnail(
        &self,
        owner: &User,
        diagram_id: &str,
        revision: Option<i64>,
        content_type: Option<&str>,
        image: Result<Bytes, AppError>,
    ) -> Result<(), AppError> {
        let stored = self.find(owner, diagram_id).await?;
        if !is_content_type(content_type, THUMBNAIL_CONTENT_TYPE) {
            return Err(AppError::UnsupportedMediaType {
                message: "Thumbnails must be WebP images.",
            });
        }
        let image = image?;
        let revision = revision
            .filter(|revision| (1..=stored.revision).contains(revision))
            .ok_or_else(|| AppError::InvalidFields(vec![THUMBNAIL_REVISION_INVALID]))?;
        let outcome = self
            .diagrams
            .save_thumbnail(
                &owner.id,
                diagram_id,
                revision,
                image.to_vec(),
                self.clock.now(),
            )
            .await?;
        match outcome {
            ThumbnailOutcome::Saved => Ok(()),
            ThumbnailOutcome::Outdated { stored_revision } => {
                Err(AppError::ThumbnailOutdated { stored_revision })
            }
            ThumbnailOutcome::NotFound => Err(diagram_not_found()),
        }
    }

    /// The stored thumbnail of the owner's diagram (SV-06.14); a diagram without one, and another
    /// user's, answers as a missing diagram.
    pub async fn find_thumbnail(
        &self,
        owner: &User,
        diagram_id: &str,
    ) -> Result<Vec<u8>, AppError> {
        self.diagrams
            .find_thumbnail(&owner.id, diagram_id)
            .await?
            .ok_or_else(diagram_not_found)
    }

    /// Marks or unmarks the owner's diagram as a favorite (DM-10.1); sending the same twice
    /// changes nothing more, and another user's diagram answers as a missing one.
    pub async fn set_favorite(
        &self,
        owner: &User,
        diagram_id: &str,
        is_favorite: bool,
    ) -> Result<(), AppError> {
        if self
            .diagrams
            .set_favorite(&owner.id, diagram_id, is_favorite, self.clock.now())
            .await?
        {
            Ok(())
        } else {
            Err(diagram_not_found())
        }
    }

    /// Deletes the owner's diagram (SV-06.5); another user's diagram answers as a missing one.
    pub async fn delete(&self, owner: &User, diagram_id: &str) -> Result<(), AppError> {
        if self.diagrams.delete(&owner.id, diagram_id).await? {
            Ok(())
        } else {
            Err(diagram_not_found())
        }
    }
}

/// The 404 a missing diagram, and another user's, answers with.
pub(crate) fn diagram_not_found() -> AppError {
    AppError::NotFound {
        message: DIAGRAM_NOT_FOUND_MESSAGE.to_owned(),
    }
}

/// Whether a request's content type, if it has one, is the expected one, compared without its
/// parameters and case.
pub(crate) fn is_content_type(content_type: Option<&str>, expected_content_type: &str) -> bool {
    let media_type = content_type.and_then(|content_type| content_type.split(';').next());
    media_type.is_some_and(|media_type| {
        media_type
            .trim()
            .eq_ignore_ascii_case(expected_content_type)
    })
}

/// Reads a document with the core (decision D4): its id, text and list fields, or why it cannot
/// be stored (SV-06.7).
pub(crate) fn read_diagram_document(document: &[u8]) -> Result<CheckedDocument, AppError> {
    let read = read_document(document).map_err(|_| AppError::InvalidDocument)?;
    if read.is_read_only {
        return Err(AppError::FormatTooNew);
    }
    let text = std::str::from_utf8(document).map_err(|_| AppError::InvalidDocument)?;
    let diagram = read.diagram;
    Ok(CheckedDocument {
        id: diagram.id,
        text: text
            .strip_prefix(BYTE_ORDER_MARK)
            .unwrap_or(text)
            .to_owned(),
        list_fields: DiagramListFields {
            name: diagram.name,
            description: diagram.description,
            dialect: dialect_wire_name(diagram.dialect)?,
            table_count: i64::try_from(diagram.schema.tables.len()).map_err(AppError::internal)?,
        },
    })
}

/// The dialect as the file format writes it, `postgresql` for example.
fn dialect_wire_name(dialect: Dialect) -> Result<String, AppError> {
    match serde_json::to_value(dialect).map_err(AppError::internal)? {
        serde_json::Value::String(wire_name) => Ok(wire_name),
        _ => Err(AppError::internal("a dialect is written as a string")),
    }
}
