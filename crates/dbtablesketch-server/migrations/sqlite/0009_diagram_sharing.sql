-- Sharing (SH-01, decision D21): a diagram is private or public, and a public one is read through
-- its share id, 22 URL-safe characters from 16 random bytes. A private diagram has none, and every
-- diagram stored before this is private. Deleting the diagram deletes its share id with it.
ALTER TABLE diagrams ADD COLUMN share_id TEXT;
ALTER TABLE diagrams ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private', 'public') AND (visibility = 'public') = (share_id IS NOT NULL));

-- A share id opens one diagram.
CREATE UNIQUE INDEX diagrams_share_id ON diagrams (share_id);
