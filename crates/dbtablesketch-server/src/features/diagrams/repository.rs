//! The port diagrams are stored behind.

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::error::AppError;
use crate::features::sharing::repository::DiagramAccess;

/// The fields the list shows, read from the document at each save (decision D6).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DiagramListFields {
    /// The diagram's name.
    pub name: String,
    /// The diagram's description, empty when it has none.
    pub description: String,
    /// The diagram's SQL dialect, `postgresql` for example.
    pub dialect: String,
    /// How many tables the diagram has.
    pub table_count: i64,
}

/// A diagram to store for the first time, its document already read and checked.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewDiagram {
    /// The document's `id`, a UUID v7 the editor made; the key across every user.
    pub id: String,
    /// The user the diagram belongs to.
    pub owner_user_id: String,
    /// The document as text, exactly as the editor sent it.
    pub document: String,
    /// The fields the list shows, read from the document.
    pub list_fields: DiagramListFields,
    /// When the diagram was created; also its first `updated_at`.
    pub created_at: OffsetDateTime,
}

/// A new version of a stored diagram, its document already read and checked.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DiagramChange {
    /// The document as text, exactly as the editor sent it.
    pub document: String,
    /// The fields the list shows, read from the document.
    pub list_fields: DiagramListFields,
    /// When the diagram was saved.
    pub updated_at: OffsetDateTime,
}

/// A stored diagram with its document.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredDiagram {
    /// The document's `id`.
    pub id: String,
    /// 1 when created, one more at each save.
    pub revision: i64,
    /// The document as text, exactly as it was saved.
    pub document: String,
    /// When the diagram was last saved.
    pub updated_at: OffsetDateTime,
    /// Whether the diagram is public, and its share id then (SH-01).
    pub access: DiagramAccess,
}

/// A stored diagram as the list shows it, without its document.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DiagramListEntry {
    /// The document's `id`.
    pub id: String,
    /// 1 when created, one more at each save.
    pub revision: i64,
    /// The fields the list shows.
    pub list_fields: DiagramListFields,
    /// When the diagram was created.
    pub created_at: OffsetDateTime,
    /// When the diagram was last saved.
    pub updated_at: OffsetDateTime,
    /// The revision the stored thumbnail was made from; `None` without a thumbnail.
    pub thumbnail_revision: Option<i64>,
    /// Whether the user asking marked the diagram as a favorite (decision D3).
    pub is_favorite: bool,
    /// Whether the diagram is public, and its share id then (SH-01).
    pub access: DiagramAccess,
}

/// What storing a new diagram did.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CreateOutcome {
    /// The diagram is stored at revision 1.
    Created {
        /// The stored revision, 1.
        revision: i64,
        /// The diagram's first `updated_at`, its `created_at`.
        updated_at: OffsetDateTime,
    },
    /// A diagram with this id exists already, for this user or another one (decision D2); the
    /// stored one is kept as it was.
    AlreadyExists,
}

/// What saving a stored diagram did.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SaveOutcome {
    /// The change is stored with the next revision.
    Saved {
        /// The new revision, the base revision plus one.
        revision: i64,
        /// When the diagram was saved.
        updated_at: OffsetDateTime,
        /// Whether the diagram is public, and its share id then (SH-01).
        access: DiagramAccess,
    },
    /// The stored revision is not the base revision the save started from, so another save came
    /// first (decision D5); nothing changed.
    RevisionConflict {
        /// The revision stored now.
        stored_revision: i64,
    },
    /// The user has no diagram with this id: it never existed, was deleted or belongs to another
    /// user.
    NotFound,
}

/// What storing a thumbnail did.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ThumbnailOutcome {
    /// The image is stored as the diagram's thumbnail, replacing an older one or one of the same
    /// revision.
    Saved,
    /// A thumbnail of a newer revision is stored, so a slow upload never replaces it (SV-06.13);
    /// nothing changed.
    Outdated {
        /// The revision the stored thumbnail was made from.
        stored_revision: i64,
    },
    /// The user has no diagram with this id: it never existed, was deleted or belongs to another
    /// user.
    NotFound,
}

/// Where diagrams are stored. Every method but `create` takes the owner, and another user's
/// diagram answers exactly as a missing one.
#[async_trait]
pub trait DiagramRepository: Send + Sync {
    /// Stores a new diagram at revision 1, or answers `AlreadyExists` when its id is taken by any
    /// user's diagram (decision D2).
    async fn create(&self, new_diagram: NewDiagram) -> Result<CreateOutcome, AppError>;

    /// The owner's diagram with this id and its document.
    async fn find(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
    ) -> Result<Option<StoredDiagram>, AppError>;

    /// Stores the change when the stored revision is still `base_revision`, in one statement, so
    /// of two saves from the same base revision one is saved and one conflicts (decision D5).
    async fn save(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        base_revision: i64,
        change: DiagramChange,
    ) -> Result<SaveOutcome, AppError>;

    /// Deletes the owner's diagram; `false` when the owner has no diagram with this id.
    async fn delete(&self, owner_user_id: &str, diagram_id: &str) -> Result<bool, AppError>;

    /// The owner's diagrams, newest `updated_at` first, without documents, each with whether the
    /// owner marked it as a favorite and its thumbnail's revision.
    async fn list(&self, owner_user_id: &str) -> Result<Vec<DiagramListEntry>, AppError>;

    /// Marks or unmarks the diagram as one of the owner's favorites (DM-10.1): `false` when the
    /// owner has no diagram with this id. Marking twice or unmarking an unmarked one changes
    /// nothing.
    async fn set_favorite(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        is_favorite: bool,
        now: OffsetDateTime,
    ) -> Result<bool, AppError>;

    /// Stores the image as the thumbnail of `revision` unless a newer one is stored (one
    /// statement), so of two uploads the newer revision's stays (SV-06.13).
    async fn save_thumbnail(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
        revision: i64,
        image: Vec<u8>,
        updated_at: OffsetDateTime,
    ) -> Result<ThumbnailOutcome, AppError>;

    /// The stored image of the owner's diagram, `None` when the diagram is not theirs or has none
    /// (SV-06.14).
    async fn find_thumbnail(
        &self,
        owner_user_id: &str,
        diagram_id: &str,
    ) -> Result<Option<Vec<u8>>, AppError>;
}
