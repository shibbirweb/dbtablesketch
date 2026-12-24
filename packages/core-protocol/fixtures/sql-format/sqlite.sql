PRAGMA foreign_keys = OFF;

BEGIN TRANSACTION;

CREATE TABLE IF NOT EXISTS "library members" (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  [full name] TEXT NOT NULL,
  `email` TEXT COLLATE NOCASE,
  added DATETIME DEFAULT (datetime('now')),
  notes
) WITHOUT ROWID;

CREATE TRIGGER log_member AFTER INSERT ON "library members" BEGIN
  INSERT INTO log VALUES (new.id, CASE WHEN new.id>0 THEN 1 END); UPDATE counts SET members=members+1;
END;

INSERT INTO "library members"
VALUES
  (1, 'Ada', NULL, x'0aff', 2.5e3)
ON CONFLICT (id) DO UPDATE
SET
  notes = excluded.notes;

COMMIT;
