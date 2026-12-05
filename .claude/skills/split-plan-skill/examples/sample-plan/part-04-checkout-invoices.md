# Part 4: checkout and invoices

## Goal

Checkout charges and invoice PDFs in the customer's chosen currency, through the price service. The admin price override (P09) moves too (Decision D3).

## Read first

- `README.md` (rules, base, Decisions).
- `touchpoints.md` rows with Part 4 (P06, P07, P09).

## Known facts

- The payment provider takes amounts in minor units with a currency code (sandbox docs, API version 2025-10, checked 2026-01-15).
- None yet on how invoices pick their locale.

## Steps

1. Change `src/checkout/charge.py` (P06) to send `amount_minor` and `currency` from the price service.
2. Change `src/invoices/render.py` (P07) to format each line with `price_service.format`.
3. Change `src/admin/prices.py` (P09) to store `price_minor` and `currency`.
4. Run a sandbox checkout in USD, EUR and JPY and keep the charge ids.
5. Set State to `done` for P06, P07 and P09.

## Done when

- Three sandbox charges succeed with the right amounts, ids listed in Handoff.
- P06, P07 and P09 are `done`.

## Review before ending

- Open one invoice PDF per currency and compare the totals with the charges.
- Tick this part in README Status and rewrite README Handoff.
