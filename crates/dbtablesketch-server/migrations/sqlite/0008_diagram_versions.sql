-- Tagged versions (VH-01, decision D23): a named copy of a diagram's saved document, kept as it was
-- tagged until the user deletes it. Deleting the diagram deletes its versions. Deleting the author's
-- account keeps a version without an author (decision D5 of the version-storage plan).
CREATE TABLE diagram_versions (
    id TEXT PRIMARY KEY NOT NULL,
    diagram_id TEXT NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    note TEXT NOT NULL,
    revision INTEGER NOT NULL,
    document TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- The list reads one diagram's versions, newest first (VH-02.2).
CREATE INDEX diagram_versions_diagram_created_at ON diagram_versions (diagram_id, created_at);

-- Deleting a user finds the versions they tagged by author.
CREATE INDEX diagram_versions_author_user_id ON diagram_versions (author_user_id);
