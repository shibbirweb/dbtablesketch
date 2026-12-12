# Part 2: Statement splitter and sqlparser pin (CR-03.12)

## Goal

The SQL importer splits a dump into statements as the TypeScript importer does (`DELIMITER` blocks, psql meta commands, `COPY` data), applies the identity pre-pass, detects the dialect, and parses each statement with sqlparser pinned to an exact version; a CI check fails on any other version requirement (CR-03.12).

## Read first

1. To be written just before this part starts.

## Known facts

1. To be written just before this part starts.

## Code

1. To be written just before this part starts.

## Steps

1. To be written just before this part starts.

## Done when

- When the splitter matches the TypeScript statement count and lines on the 13 fixtures, the CR-03.12 pin check runs in CI, and every check on the head commit passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
