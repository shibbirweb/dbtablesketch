# Part 2: Fixtures and importer

## Goal

Five fixtures in `apps/web/src/lib/core/ts-core/import/sql/fixtures/hosted-dumps/` (one per provider, written by us, D3) with a README; the importer accepts or skips every extra statement `dump-shapes.md` lists; `hosted-dumps.test.ts` with one test per provider naming DB-03.1: the dialect is detected without a choice, the counts match, the skipped kinds are the expected ones, no import error.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `dump-shapes.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/hosted-database-dumps`.
2. Follow the Code section.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#52] ...` or `test:[#52] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- Each provider has a fixture and a test naming DB-03.1, and `dump-shapes.md` Result is filled.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
