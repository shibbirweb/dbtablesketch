# Part 3: In the app and the preview

## Goal

The format is in the dialog of both pages, and the preview has its approved changes.

## Read first

1. This plan's README and part 2's Handoff.
2. EX-05.2 and EX-11 in `docs/plans/acceptance/03-import-export.md` (`grep -n`), Undo messages and the canvas controls in `docs/plans/11-ui-architecture.md`.
3. The files the Code section names.

## Known facts

- `export-formats.ts` holds the list both pages show; Laravel's version option is the pattern.
- The pixel comparisons of toasts and of a new MySQL table change on purpose: new pictures, and the criterion that names the old key type is reworded.
- This is the last part: it waits for every check on the head commit, CodeQL too, before `gh pr ready`. Build the WebAssembly modules here first (`bun run build:wasm` in `apps/web`), so the type check and the tests in `scripts/` run.
- Another branch (`feat/snapshot-links`, #1035) is about to merge: it changes the preview's editor, `i18n/en.ts` and `performance-budgets.json`. Merge `origin/develop` in once it is there, keeping both sides.
- All JavaScript has about 2,000 bytes left on that branch (818,186 of 820,000): keep what this part adds small, and raise a budget only by what it needs, with the numbers in Handoff.
- DC-01.4 ("a save of 2,000 tables redraws the open docs in short steps") failed on a slow runner with 53 and 57 ms of 50: re-run it once before looking for a cause here.
- Changing the preview's id type and toasts is approved (D3); nothing else of the preview changes.
- Begin with the check runs of the branch's newest commit (the handover after `4c2b3708`; its push cancels the run of the one before).

## Code

Files: `canvas-ui/export-dialog/`, `features/import-export/`, `features/design-preview/`, the toaster of both pages, the new table's template in both cores, `CHANGELOG.md`.

1. **The format** with its versions and description; the tests of EX-11.1, EX-11.3 and EX-11.4 over the whole list.
2. **The undo messages** above the canvas controls, on a phone too.
3. **A new MySQL table's id** as `int unsigned`, on both pages; MariaDB says in Decisions what it does.
4. **Two small faults**: a file nothing recognizes is refused with "The file is not valid JSON." on opening, which has to name what can be opened; the import help's Prisma entry, since Prisma 8 has no `migrate diff`.
5. **The description** of the pull request.

## Steps

1. `git pull` on `feat/adonisjs`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- EX-05.2, EX-11.1, EX-11.3 and EX-11.4 have tests on both pages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Only the pictures the three changes touch are new.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
