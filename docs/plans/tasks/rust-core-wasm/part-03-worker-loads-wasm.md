# Part 3: The worker loads the WASM core (CR-04.2)

## Goal

A WASM `CoreClient` in the app's worker loads `core.wasm` by relative URL with `instantiateStreaming` from a content-hashed file name, under the `/dbtablesketch/` base path of the static build, behind a switch the tests use; the TypeScript core stays the app's core.

## Read first

1. To be written just before this part starts.

## Known facts

1. To be written just before this part starts.

## Code

1. To be written just before this part starts.

## Steps

1. To be written just before this part starts.

## Done when

- When a test loads both modules from the static build under `/dbtablesketch/` by relative, content-hashed URLs with `instantiateStreaming` (CR-04.2), the app still runs on the TypeScript core by default, and every check on the head commit passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
