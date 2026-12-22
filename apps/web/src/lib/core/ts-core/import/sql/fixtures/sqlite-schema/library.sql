CREATE TABLE branches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR(120) NOT NULL UNIQUE,
  opened_on DATE,
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE sqlite_sequence(name,seq);
CREATE TABLE IF NOT EXISTS "library members" (
  id INTEGER PRIMARY KEY,
  "full name" TEXT NOT NULL,
  email TEXT COLLATE NOCASE UNIQUE,
  branch_id INT REFERENCES branches ON DELETE SET NULL,
  tier TEXT NOT NULL DEFAULT 'basic' CHECK (tier IN ('basic', 'gold')),
  notes
);
CREATE TABLE [books] (
  [isbn] TEXT PRIMARY KEY NOT NULL,
  [title] TEXT NOT NULL,
  [price] DECIMAL(8,2) DEFAULT 0.00,
  [weight] DOUBLE PRECISION,
  [cover] BLOB,
  [title_length] INTEGER GENERATED ALWAYS AS (length(title)) STORED,
  CHECK (price >= 0)
) WITHOUT ROWID;
CREATE TABLE `loans` (
  `id` INTEGER NOT NULL,
  `isbn` TEXT NOT NULL,
  `member_id` INTEGER NOT NULL,
  `lent_at` TEXT NOT NULL DEFAULT (datetime('now')),
  `token` TEXT DEFAULT (lower(hex(randomblob(16)))),
  PRIMARY KEY (`id` AUTOINCREMENT),
  CONSTRAINT loans_book FOREIGN KEY (`isbn`) REFERENCES books (isbn) ON UPDATE CASCADE ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY (`member_id`) REFERENCES "library members" (id) ON DELETE CASCADE
);
CREATE TABLE loan_events (
  loan_id INTEGER NOT NULL REFERENCES loans (id),
  position INTEGER NOT NULL,
  payload ANY,
  PRIMARY KEY (loan_id, position)
) STRICT, WITHOUT ROWID;
CREATE INDEX loans_by_member ON loans (member_id, lent_at DESC);
CREATE UNIQUE INDEX "open loans" ON loans (isbn) WHERE token IS NOT NULL;
CREATE INDEX members_lower_email ON "library members" (lower(email));
CREATE VIEW member_loans AS SELECT m.id, count(*) AS loan_count FROM "library members" m JOIN loans l ON l.member_id = m.id GROUP BY m.id
/* member_loans(id,loan_count) */;
CREATE TRIGGER loans_log AFTER INSERT ON loans
BEGIN
  INSERT INTO loan_events VALUES (new.id, CASE WHEN new.id > 0 THEN 1 ELSE 0 END, 'lent; new');
  UPDATE books SET title = title WHERE isbn = new.isbn;
END;
CREATE TABLE sqlite_stat1(tbl,idx,stat);
