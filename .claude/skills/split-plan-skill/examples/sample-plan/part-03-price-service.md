# Part 3: one price service

## Goal

One service that converts and rounds amounts per currency, with unit tests, so checkout, invoices and the storefront stop doing their own arithmetic. Callers move to it in parts 4 and 5.

## Read first

- `README.md` (rules, Decisions).
- `touchpoints.md` rows with Part 3 (P04, P05).
- Part 2's Handoff notes on rounding cases.

## Known facts

- Yen and similar currencies have no minor unit; the rates provider documents the exponent per currency (checked 2026-01-15).
- None yet on the discount rules beyond P05.

## Steps

1. Write `src/pricing/price_service.py` with `convert(amount_minor, from_currency, to_currency, as_of)` and `format(amount_minor, currency, locale)`.
2. Read rates from `exchange_rates` only (Decision D2); fail clearly when a rate for the day is missing.
3. Round once, at the end of a conversion, using the currency's own exponent.
4. Unit tests in `tests/pricing/` for USD, EUR, JPY, a missing rate and a discount (P05).
5. Move P04 and P05 to the service and set their State to `uses service`.

## Done when

- `tests/pricing/` passes.
- P04 and P05 are `uses service`.

## Review before ending

- Convert 3 sample prices by hand and compare with the service output.
- Tick this part in README Status and rewrite README Handoff.
