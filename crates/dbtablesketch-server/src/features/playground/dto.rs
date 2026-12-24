//! The body of the playground's endpoint.

use serde::Serialize;

/// The answer of `GET /api/playground` (PG-01.5): what the playground's pages and the sign-in
/// page need, never another setting.
#[derive(Debug, Serialize)]
pub struct PlaygroundBody {
    /// Whether `/draw` is open and `/login` links to it.
    pub open: bool,
    /// The most tables a playground diagram may have; `null` is no cap.
    pub table_cap: Option<u32>,
}
