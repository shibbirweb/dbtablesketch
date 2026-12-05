# Price touchpoints in `bookstore`

Base: `origin/main` at `a1b2c3d`, read 2026-01-16. Row format: see README, "`touchpoints.md` row".

Count check: 31 grep hits = 9 rows + 22 not a touchpoint.

| ID | Where | What | Code | Part | State |
|---|---|---|---|---|---|
| P01 | `db/schema.sql:42` | store | `price REAL NOT NULL` | 2 | open |
| P02 | `src/catalog/product.py:18` | read | `self.price = row["price"]` | 2 | open |
| P03 | `src/catalog/views.py:57` | show | `f"${product.price:.2f}"` | 5 | open |
| P04 | `src/cart/cart.py:33` | calculate | `sum(i.product.price * i.qty for i in items)` | 3 | open |
| P05 | `src/cart/discounts.py:21` | calculate | `round(total * 0.9, 2)` | 3 | open |
| P06 | `src/checkout/charge.py:40` | read | `amount=int(cart.total * 100)` | 4 | open |
| P07 | `src/invoices/render.py:64` | show | `"{:.2f} USD".format(line.price)` | 4 | open |
| P08 | `src/storefront/templates/product.html:12` | show | `{{ product.price }}` | 5 | open |
| P09 | `src/admin/prices.py:29` | store | `product.price = float(form["price"])` | 4 | open |

## Not a touchpoint

22 hits that name a price but hold no amount, for example `price_list_title` in `src/storefront/i18n.py:8` (a label). Part 5 re-runs the grep and compares the count with the one above.
