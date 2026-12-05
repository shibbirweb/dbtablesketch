# multi-currency: prices in the customer's own currency

Let bookstore customers see and pay prices in their own currency. Covers stored prices, the price calculation, checkout, invoices and the storefront. Tax rules per country are a separate task.

This is a made-up sample plan for split-plan-skill. Part 1 is finished so that Status, Handoff and `touchpoints.md` show what a plan looks like once work has started.

The work is split into 5 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the session that wrote this plan, or any session asked to run it) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue multi-currency part N from docs/plan/multi-currency/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.agents/skills/split-plan-skill/references/running-a-part.md`.

Do the parts in order. A later part may depend on an earlier part's result.

## Base

| What | Value | Checked |
|---|---|---|
| Repository | `bookstore`, `origin/main` at `a1b2c3d` | 2026-01-15 |
| Payment provider | sandbox account, API version 2025-10 | 2026-01-15 |
| Exchange rates | daily feed from the rates provider, test key in `.env.example` | 2026-01-15 |

Local `main` is two weeks behind. Read `origin/main` only, after a fetch.

## Rules for every part

- Work on the branch `feature/multi-currency`, cut from `origin/main` at the base commit.
- Amounts are integers in minor units (cents, pence, yen) from part 2 on. Never add a float amount.
- Quote real code with `path:line` from the base branch, never from memory.
- No requests to the production payment provider. Sandbox only.
- Write each result row as soon as you have it, with the next free id.
- No commits without the person's go-ahead.
- No em-dash characters in any file.

## Shared result files

| File | Written by | What it holds |
|---|---|---|
| `touchpoints.md` | part 1 (rows), parts 3 to 5 (State) | One row per place a price is read, stored, calculated or shown |
| `checks.md` | part 5 | One row per touchpoint, checked end to end |

### `touchpoints.md` row

| Column | Meaning |
|---|---|
| ID | P01, P02, ... (stable once given, never reused; a wrong row is marked dropped) |
| Where | `path:line` on the base branch |
| What | read, store, calculate or show |
| Code | The expression that holds the price, in backticks |
| Part | The part that changes it (2 to 5) |
| State | `open`, `uses service`, `done`, `dropped <reason>` |

### `checks.md` row

| Column | Meaning |
|---|---|
| ID | The touchpoint id it checks |
| Currency | The currency used for the check |
| Result | `pass` or `fail`, with what was seen |

## Parts

| Part | File | Output |
|---|---|---|
| 1 | `part-01-price-touchpoints.md` | `touchpoints.md` with every place a price is read, stored, calculated or shown |
| 2 | `part-02-data-model.md` | Amounts in minor units with a currency code, a rates table, migrations and a backfill |
| 3 | `part-03-price-service.md` | One price service for conversion and rounding, with unit tests |
| 4 | `part-04-checkout-invoices.md` | Checkout charges and invoice PDFs in the chosen currency |
| 5 | `part-05-storefront-and-check.md` | Currency switcher, storefront display, and `checks.md` |

## Status

- [x] Plan drafted 2026-01-15.
- [x] Part 1 price touchpoints (2026-01-16)
- [ ] Part 2 data model
- [ ] Part 3 price service
- [ ] Part 4 checkout and invoices
- [ ] Part 5 storefront and end to end check

## Decisions

- D1 (2026-01-15): store amounts in minor units with an ISO 4217 currency code. Reason: avoids rounding drift between currencies and matches the payment provider's API.
- D2 (2026-01-15): rates are read once a day and stored, never fetched during checkout. Reason: checkout must not fail when the rates provider is slow.
- D3 (2026-01-16): the admin price override (P09) is in scope for part 4. Reason: it writes the same column checkout reads; agreed with the person.

## Handoff

Each part replaces this section when it ends.

- Done: part 1 (2026-01-16). `touchpoints.md` has 9 rows, P01 to P09, from `git grep -n "price" origin/main -- src` (31 hits: 9 rows, 22 not a touchpoint, listed at the bottom of the file). Base unchanged at `a1b2c3d`.
- Left: parts 2 to 5 in order. Next: part 2, data model.
- Decisions: D3 (admin price override goes into part 4).
- Files: `touchpoints.md` (new), this README (Status, Decisions, Handoff).
- Open questions: none.
