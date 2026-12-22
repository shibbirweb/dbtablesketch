# Part 5: Errors in plain words

## Goal

Every error has a text range and a message people understand, only what the model cannot hold is an error, and Phase 5 constructs give a notice (CM-05.1, CM-05.3, the core half of CM-05.6).

## Read first

1. This plan's README and part 4's Handoff.
2. `docs/plans/acceptance/04-code-mode.md`, CM-05.1 to CM-05.3, CM-05.6 and CM-03.8 (`grep -n`).
3. The files the Code section names.

## Known facts

- `dbml.diagnostics` sends `{ errors: [{ from, to, message }] }` (`docs/plans/09-core-interface.md`); the editor counts in UTF-16 units, the tree in bytes.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/dbml-parser`; `bun install` if `bun.lock` changed.
2. Follow the Code section, tests beside the code they prove.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every invalid fixture gives its expected message, line and column, and none names a token or grammar kind.
- The valid DBML the spike's checker refused reads with no error.
- Every check on the head commit passes (see the rule on macOS).

## Review before ending

- No em-dash characters, no `unwrap` or index a text could make fail.
- Tick this part in README Status and rewrite README Handoff.
