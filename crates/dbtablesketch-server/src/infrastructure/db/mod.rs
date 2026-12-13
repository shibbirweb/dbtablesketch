//! The app database (decision D6): SQLite through SQLx, migrated at startup. PostgreSQL comes
//! with SV-07 behind the same ports.

mod sqlite;

pub use sqlite::{
    DATABASE_FILE_NAME, DatabaseError, SQLITE_BUSY_TIMEOUT, SqliteDatabase, database_path,
    open_sqlite_database,
};
