//! Diagrams stored on the server (SV-06): each one a document owned by one user, with a revision
//! that every save moves on.

pub mod dto;
pub mod handlers;
pub mod repository;
pub mod routes;
pub mod service;
