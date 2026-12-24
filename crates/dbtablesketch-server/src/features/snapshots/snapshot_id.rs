//! The id a snapshot is read through (PG-07.3).

use crate::error::AppError;
use crate::features::sharing::share_id::ShareId;

/// A snapshot id: 16 random bytes as 22 URL-safe characters, made and read as a [`ShareId`], whose
/// `Debug` hides it. A type of its own, so neither id is taken for the other.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SnapshotId(ShareId);

impl SnapshotId {
    /// A new random snapshot id.
    pub fn generate() -> Result<Self, AppError> {
        ShareId::generate().map(Self)
    }

    /// The snapshot id a request names, `None` when the text cannot be one, so it never reaches the
    /// database.
    pub fn parse(text: &str) -> Option<Self> {
        ShareId::parse(text).map(Self)
    }

    /// The snapshot id as links and the database hold it.
    pub fn as_str(&self) -> &str {
        self.0.as_str()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn debug_hides_the_snapshot_id() {
        let snapshot_id = SnapshotId::generate().expect("the system gives random bytes");
        assert!(!format!("{snapshot_id:?}").contains(snapshot_id.as_str()));
    }
}
