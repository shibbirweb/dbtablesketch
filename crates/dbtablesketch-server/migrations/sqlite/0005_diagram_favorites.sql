-- Favorite diagrams (DM-10, decision D3 of the server-storage plan): one row for each user who
-- marked a diagram as a favorite. The list reads it for `is_favorite` (SV-06.12). Deleting the
-- diagram or the user deletes the row.
CREATE TABLE diagram_favorites (
    diagram_id TEXT NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (diagram_id, user_id)
);

-- Deleting a user finds their favorites by user.
CREATE INDEX diagram_favorites_user_id ON diagram_favorites (user_id);
