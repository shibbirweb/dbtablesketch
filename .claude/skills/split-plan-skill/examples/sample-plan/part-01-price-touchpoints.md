# Part 1: price touchpoints

## Goal

Every place in the app that reads, stores, calculates or shows a price, one row each in `touchpoints.md`. Nothing is changed in this part; changes come in parts 2 to 5.

## Read first

- `README.md` (rules, base, the `touchpoints.md` row format).

## Known facts

- Prices are stored as floats in `products.price` (`db/schema.sql:42`, checked 2026-01-15).
- Checkout converts to cents by multiplying by 100 (`src/checkout/charge.py:40`, checked 2026-01-15).

## Steps

1. Fetch and confirm `origin/main` is still at `a1b2c3d`. If it moved, note the new commit in Handoff and use it.
2. List every hit: `git grep -n -i "price" origin/main -- src db`.
3. For each hit, decide read, store, calculate, show or not a touchpoint. Write each touchpoint as a row with the next free id as you go.
   Clean stop point: after the rows for the catalog and cart modules are written.
4. Fill Part for every row from the Parts table in the README.
5. Write the count check at the top of `touchpoints.md`: grep hits = rows + not a touchpoint.

## Done when

- Every grep hit is a row or is counted under "Not a touchpoint", and the count check adds up.
- Every row has Where, What, Code and Part.

## Review before ending

- Pick 3 rows and confirm the quoted code at `path:line` on the base branch.
- Tick this part in README Status and rewrite README Handoff.
