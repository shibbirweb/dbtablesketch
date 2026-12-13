# Part 2: The import boundary (D1)

## Goal

The `import` module splits into the parsers (behind the `import` feature: native and `import.wasm`) and the import sessions with `import.apply` and `import.discard` (always built: `core.wasm`); `core.wasm` takes a parsed result from outside and `import.wasm` exports the sliced parse with progress and cancel; natively nothing changes and the conformance suite still passes all 116 checks.

## Read first

1. To be written just before this part starts.

## Known facts

1. To be written just before this part starts.

## Code

1. To be written just before this part starts.

## Steps

1. To be written just before this part starts.

## Done when

- When the core builds and passes its tests with and without the `import` feature, `import.wasm` exports the sliced parse, `core.wasm` accepts a parsed result for a session, the final interface is recorded in D1, and every check on the head commit passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
