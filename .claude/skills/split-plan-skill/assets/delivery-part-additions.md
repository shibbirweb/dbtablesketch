<!--
split-plan-skill delivery mode: additions to part-template.md (references/delivery-mode.md).
Start from part-template.md and add the section below between "## Known facts" and "## Steps".
Part 1's Code is written with the plan; every later part keeps the placeholder line until the
advisor writes its Code just before the part starts. Delete this comment.
-->

## Code

To be written just before this part starts.

<Replace the line above, from the code as the earlier parts left it:>

- Files: <each file to create or change, with what changes in it>.
- Names: <every new file, function, parameter, field, style and test title>.
- Pattern to copy: <`path:line` of the existing code this follows>.
- Example: Files: `src/pricing/price_service.py` (new), `tests/pricing/test_price_service.py` (new).
- Example: Names: `PriceService.convert(amount_minor, from_currency, to_currency)`, test `test_convert_rounds_half_to_even`.
- Example: Pattern to copy: `src/tax/tax_service.py:12` (a service class with injected rates).

```
<pseudocode, or the code itself, for the logic>
```
