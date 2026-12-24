//! Sharing a diagram stored on the server (SH-01, SH-02, decision D21): its owner makes it public,
//! and anyone with its share id reads the saved document, without a session.

pub mod dto;
pub mod handlers;
pub mod repository;
pub mod routes;
pub mod service;
pub mod share_id;
