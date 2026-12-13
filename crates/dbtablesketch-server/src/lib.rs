//! DBTableSketch server.
//!
//! One binary that serves the embedded app and the API on one address (SV-01). The layers follow
//! decision D17 (`docs/plans/10-architecture.md`): handlers parse, call and respond; services hold
//! the rules; ports are traits; adapters live in `infrastructure/`.

pub mod config;
