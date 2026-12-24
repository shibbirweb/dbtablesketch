//! The port a diagram's visibility and share id are stored behind.

use async_trait::async_trait;
use time::OffsetDateTime;

use super::share_id::ShareId;
use crate::error::AppError;

/// Who can open a diagram (SH-01).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Visibility {
    /// Only its owner.
    Private,
    /// Anyone with its share id.
    Public,
}

impl Visibility {
    /// The visibility as the API and the database write it.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Private => "private",
            Self::Public => "public",
        }
    }

    /// The visibility this text names, `None` for any other text.
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Private, Self::Public]
            .into_iter()
            .find(|visibility| visibility.as_str() == text)
    }
}

/// A diagram's visibility with its share id, which only a public diagram has.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DiagramAccess {
    /// Who can open the diagram.
    pub visibility: Visibility,
    /// The id the public diagram is read through; `None` while it is private.
    pub share_id: Option<ShareId>,
}

impl DiagramAccess {
    /// A private diagram's access, as every new diagram has it.
    pub fn private() -> Self {
        Self {
            visibility: Visibility::Private,
            share_id: None,
        }
    }

    /// A public diagram's access.
    pub fn public(share_id: ShareId) -> Self {
        Self {
            visibility: Visibility::Public,
            share_id: Some(share_id),
        }
    }
}

/// What giving a diagram a new share id did.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum NewShareIdOutcome {
    /// The new share id is stored and the old one opens nothing.
    Replaced,
    /// The diagram is private, so it has no share id to replace; nothing changed.
    Private,
    /// The user has no diagram with this id: it never existed, was deleted or belongs to another
    /// user.
    NotFound,
}

/// A public diagram as anyone with its share id reads it: nothing about its owner.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SharedDiagram {
    /// 1 when created, one more at each save.
    pub revision: i64,
    /// The document as text, exactly as it was saved.
    pub document: String,
    /// When the diagram was last saved.
    pub updated_at: OffsetDateTime,
}

/// Where visibility and share ids are stored, next to the document. Nothing here changes a
/// diagram's revision or `updated_at`. Every method but `find_shared` takes the owner, and another
/// user's diagram answers exactly as a missing one.
#[async_trait]
pub trait SharingRepository: Send + Sync {
    /// Makes the owner's diagram public and answers its share id: the one it has when it is public
    /// already, else `new_share_id`. One statement, so two requests at once answer one share id.
    /// `None` when the owner has no diagram with this id.
    async fn make_public(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        new_share_id: &ShareId,
    ) -> Result<Option<ShareId>, AppError>;

    /// Makes the owner's diagram private and drops its share id; `false` when the owner has no
    /// diagram with this id.
    async fn make_private(&self, owner_user_id: &str, diagram_id: &str) -> Result<bool, AppError>;

    /// Puts `new_share_id` in the place of a public diagram's share id (SH-02.4).
    async fn replace_share_id(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        new_share_id: &ShareId,
    ) -> Result<NewShareIdOutcome, AppError>;

    /// The public diagram this share id opens now.
    async fn find_shared(&self, share_id: &ShareId) -> Result<Option<SharedDiagram>, AppError>;
}
