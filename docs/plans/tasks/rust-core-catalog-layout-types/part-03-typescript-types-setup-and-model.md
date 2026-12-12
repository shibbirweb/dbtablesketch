# Part 3: ts-rs setup and the model types (CR-03.13)

## Goal

`ts-rs` sits behind an optional `typescript` cargo feature; the model types generate TypeScript into `packages/core-protocol/src/generated/`, a type test proves each generated type `Exact` with its hand-written one in `model.ts`, `model.ts` then re-exports the generated types, and a CI step fails when a fresh generation differs from the committed files (CR-03.13).

## Read first

1. To be written just before this part starts.

## Known facts

1. To be written just before this part starts.

## Code

1. To be written just before this part starts.

## Steps

1. To be written just before this part starts.

## Done when

- When the generated model types are committed and re-exported with `Exact` proven, the CI step compares a fresh generation, `bun run check` passes, and every check on the head commit passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
