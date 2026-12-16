//! The instance settings (SV-05): the settings the instance admin changes while the server runs,
//! stored in the app database, one row per key (decision D2 of the instance-settings-and-accounts
//! plan).

pub mod dto;
pub mod handlers;
pub mod repository;
pub mod routes;
pub mod service;
pub mod settings;
