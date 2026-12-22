# Part 3: Tables, columns, indexes, checks and enums to the model

## Goal

A typed view over the tree, and its mapping to the core's schema for tables, columns with their types, settings and defaults, indexes, checks and enums, one fixture each with its expected document (the first half of CM-03.2).

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/acceptance/04-code-mode.md`, CM-03.2 (`grep -n`).
3. The files the Code section names.

## Known facts

- The model is `crates/dbtablesketch-core/src/model/`; `write_dbml.rs` shows how each field is written today.
- A column type may be a named enum, with or without its schema.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/dbml-parser`; `bun install` if `bun.lock` changed.
2. Follow the Code section, tests beside the code they prove.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each construct of this half has a fixture and its expected document.
- Every check on the head commit passes (see the rule on macOS).

## Review before ending

- No em-dash characters, no `unwrap` or index a text could make fail.
- Tick this part in README Status and rewrite README Handoff.
