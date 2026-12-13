-- The accounts (decision D4 in docs/plans/tasks/rust-server/README.md): only what first-run setup
-- and sign-in need first. Later features add their columns in migrations of their own.
CREATE TABLE users (
    id TEXT PRIMARY KEY NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
