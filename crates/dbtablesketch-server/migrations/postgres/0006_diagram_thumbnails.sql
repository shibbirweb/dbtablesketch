-- Diagram thumbnails (SV-06.13, SV-06.14, decision D3 of the server-storage plan): one WebP image
-- for each diagram, the one rendered from the newest revision uploaded so far. The server never
-- decodes it. Deleting the diagram deletes its thumbnail.
CREATE TABLE diagram_thumbnails (
    diagram_id TEXT PRIMARY KEY NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    revision BIGINT NOT NULL,
    image BYTEA NOT NULL,
    updated_at TEXT NOT NULL
);
