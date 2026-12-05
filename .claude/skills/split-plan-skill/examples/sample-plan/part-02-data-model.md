# Part 2: data model in minor units

## Goal

Amounts stored as integers in minor units with a currency code, an exchange rates table, the migrations and a backfill of existing prices. No behaviour change yet; parts 3 to 5 start using the new columns.

## Read first

- `README.md` (rules, Decisions D1 and D2).
- `touchpoints.md` rows with Part 2 (P01, P02).

## Known facts

- `products.price` is `REAL NOT NULL` (`db/schema.sql:42`, checked 2026-01-16).
- The app runs migrations from `db/migrations/` in file name order (`db/migrate.py:12`, checked 2026-01-15).

## Steps

1. Add a migration that adds `price_minor INTEGER` and `currency CHAR(3) DEFAULT 'USD'` to `products`.
2. Add a migration that creates `exchange_rates` (`base`, `quote`, `rate_micros`, `as_of`), one row per pair per day.
3. Add a backfill script that sets `price_minor = ROUND(price * 100)` and logs every row where the float did not round cleanly.
4. Point `src/catalog/product.py` (P02) at `price_minor` and `currency`; keep `price` readable until part 5 removes it.
5. Run the migrations and the backfill on a copy of the test database and record the counts.
6. Set State to `done` for P01 and P02 in `touchpoints.md`.

## Done when

- Both migrations run up and down on the test database.
- The backfill count equals the product count, and every logged rounding case is listed in Handoff.
- P01 and P02 are `done`.

## Review before ending

- Compare 5 random products: old `price` against new `price_minor` and `currency`.
- Tick this part in README Status and rewrite README Handoff.
