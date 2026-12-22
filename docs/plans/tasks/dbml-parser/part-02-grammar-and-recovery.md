# Part 2: The grammar with error recovery

## Goal

A hand-written recursive descent parser turns the tokens into a tree of nodes for every Phase 2 construct. Comments belong to the node they describe, and a broken block becomes an error while every other block is still read (CM-03.1, CM-05.2).

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/acceptance/04-code-mode.md`, CM-03.1, CM-04.2, CM-05.1 and CM-05.2 (`grep -n`).
3. The files the Code section names.

## Known facts

- The constructs are listed in `docs/plans/05-code-mode.md`, DBML coverage, Phase 2; Phase 5's stay in the text and must not break the blocks around them (CM-05.6).
- `dbml-rs` failed on 13 of the 53 valid fixtures (the spike's Coverage table); each must parse here without an error.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/dbml-parser`; `bun install` if `bun.lock` changed.
2. Follow the Code section, tests beside the code they prove.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every valid fixture parses with no error node, and the text of the tree equals the source for every fixture and prefix.
- A fixture with three broken blocks gives three errors, and every block after a broken one is read.
- Every check on the head commit passes (see the rule on macOS).

## Review before ending

- No em-dash characters, no `unwrap` or index a text could make fail.
- Tick this part in README Status and rewrite README Handoff.
