PRAGMA foreign_keys=OFF;
BEGIN TRANSACTION;
CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  price NUMERIC NOT NULL CHECK (price > 0),
  discount NUMERIC CONSTRAINT positive_discount CHECK (discount >= 0),
  max_price NUMERIC NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('it''s new', 'sold (out)')),
  CONSTRAINT "discount_below_price" CHECK ("discount" < [price]),
  CHECK (max_price >= price)
);
ALTER TABLE products ADD CONSTRAINT max_price_limit CHECK (max_price <= 1000);
COMMIT;
