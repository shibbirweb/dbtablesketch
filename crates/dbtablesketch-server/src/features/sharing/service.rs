//! The rules of sharing (SH-01.1 to SH-01.3, SH-02.4, SH-04.2, SH-04.3, VH-06.2): a diagram is
//! public only while its owner says so, each time under a new share id, and a share id opens the
//! saved diagram, its image and its versions read-only.

use std::borrow::Cow;
use std::sync::Arc;

use axum::body::Bytes;
use axum::extract::FromRef;
use sha2::{Digest, Sha256};

use super::repository::{
    DiagramAccess, NewShareIdOutcome, ShareImage, ShareImageOutcome, SharedDiagram, SharedVersion,
    SharedVersionListEntry, SharingRepository, Visibility,
};
use super::share_id::ShareId;
use crate::error::{AppError, FieldError};
use crate::features::accounts::repository::User;
use crate::features::diagrams::repository::DiagramRepository;
use crate::features::diagrams::service::{diagram_not_found, is_content_type};
use crate::state::AppState;

/// The message every share id that opens nothing answers with, whatever the reason (SH-01.3).
pub const NOT_SHARED_MESSAGE: &str = "This diagram is not shared.";

/// The one content type a share image is stored with and answered with (SH-04.2, SH-04.3).
pub const SHARE_IMAGE_CONTENT_TYPE: &str = "image/png";

/// The field error a share image's missing, non-integer or unknown `revision` answers with.
const SHARE_IMAGE_REVISION_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("revision"),
    code: "share_image_revision_invalid",
    message: "Give the revision the image was drawn from, one the diagram has had.",
};

/// Makes the signed-in user's diagrams public and private and reads public ones for everyone.
#[derive(Clone)]
pub struct SharingService {
    sharing: Arc<dyn SharingRepository>,
    diagrams: Arc<dyn DiagramRepository>,
}

impl FromRef<AppState> for SharingService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            sharing: state.sharing.clone(),
            diagrams: state.diagrams.clone(),
        }
    }
}

impl SharingService {
    /// Makes the owner's diagram public or private (SH-01.1). A public diagram made public again
    /// keeps its share id; one made private loses it for good. Another user's diagram answers as a
    /// missing one.
    pub async fn set_visibility(
        &self,
        owner: &User,
        diagram_id: &str,
        visibility: Visibility,
    ) -> Result<DiagramAccess, AppError> {
        match visibility {
            Visibility::Public => self
                .sharing
                .make_public(&owner.id, diagram_id, &ShareId::generate()?)
                .await?
                .map(DiagramAccess::public)
                .ok_or_else(diagram_not_found),
            Visibility::Private => {
                if self.sharing.make_private(&owner.id, diagram_id).await? {
                    Ok(DiagramAccess::private())
                } else {
                    Err(diagram_not_found())
                }
            }
        }
    }

    /// Gives the owner's public diagram a new share id, so the old link, its embeds and its
    /// image stop working (SH-02.4); a private one answers `diagram_private`.
    pub async fn make_new_link(
        &self,
        owner: &User,
        diagram_id: &str,
    ) -> Result<DiagramAccess, AppError> {
        let new_share_id = ShareId::generate()?;
        let outcome = self
            .sharing
            .replace_share_id(&owner.id, diagram_id, &new_share_id)
            .await?;
        match outcome {
            NewShareIdOutcome::Replaced => Ok(DiagramAccess::public(new_share_id)),
            NewShareIdOutcome::Private => Err(AppError::DiagramPrivate),
            NewShareIdOutcome::NotFound => Err(diagram_not_found()),
        }
    }

    /// The public diagram a share id opens (SH-01.2). `None`, a malformed, unknown or old share id
    /// and one of a deleted diagram all answer the same 404 (SH-01.3).
    pub async fn find_shared(&self, share_id: Option<&str>) -> Result<SharedDiagram, AppError> {
        let Some(share_id) = share_id.and_then(ShareId::parse) else {
            return Err(not_shared());
        };
        self.sharing
            .find_shared(&share_id)
            .await?
            .ok_or_else(not_shared)
    }

    /// Stores `image` as the share image of the owner's public diagram at `revision` (SH-04.2).
    /// Checked in this order: the diagram is the owner's (else 404 `not_found`) and public (else
    /// `diagram_private`), the content type is `image/png` (else 415), the body fits the route's
    /// limit (else the 413 in `image`), and the revision is one the diagram has had, from 1 to its
    /// current one (else 422). An upload for an older revision than the stored image's answers
    /// `share_image_outdated` and keeps it.
    pub async fn save_share_image(
        &self,
        owner: &User,
        diagram_id: &str,
        revision: Option<i64>,
        content_type: Option<&str>,
        image: Result<Bytes, AppError>,
    ) -> Result<(), AppError> {
        let stored = self
            .diagrams
            .find(&owner.id, diagram_id)
            .await?
            .ok_or_else(diagram_not_found)?;
        if stored.access.visibility == Visibility::Private {
            return Err(AppError::DiagramPrivate);
        }
        if !is_content_type(content_type, SHARE_IMAGE_CONTENT_TYPE) {
            return Err(AppError::UnsupportedMediaType {
                message: "Share images must be PNG images.",
            });
        }
        let image = image?;
        let revision = revision
            .filter(|revision| (1..=stored.revision).contains(revision))
            .ok_or_else(|| AppError::InvalidFields(vec![SHARE_IMAGE_REVISION_INVALID]))?;
        let share_image = ShareImage {
            content_hash: sha256_text(&image),
            image: image.to_vec(),
        };
        let outcome = self
            .sharing
            .save_share_image(&owner.id, diagram_id, revision, share_image)
            .await?;
        match outcome {
            ShareImageOutcome::Saved => Ok(()),
            ShareImageOutcome::Outdated { stored_revision } => {
                Err(AppError::ShareImageOutdated { stored_revision })
            }
            ShareImageOutcome::Private => Err(AppError::DiagramPrivate),
            ShareImageOutcome::NotFound => Err(diagram_not_found()),
        }
    }

    /// The image of the public diagram a share id opens (SH-04.3); a diagram without one answers as
    /// a share id that opens nothing.
    pub async fn find_share_image(&self, share_id: Option<&str>) -> Result<ShareImage, AppError> {
        let Some(share_id) = share_id.and_then(ShareId::parse) else {
            return Err(not_shared());
        };
        self.sharing
            .find_share_image(&share_id)
            .await?
            .ok_or_else(not_shared)
    }

    /// The versions of the public diagram a share id opens, newest first (VH-06.2).
    pub async fn list_shared_versions(
        &self,
        share_id: Option<&str>,
    ) -> Result<Vec<SharedVersionListEntry>, AppError> {
        let Some(share_id) = share_id.and_then(ShareId::parse) else {
            return Err(not_shared());
        };
        self.sharing
            .list_shared_versions(&share_id)
            .await?
            .ok_or_else(not_shared)
    }

    /// One version of the public diagram a share id opens (VH-06.2). A version it does not have
    /// answers as a share id that opens nothing. PostgreSQL takes no zero byte in a text, so an id
    /// with one never reaches the database.
    pub async fn find_shared_version(
        &self,
        share_and_version_ids: Option<(&str, &str)>,
    ) -> Result<SharedVersion, AppError> {
        let Some((share_id, version_id)) = share_and_version_ids
            .filter(|(_, version_id)| !version_id.contains('\0'))
            .and_then(|(share_id, version_id)| Some((ShareId::parse(share_id)?, version_id)))
        else {
            return Err(not_shared());
        };
        self.sharing
            .find_shared_version(&share_id, version_id)
            .await?
            .ok_or_else(not_shared)
    }
}

/// The bytes' SHA-256 as hexadecimal text.
fn sha256_text(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// The one 404 of every share id that opens nothing.
fn not_shared() -> AppError {
    AppError::NotFound {
        message: NOT_SHARED_MESSAGE.to_owned(),
    }
}
