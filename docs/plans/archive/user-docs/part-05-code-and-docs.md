# Part 5: Code mode and a diagram's docs

## Goal

A person writes a schema as code from this page alone.

## Read first

1. This plan's README and part 4's Handoff.
2. `docs/plans/acceptance/04-code-mode.md` (ticked ones), DC-01 to DC-05 in `03-import-export.md`.
3. The files the Code section names.

## Known facts

- `crates/dbtablesketch-core/src/dbml/every-branch-schema.dbml` has every construct; relationships are read as a `Ref` and as a column's `ref`.
- Relationships: both forms are read, `Ref: posts.user_id > users.id` and a column's `[ref: > users.id]`; the app itself always writes a `Ref` today. Say that. The setting for it, the comment with the syntax on top and the editor on the right in Split are planned, not built: leave them out.
- The test that reads the page's `dbml` blocks runs in CI with the built modules; use the parser the app uses, not the TypeScript core, which has none. Name `CM-03.2` only if it fits; else no criterion.
- The PDF draws Bengali, Arabic and Chinese letters as boxes: a known limit to state.
- Begin with the check runs of the branch's newest commit (the handover after `99a12ee0`; its push cancels the run of the one before).

## Code

Files: `docs/wiki/editor/code-mode.md`, `docs-view.md`, `docs/wiki/reference/dbml.md`.

1. **Code mode**: the three views, how both sides follow each other, errors, format, what is kept, export and link.
2. **DBML**: each construct with an example, both ways to write a relationship, and what is not supported.
3. **A diagram's docs**: opening, search, links, the PDF and its known limits.
4. **A Rust or Vitest test** that reads every `dbml` block of the page without an error.

## Steps

1. `git pull` on `docs/user-docs`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The test reads the page itself, so a wrong example fails CI.
- `bun test website scripts/ci` and `bun run check` pass.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every name of a menu, button and field was looked up in `i18n/`, not remembered.
- Tick this part in README Status and rewrite README Handoff.
