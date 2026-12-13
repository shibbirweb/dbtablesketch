//! The state every handler reads with `State`.

/// What the handlers share, cloned into each request. The ports arrive as
/// `Arc<dyn Trait + Send + Sync>` fields (the app's files and the app database come next), read
/// through `FromRef` sub-states once a feature needs only one of them.
#[derive(Clone)]
pub struct AppState {}
