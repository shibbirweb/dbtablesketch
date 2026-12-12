# Part 2: Extraction against the catalog counts

## Goal

The spike reads tables, columns, relationships, indexes, comments and enums out of the statements sqlparser-rs parsed, counts them the way the diagram model keeps them, and compares the counts with the catalog counts the TypeScript tests hold for each dump. `results/extraction.md` and the Extraction section of `findings.md` show where they agree and why they differ.

## Read first

To be written just before this part starts.

## Known facts

To be written just before this part starts.

## Code

To be written just before this part starts.

## Steps

1. To be written just before this part starts.

## Done when

- When `cargo run --release` in `spikes/sqlparser-coverage` writes `results/extraction.md` with, for each of the 13 dumps, the extracted and expected tables, columns, relationships and indexes and the comments and enums found, every difference has a reason in `findings.md`, and `cargo clean` has run.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
