//! The rules of sharing (SH-01.1 to SH-01.3, SH-02.4): a diagram is public only while its owner
//! says so, each time under a new share id, and a share id opens the saved diagram read-only.

use std::sync::Arc;

use axum::extract::FromRef;

use super::repository::{
    DiagramAccess, NewShareIdOutcome, SharedDiagram, SharingRepository, Visibility,
};
use super::share_id::ShareId;
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::diagrams::service::diagram_not_found;
use crate::state::AppState;

/// The message every share id that opens nothing answers with, whatever the reason (SH-01.3).
pub const NOT_SHARED_MESSAGE: &str = "This diagram is not shared.";

/// Makes the signed-in user's diagrams public and private and reads public ones for everyone.
#[derive(Clone)]
pub struct SharingService {
    sharing: Arc<dyn SharingRepository>,
}

impl FromRef<AppState> for SharingService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            sharing: state.sharing.clone(),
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

    /// Gives the owner's public diagram a new share id, so the old link and its embeds stop working
    /// (SH-02.4); a private one answers `diagram_private`.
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
}

/// The one 404 of every share id that opens nothing.
fn not_shared() -> AppError {
    AppError::NotFound {
        message: NOT_SHARED_MESSAGE.to_owned(),
    }
}
