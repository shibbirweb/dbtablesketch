//! One folder per feature, each with its routes, handlers and ports (decision D17).

pub mod accounts;
pub mod auth;
pub mod diagrams;
pub(crate) mod entity_tag;
pub mod health;
pub mod instance;
pub mod playground;
pub mod sharing;
pub mod snapshots;
pub mod update_check;
pub mod versions;
