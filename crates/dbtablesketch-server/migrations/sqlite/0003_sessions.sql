-- Sign-in sessions (SV-04.5, decision D3's Sessions row): the cookie holds a random token and this
-- table only its SHA-256 hash, so a copy of the database holds no usable cookie. Deleting a user
-- deletes their sessions.
CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    last_used_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

-- Signing out everywhere deletes every session of one user (SV-04.9).
CREATE INDEX sessions_user_id ON sessions (user_id);
