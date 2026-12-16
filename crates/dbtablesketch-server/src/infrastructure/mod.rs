//! Adapters that implement the ports: the app database, the password hasher, the clock and the
//! GitHub release source today, mail and AI providers later.

pub mod argon2_hasher;
pub mod db;
pub mod github_releases;
pub mod system_clock;
