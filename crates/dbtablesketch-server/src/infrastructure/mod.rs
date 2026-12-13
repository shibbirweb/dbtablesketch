//! Adapters that implement the ports: the app database, the password hasher and the clock today,
//! mail and AI providers later.

pub mod argon2_hasher;
pub mod db;
pub mod system_clock;
