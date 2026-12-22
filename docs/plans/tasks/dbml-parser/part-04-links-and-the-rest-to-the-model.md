# Part 4: Relationships, groups, notes, records and the project to the model

## Goal

The mapping covers the rest of Phase 2's DBML: `Ref` in every form with `?` sides, groups, sticky notes, records and the project, and our writer's `every-branch-schema.dbml` reads to the document it was written from (CM-03.2).

## Read first

1. This plan's README and part 3's Handoff.
2. `docs/plans/acceptance/04-code-mode.md`, CM-03.2 and CM-03.8 (`grep -n`).
3. The files the Code section names.

## Known facts

- `every-branch-schema.json` beside the text is the document it was written from; it names a column that does not exist on purpose (`c-gone`).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/dbml-parser`; `bun install` if `bun.lock` changed.
2. Follow the Code section, tests beside the code they prove.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every Phase 2 construct has a fixture with its expected document, and `every-branch-schema.dbml` reads to its own.
- Every check on the head commit passes (see the rule on macOS).

## Review before ending

- No em-dash characters, no `unwrap` or index a text could make fail.
- Tick this part in README Status and rewrite README Handoff.
