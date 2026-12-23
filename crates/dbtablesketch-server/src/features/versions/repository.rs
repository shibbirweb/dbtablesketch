//! The port tagged versions are stored behind.

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::error::AppError;

/// A version to tag, its name and note already checked. The document is not part of it: the
/// storage copies the one it has (decision D4 of the version-storage plan).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewVersion {
    /// The version's id, a UUID v7.
    pub id: String,
    /// The diagram the version is a copy of.
    pub diagram_id: String,
    /// The revision to copy, the one just saved.
    pub revision: i64,
    /// The version's name; two versions may have the same one.
    pub name: String,
    /// The version's note, empty when it has none.
    pub note: String,
    /// When the version was tagged.
    pub created_at: OffsetDateTime,
}

/// What tagging a version did.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum TagOutcome {
    /// The version is stored with the document of its revision.
    Tagged,
    /// The stored revision is not the one to copy; no version is stored.
    RevisionConflict {
        /// The revision stored now.
        stored_revision: i64,
    },
    /// The user has no diagram with this id: it never existed, was deleted or belongs to another
    /// user.
    NotFound,
}

/// A version as the list shows it, without its document.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct VersionListEntry {
    /// The version's id.
    pub id: String,
    /// The version's name.
    pub name: String,
    /// The version's note, empty when it has none.
    pub note: String,
    /// The diagram's revision the version was tagged from.
    pub revision: i64,
    /// When the version was tagged.
    pub created_at: OffsetDateTime,
    /// The name the author has now; `None` when their account was deleted.
    pub author_name: Option<String>,
}

/// One stored version with its document.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredVersion {
    /// The version as the list shows it.
    pub entry: VersionListEntry,
    /// The document exactly as it was tagged.
    pub document: String,
}

/// Where tagged versions are stored. Every method takes the diagram's owner, and another user's
/// diagram answers exactly as a missing one. A stored version is never changed.
#[async_trait]
pub trait VersionRepository: Send + Sync {
    /// Stores a copy of the diagram's document, with the owner as its author, when the stored
    /// revision is the one to copy. The copy is one statement, so it is of exactly that revision.
    async fn tag(
        &self,
        owner_user_id: &str,
        new_version: NewVersion,
    ) -> Result<TagOutcome, AppError>;

    /// The diagram's versions, newest `created_at` first and the higher id first on a tie, without
    /// documents; `None` when the owner has no diagram with this id.
    async fn list(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
    ) -> Result<Option<Vec<VersionListEntry>>, AppError>;

    /// The version with its document exactly as it was tagged; `None` when the owner's diagram has no
    /// version with this id.
    async fn find(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        version_id: &str,
    ) -> Result<Option<StoredVersion>, AppError>;

    /// Deletes one version; `false` when the owner's diagram has no version with this id.
    async fn delete(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        version_id: &str,
    ) -> Result<bool, AppError>;
}
