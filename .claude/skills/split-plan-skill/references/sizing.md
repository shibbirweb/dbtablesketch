# Sizing and ordering parts

A part is the work one fresh session can finish, check and hand over without running short
of room. Sizing is a judgment call; this note gives the signals and a worked example.

## What makes a good part

- **One output.** A filled column, a set of files, one section of a document, one migration
  with its tests. If the Goal needs "and" between two unrelated things, it is two parts.
- **Small input.** It reads the README, a few result files and a bounded set of source
  files. A part that has to read most of the codebase is too big, or it is really an
  inventory part that should come first and produce a list for later parts.
- **Checkable end.** Its Done when can be checked by counting, running tests or comparing
  against a list. If you cannot write a checkable Done when, the part is not defined yet.
- **Depends only on earlier parts.** Nothing it needs is produced later.

## Signs a part is too big

- More than about eight steps, or steps that each say "for every file".
- It reads more than a handful of large files, or a whole directory "to understand it".
- Its Done when lists two unrelated outputs.
- It mixes finding and fixing (inventory and change, or audit and remediation).
- You expect it to need two sessions and cannot name where the first would stop.

The fix is almost always to split by output (inventory first, then each kind of change) or
by area (modules A to M, then N to Z).

## Signs parts are too small

- Two neighbouring parts read the same files and write the same result file.
- A part has one or two steps that take minutes.
- More than about twelve parts in total.

Merge neighbours with the same inputs. A session has a fixed start-up cost (reading the
README and its inputs), so very small parts waste it.

## Ordering

1. **Inventory or discovery first.** A part that lists every place the change touches gives
   later parts a fixed scope and stable ids to refer to.
2. **Foundations next.** Data model, shared helpers, configuration: whatever later parts
   build on.
3. **Changes by area**, each depending only on the foundations.
4. **Checks last.** End to end confirmation, review, drafting tickets or notes from the
   results.

## Clean stop points

When a part may need two sessions, name a point where the work can stop with nothing half
written: "after the rows for the catalog module", "after step 4, once the migration runs".
The Handoff then says "stopped at the clean stop point after step 4", the part stays
unticked, and the next session starts the same part from step 5. Without a named point a
session tends to stop mid-step, and the next one has to redo or untangle it.

## Worked example: multi-currency pricing for a bookstore app

The request: "Let customers see and pay prices in their own currency." The app stores one
price per book as a float, shows it in the storefront, and charges it at checkout; invoices
are generated as PDFs.

A first cut might be one part, "add multi-currency everywhere". That reads the whole app,
mixes finding with fixing, and has no checkable end. Cut by output and dependency instead:

| Part | File | Output |
|---|---|---|
| 1 | `part-01-price-touchpoints.md` | `touchpoints.md`: one row per place a price is read, stored, calculated or shown (stable ids P01, P02, ...) |
| 2 | `part-02-data-model.md` | Amounts in minor units with a currency code, an exchange rates table, migrations and a backfill |
| 3 | `part-03-price-service.md` | One price calculation service (conversion, rounding per currency) with unit tests; touchpoint rows marked "uses service" |
| 4 | `part-04-checkout-invoices.md` | Checkout charges and invoice PDFs in the chosen currency; their touchpoint rows marked done |
| 5 | `part-05-storefront-and-check.md` | Currency switcher and storefront display, then an end to end check of every touchpoint row, recorded in `checks.md` |

Why these boundaries:

- Part 1 is pure discovery. It turns "everywhere" into a list, so parts 3 to 5 have a fixed
  scope and part 5 has something to check against.
- Part 2 comes before any behaviour change because everything else reads the new columns.
- Part 3 puts conversion and rounding in one place before the screens use it, so parts 4
  and 5 call one service instead of each inventing rounding.
- Checkout and invoices share the money path and the same tests, so they stay together;
  the storefront only displays, so it pairs with the final check.

A clean stop point for part 1: "after the rows for the catalog and cart modules are
written". The inventory of checkout, invoices and admin can then finish in a second session
without redoing the first half.

If part 3 turns out to need a separate rates import job, that becomes part `3b`
(`part-03b-rates-import.md`), with a Decision recording why. Parts 4 and 5 keep their
numbers.
