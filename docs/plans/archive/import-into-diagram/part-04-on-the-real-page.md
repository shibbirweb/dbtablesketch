# Part 4: On the real page

## Goal

The import dialog on the real editor shows and does what parts 1 to 3 built, and the 1 MB import keeps its time. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 3's Handoff.
2. The files the Code section names.

## Known facts

- `tests/e2e/import-dialog.spec.ts` has the steps on both pages (`openSample`, `readPastedSql`, `tableRows`, `tableNamed`, `importButton`), in the file itself; the sample is the online shop (PostgreSQL), and the real canvas draws only what is in view.
- With snapping on, which is the default, the app sends a grid of 12; an import into an empty diagram then starts at (84, 84). `open` of an SQL file has no grid and starts at (80, 80).
- CI's import time on part 3's commit was 776 ms of 1,350.
- The first load has a budget of 210,000 bytes: no new import in a page that loads at the start.
- Playwright never runs on this laptop: push and read the `e2e` jobs.

## Code

Files: new `apps/web/tests/e2e/import-into-diagram.spec.ts`; new `apps/web/tests/e2e/import-dialog-pages.ts` for the steps both specs share, moved out of `import-dialog.spec.ts`; `apps/web/src/lib/i18n/editor-messages.ts` and `import-dialog.svelte` for point 4; `CHANGELOG.md`; this README.

1. **On both pages** (`sides`), each test on its own page:
   - `IM-13.1` `IM-13.2`: paste `CREATE TABLE gift_cards (id bigint PRIMARY KEY, user_id bigint NOT NULL REFERENCES users (id), shop_id bigint REFERENCES shops (id));` (`users` is on the canvas, `shops` is nowhere; check the type of `users.id` in the fixture). The log has the line for the link and the one for the missing table, with their line numbers, and the count says 1 relationship. After Import one more relationship is counted, where the page shows it, and one Undo brings the old counts back (`IM-13.4`).
   - `CV-06.1`: after that import the new table's card touches no other card, group or note. Take the boxes from the page after Fit view, or on the real canvas from the saved file when not everything is drawn.
   - `IM-11.1`: a `.dbts.json` with a group, an enum, a note and two linked tables, uploaded; its tables, group and enum are in the lists.
   - `IM-11.2`: a file whose group and enum have the shop's names: the dialog names both; Keep both gives `_copy` names, Override one of each.
2. **On the real page only:** `IM-11.4`: a MySQL file of ours into the PostgreSQL shop, a changed type in the log and in the new table. `CV-06.2`: an SQL import into a new, empty diagram is wholly in view, and Reset all positions afterwards moves nothing. If the view does not fit after such an import, make it fit: CV-06.2 asks for it.
3. **The grid:** in one of the tests read the saved diagram and check that every imported position is a multiple of 12.
4. **The dialog's words** when only groups or enums clash: `Imported tables get a new name` and `Existing tables are replaced` say tables only. Make them true for every case, with `Imported objects get a new name` and `Existing objects are replaced` when a group or enum clashes, and today's words when only tables do. The pixel comparisons have only tables, so nothing in them changes.
5. **CHANGELOG**, `[Unreleased]`, one line under Added and one under Changed, written for users: imported foreign keys link to tables already in the diagram; a `.dbts.json` file imports into a diagram with its groups, enums and notes, its types changed to the diagram's database; imported tables are laid out by their relationships and stand beside the tables they link to.
6. Read the whole branch once as a reviewer (`git diff origin/develop...HEAD` without fixtures): leftovers, comments that no longer hold, the interface doc. Fix what is wrong, list it in Handoff.

## Steps

1. `git pull` on `feat/import-into-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The end-to-end tests pass in CI and no budget changed.
- Every check on the head commit passes (performance and CodeQL too) and the pull request is ready.

## Review before ending

- No em-dash characters; an import into an empty diagram gives what it gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
