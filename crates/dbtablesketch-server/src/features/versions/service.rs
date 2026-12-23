//! The rules of tagged versions (VH-01.3, VH-01.5, VH-02.2, VH-02.3, VH-03.3): a version has a
//! name and may have a note, is a copy of the revision stored now, and belongs to the diagram's
//! owner.

use std::borrow::Cow;
use std::sync::Arc;

use axum::extract::FromRef;

use super::repository::{
    NewVersion, StoredVersion, TagOutcome, VersionListEntry, VersionRepository,
};
use crate::error::{AppError, FieldError};
use crate::features::accounts::repository::User;
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::diagrams::service::DIAGRAM_NOT_FOUND_MESSAGE;
use crate::state::AppState;

/// The message a missing version answers with; a version of another diagram, and any version of
/// another user's diagram, answers the same.
pub const VERSION_NOT_FOUND_MESSAGE: &str = "No version has this id.";

/// The most characters a version's name may have, after trimming (VH-01.1).
pub const VERSION_NAME_MAX_CHARACTERS: usize = 100;

/// The most characters a version's note may have (VH-01.1).
pub const VERSION_NOTE_MAX_CHARACTERS: usize = 2_000;

/// What the user gives to tag a version.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct VersionInput {
    /// The name, trimmed before it is stored.
    pub name: String,
    /// The note, kept as written; empty for none.
    pub note: String,
    /// The revision to copy, the one just saved.
    pub revision: i64,
}

/// Tags, lists, reads and deletes versions of the signed-in user's diagrams, with the ports it
/// needs.
#[derive(Clone)]
pub struct VersionService {
    versions: Arc<dyn VersionRepository>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for VersionService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            versions: state.versions.clone(),
            clock: state.clock.clone(),
        }
    }
}

impl VersionService {
    /// Tags the owner's stored document as a version (VH-01.3). The name and note are checked
    /// before the storage is asked (`invalid_version`); a revision other than the stored one
    /// answers `revision_conflict`. Nothing is stored on either.
    pub async fn tag(
        &self,
        owner: &User,
        diagram_id: &str,
        input: VersionInput,
    ) -> Result<VersionListEntry, AppError> {
        let name = input.name.trim();
        let field_errors: Vec<_> = [name_field_error(name), note_field_error(&input.note)]
            .into_iter()
            .flatten()
            .collect();
        if !field_errors.is_empty() {
            return Err(AppError::InvalidVersion(field_errors));
        }

        let created_at = self.clock.now();
        let tagged = VersionListEntry {
            id: uuid_v7_at(created_at),
            name: name.to_owned(),
            note: input.note,
            revision: input.revision,
            created_at,
            author_name: Some(owner.name.clone()),
        };
        let outcome = self
            .versions
            .tag(
                &owner.id,
                NewVersion {
                    id: tagged.id.clone(),
                    diagram_id: diagram_id.to_owned(),
                    revision: tagged.revision,
                    name: tagged.name.clone(),
                    note: tagged.note.clone(),
                    created_at,
                },
            )
            .await?;
        match outcome {
            TagOutcome::Tagged => Ok(tagged),
            TagOutcome::RevisionConflict { stored_revision } => {
                Err(AppError::RevisionConflict { stored_revision })
            }
            TagOutcome::NotFound => Err(diagram_not_found()),
        }
    }

    /// The versions of the owner's diagram, newest first, without their documents (VH-02.2);
    /// another user's diagram answers as a missing one.
    pub async fn list(
        &self,
        owner: &User,
        diagram_id: &str,
    ) -> Result<Vec<VersionListEntry>, AppError> {
        self.versions
            .list(&owner.id, diagram_id)
            .await?
            .ok_or_else(diagram_not_found)
    }

    /// One version with its document as it was tagged (VH-03.3).
    pub async fn find(
        &self,
        owner: &User,
        diagram_id: &str,
        version_id: &str,
    ) -> Result<StoredVersion, AppError> {
        self.versions
            .find(&owner.id, diagram_id, version_id)
            .await?
            .ok_or_else(version_not_found)
    }

    /// Deletes one version (VH-02.3); the diagram and its other versions stay.
    pub async fn delete(
        &self,
        owner: &User,
        diagram_id: &str,
        version_id: &str,
    ) -> Result<(), AppError> {
        if self
            .versions
            .delete(&owner.id, diagram_id, version_id)
            .await?
        {
            Ok(())
        } else {
            Err(version_not_found())
        }
    }
}

/// The name rule, for a name already trimmed: 1 to 100 characters.
fn name_field_error(trimmed_name: &str) -> Option<FieldError> {
    if trimmed_name.is_empty() {
        return Some(FieldError {
            field: Cow::Borrowed("name"),
            code: "name_required",
            message: "Enter a name.",
        });
    }
    if trimmed_name.chars().count() > VERSION_NAME_MAX_CHARACTERS {
        return Some(FieldError {
            field: Cow::Borrowed("name"),
            code: "name_too_long",
            message: "Use at most 100 characters.",
        });
    }
    None
}

/// The note rule: at most 2,000 characters.
fn note_field_error(note: &str) -> Option<FieldError> {
    (note.chars().count() > VERSION_NOTE_MAX_CHARACTERS).then_some(FieldError {
        field: Cow::Borrowed("note"),
        code: "note_too_long",
        message: "Use at most 2,000 characters.",
    })
}

/// The 404 a missing diagram, and another user's, answers with.
fn diagram_not_found() -> AppError {
    AppError::NotFound {
        message: DIAGRAM_NOT_FOUND_MESSAGE.to_owned(),
    }
}

/// The 404 a missing version answers with.
fn version_not_found() -> AppError {
    AppError::NotFound {
        message: VERSION_NOT_FOUND_MESSAGE.to_owned(),
    }
}
