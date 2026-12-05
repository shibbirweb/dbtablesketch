# Part 5: storefront and end to end check

## Goal

A currency switcher and storefront prices through the price service, then an end to end check of every touchpoint row in `checks.md`.

## Read first

- `README.md` (rules, the `checks.md` row format).
- `touchpoints.md` (all rows).

## Known facts

- None yet.

## Steps

1. Add a currency switcher that stores the choice in the session.
2. Change P03 and P08 to show `price_service.format` in the chosen currency.
3. Remove the old `price` column with a migration, now that nothing reads it.
4. Re-run the part 1 grep and compare the count with the count check in `touchpoints.md`; add a row for anything new.
5. For every touchpoint, run its path in EUR and write a `checks.md` row.

## Done when

- Every touchpoint is `done` or `dropped <reason>`.
- `checks.md` has one row per touchpoint and every Result is `pass`, or each `fail` is listed in Handoff.

## Review before ending

- Click through the storefront in three currencies and compare with `checks.md`.
- Tick this part in README Status and rewrite README Handoff.
