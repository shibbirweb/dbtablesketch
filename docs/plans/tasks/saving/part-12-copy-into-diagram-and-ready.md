# Part 12: Copy into a diagram and ready

## Goal

Make a copy opens part 3's dialog on the real editor: a new diagram (DM-04.1, as today) or add the content into another saved diagram, with name clashes handled as import does, Keep both or Override (DM-04.2). Then every check passes and the pull request is ready.

## Read first

- `README.md` and Handoff from part 11.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 8 to 13.
- `apps/web/src/lib/features/diagrams/make-diagram-copy.ts` and `create-diagram-commands.ts` lines 100 to 120.
- The files part 3's Handoff names.

## Known facts

- The core's `import.parse` and `import.apply` (with `on_conflict`) merge one diagram file into another (`packages/core-protocol/src/requests.ts`, core-handoff part 4); `CoreSession` has `parseImport` and `applyImport`. Checked 2026-12-06 on `acba9b1`.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section, with unit tests; run the touched folders' vitest.
3. `saving-copy-into.spec.ts` with the Code section's tests; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#111] Make a copy into another diagram`) with Status and Handoff, push, wait for every check, CodeQL and performance included.
5. Write the pull request description (summary, criteria with their test files, decisions D3 to D8, test plan as plain bullets) and run `gh pr ready`.

## Done when

- DM-04.2 has passing tests in CI; every check on the head commit passes; the pull request is ready.
- Handoff lists every criterion of the plan with the test files that cover it, for ticking at the fold.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
