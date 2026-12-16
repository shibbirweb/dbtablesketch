-- Diagrams (SV-06, decision D6): the document as text exactly as the editor sent it, and the fields
-- the list shows, copied from it at each save. The id is the document's own, unique across every
-- user. Deleting a user deletes their diagrams.
CREATE TABLE diagrams (
    id TEXT PRIMARY KEY NOT NULL,
    owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL,
    document TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    dialect TEXT NOT NULL,
    table_count INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- The list reads one user's diagrams, newest first (SV-06.6).
CREATE INDEX diagrams_owner_updated_at ON diagrams (owner_user_id, updated_at);
