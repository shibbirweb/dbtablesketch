# Part 4: Import and export

## Goal

A schema gets in from where it is and out to where it is needed.

## Read first

1. This plan's README and part 3's Handoff.
2. `docs/plans/acceptance/03-import-export.md` (ticked ones).
3. The files the Code section names.

## Known facts

- Import takes SQL of five databases, DBML, `schema.rb`, our JSON, and files on GitHub; export writes SQL, DBML, JSON, Laravel, Blueprint, Markdown for AI, a PDF data dictionary and images.
- The dump commands are for the schema only, without data; say which tool version a flag needs when it matters. Prisma 8 has no `migrate diff`: do not name it.
- AdonisJS export and snapshot links are about to land on `develop` but are not in this branch: leave them to part 7.
- Say plainly what each format cannot hold (for example positions in SQL, triggers and views on import), from the import log's own words.
- Begin with the check runs of the branch's newest commit (the handover after `bac073ac`; its push cancels the run of the one before).

## Code

Files: `docs/wiki/editor/import.md`, `export.md`, `links-and-tools.md`.

1. **Import**: the three steps, the dump command of each database (only the schema), what is left out and the import log, into a diagram that has tables.
2. **Export**: one short section for each format with what it holds and what it does not, and the scope.
3. **Links and tools**: `#ddl=`, `#dbml=`, `#gh=`, `?driver=`, SQL to diagram, DBML to diagram, the SQL formatter.

## Steps

1. `git pull` on `docs/user-docs`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each dump command was checked against its tool's own documentation, with the source in Handoff.
- `bun test website scripts/ci` and `bun run check` pass.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every name of a menu, button and field was looked up in `i18n/`, not remembered.
- Tick this part in README Status and rewrite README Handoff.
