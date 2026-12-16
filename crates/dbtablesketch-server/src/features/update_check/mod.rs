//! The update check (SV-08): the server asks GitHub's Releases API whether a newer release is out
//! and only the instance admin sees the answer (decision D1 of the update-check plan). The
//! `update_check` mode setting itself stays in `features/instance/`.

pub mod build;
pub mod daily_check;
pub mod dto;
pub mod handlers;
pub mod offer;
pub mod routes;
pub mod service;
pub mod source;
