-- Snapshots (PG-05, PG-07, decision D22): a frozen copy of a playground diagram, read by whoever has
-- its id. Nothing here says who made it. `expires_at` is RFC 3339 text in UTC with whole seconds
-- only, so it sorts as text; it is stored whether the instance setting `snapshot_expiry` is on or
-- not (PG-05.4).
CREATE TABLE snapshots (
    id TEXT PRIMARY KEY NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

-- Finding the snapshots past their date.
CREATE INDEX snapshots_expires_at ON snapshots (expires_at);

-- The document as it was sent, apart from its snapshot: opening one moves its expiry without writing
-- the document again, and an expired one loses its document but keeps its row, which answers that it
-- has expired (PG-05.3).
CREATE TABLE snapshot_documents (
    snapshot_id TEXT PRIMARY KEY NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE,
    document TEXT NOT NULL
);
