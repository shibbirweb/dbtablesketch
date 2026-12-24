//! Snapshot links (PG-05, PG-07, decision D22): a frozen copy of a playground diagram, stored without
//! an account and read by whoever has its id.

mod dto;
mod handlers;
pub mod repository;
pub mod routes;
pub mod service;
pub mod snapshot_id;
pub mod snapshot_limit;
