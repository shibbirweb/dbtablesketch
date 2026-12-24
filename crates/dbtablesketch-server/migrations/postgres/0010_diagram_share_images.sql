-- Share images (SH-04.2, SH-04.3, decision D21): one PNG for each public diagram, the one drawn from
-- the newest revision uploaded so far, with its SHA-256 as hexadecimal text for the `ETag`. The
-- server never decodes it. Making the diagram private, a new link and deleting the diagram delete it.
CREATE TABLE diagram_share_images (
    diagram_id TEXT PRIMARY KEY NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    revision BIGINT NOT NULL,
    image BYTEA NOT NULL,
    content_hash TEXT NOT NULL
);
