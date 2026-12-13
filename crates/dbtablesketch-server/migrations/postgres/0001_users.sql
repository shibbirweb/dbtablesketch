-- The accounts (decision D4 in docs/plans/tasks/rust-server/README.md), the PostgreSQL twin of
-- migrations/sqlite/0001_users.sql. Ids and times are TEXT (RFC 3339) as on SQLite, so the ports'
-- values round-trip the same on both databases. Later features add their columns in migrations of
-- their own.
CREATE TABLE users (
    id TEXT PRIMARY KEY NOT NULL,
    email TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- One account per email without regard to case, as SQLite's COLLATE NOCASE gives.
CREATE UNIQUE INDEX users_email_lower ON users (lower(email));
