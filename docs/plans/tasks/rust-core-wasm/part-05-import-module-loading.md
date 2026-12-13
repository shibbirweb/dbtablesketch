# Part 5: The import worker and import.wasm loading (CR-04.5, CR-04.6)

## Goal

`import.wasm` runs in its own import worker (D1), is not requested before the editor has rendered, is fetched and compiled at low priority once the editor is idle (only when an import starts under Save-Data, CR-04.5), and an import started before it is ready waits for it and succeeds (CR-04.6).

## Read first

1. To be written just before this part starts.

## Known facts

1. To be written just before this part starts.

## Code

1. To be written just before this part starts.

## Steps

1. To be written just before this part starts.

## Done when

- When tests show the import module's request timing and Save-Data behavior (CR-04.5) and an import that waits for a held-back module (CR-04.6), and every check on the head commit passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
